/* ============================================================
   DataFlow ETL — js/pipeline.js
   All 12 operation implementations + pipeline runner
   ============================================================ */

'use strict';

const Pipeline = {

  /* ── Run full pipeline ───────────────────────────────────── */
  async run(rawData, ops, onProgress) {
    let data = rawData.map(r => ({ ...r }));
    const activeOps = ops.filter(o => o.enabled);

    for (let i = 0; i < activeOps.length; i++) {
      const op = activeOps[i];
      const before = data.length;
      data = await this.applyOp(op, data);
      onProgress && onProgress({ op, index: i, total: activeOps.length, before, after: data.length });
      // yield to UI thread
      await new Promise(r => setTimeout(r, 0));
    }
    return data;
  },

  /* ── Dispatch ────────────────────────────────────────────── */
  async applyOp(op, data) {
    const fn = this._ops[op.type];
    if (!fn) throw new Error(`Unknown operation: ${op.type}`);
    return fn.call(this, op.config, data);
  },

  /* ── Operation implementations ───────────────────────────── */
  _ops: {

    /* ·· filter_rows ·········································· */
    filter_rows(cfg, data) {
      return data.filter(row => {
        const val    = row[cfg.column];
        const strVal = String(val ?? '').toLowerCase();
        const cfgVal = String(cfg.value ?? '').toLowerCase();
        const numVal = parseFloat(val);
        const numCfg = parseFloat(cfg.value);
        switch (cfg.operator) {
          case '==':           return String(val) === String(cfg.value);
          case '!=':           return String(val) !== String(cfg.value);
          case '>':            return numVal > numCfg;
          case '>=':           return numVal >= numCfg;
          case '<':            return numVal < numCfg;
          case '<=':           return numVal <= numCfg;
          case 'contains':     return strVal.includes(cfgVal);
          case 'not_contains': return !strVal.includes(cfgVal);
          case 'starts_with':  return strVal.startsWith(cfgVal);
          case 'ends_with':    return strVal.endsWith(cfgVal);
          case 'is_null':      return val === '' || val == null;
          case 'is_not_null':  return val !== '' && val != null;
          default: return true;
        }
      });
    },

    /* ·· select_columns ········································ */
    select_columns(cfg, data) {
      const cols = cfg.columns;
      if (!cols?.length) return data;
      return data.map(row => {
        const r = {};
        cols.forEach(c => { if (c in row) r[c] = row[c]; });
        return r;
      });
    },

    /* ·· rename_columns ········································ */
    rename_columns(cfg, data) {
      const map = cfg.mapping || {};
      return data.map(row => {
        const r = {};
        Object.entries(row).forEach(([k, v]) => { r[map[k] || k] = v; });
        return r;
      });
    },

    /* ·· compute_column ········································ */
    compute_column(cfg, data) {
      if (!cfg.new_column || !cfg.expression) return data;
      let fn;
      try { fn = new Function('row', `"use strict"; return (${cfg.expression})`); }
      catch (e) { throw new Error(`Expression syntax error: ${e.message}`); }
      return data.map(row => {
        const r = { ...row };
        try { r[cfg.new_column] = fn(row); }
        catch (e) { r[cfg.new_column] = `#ERR`; }
        return r;
      });
    },

    /* ·· sort ·················································· */
    sort(cfg, data) {
      if (!cfg.column) return data;
      return [...data].sort((a, b) => {
        let av = a[cfg.column], bv = b[cfg.column];
        if (cfg.numeric) { av = parseFloat(av) || 0; bv = parseFloat(bv) || 0; }
        const cmp = av < bv ? -1 : av > bv ? 1 : 0;
        return cfg.direction === 'desc' ? -cmp : cmp;
      });
    },

    /* ·· deduplicate ············································ */
    deduplicate(cfg, data) {
      const keys   = cfg.columns?.length ? cfg.columns : Object.keys(data[0] || {});
      const seen   = new Set();
      const result = [];
      const src    = cfg.keep === 'last' ? [...data].reverse() : data;
      src.forEach(row => {
        const key = keys.map(k => String(row[k] ?? '')).join('\x00');
        if (!seen.has(key)) { seen.add(key); result.push(row); }
      });
      return cfg.keep === 'last' ? result.reverse() : result;
    },

    /* ·· aggregate ·············································· */
    aggregate(cfg, data) {
      const groupBy = cfg.group_by || [];
      const aggs    = (cfg.aggregations || []).filter(a => a.column);
      const groups  = new Map();

      data.forEach(row => {
        const key = groupBy.map(c => String(row[c] ?? '')).join('\x00');
        if (!groups.has(key)) {
          const g = {};
          groupBy.forEach(c => g[c] = row[c]);
          aggs.forEach(a => { g[`__${a.alias}`] = []; });
          groups.set(key, g);
        }
        const g = groups.get(key);
        aggs.forEach(a => g[`__${a.alias}`].push(row[a.column]));
      });

      const aggFn = (vals, func) => {
        const nums = vals.map(v => parseFloat(v)).filter(n => !isNaN(n));
        switch (func) {
          case 'sum':   return nums.reduce((a, b) => a + b, 0);
          case 'count': return vals.length;
          case 'mean':  return nums.length ? +(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(4) : null;
          case 'min':   return nums.length ? Math.min(...nums) : null;
          case 'max':   return nums.length ? Math.max(...nums) : null;
          case 'first': return vals[0] ?? null;
          case 'last':  return vals[vals.length - 1] ?? null;
          case 'std': {
            if (!nums.length) return null;
            const m = nums.reduce((a, b) => a + b, 0) / nums.length;
            return +Math.sqrt(nums.reduce((a, b) => a + (b - m) ** 2, 0) / nums.length).toFixed(4);
          }
          default: return vals.length;
        }
      };

      return Array.from(groups.values()).map(g => {
        const r = {};
        groupBy.forEach(c => r[c] = g[c]);
        aggs.forEach(a => {
          r[a.alias || `${a.column}_${a.func}`] = aggFn(g[`__${a.alias}`], a.func);
        });
        return r;
      });
    },

    /* ·· fill_nulls ············································· */
    fill_nulls(cfg, data) {
      const col = cfg.column;
      if (!col) return data;
      const isEmpty = v => v === '' || v == null;

      // Pre-compute stats
      if (['mean', 'median', 'mode'].includes(cfg.strategy)) {
        const vals = data.map(r => parseFloat(r[col])).filter(n => !isNaN(n));
        let fillVal;
        if (cfg.strategy === 'mean') {
          fillVal = +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(4);
        } else if (cfg.strategy === 'median') {
          const s = [...vals].sort((a, b) => a - b);
          fillVal = s.length % 2 === 0 ? (s[s.length / 2 - 1] + s[s.length / 2]) / 2 : s[Math.floor(s.length / 2)];
        } else {
          const freq = {};
          data.forEach(r => { if (!isEmpty(r[col])) freq[r[col]] = (freq[r[col]] || 0) + 1; });
          fillVal = Object.entries(freq).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
        }
        return data.map(r => isEmpty(r[col]) ? { ...r, [col]: fillVal } : r);
      }

      const result = [];
      let lastSeen = null;
      for (let i = 0; i < data.length; i++) {
        const row = { ...data[i] };
        if (isEmpty(row[col])) {
          switch (cfg.strategy) {
            case 'value':          row[col] = cfg.value; break;
            case 'zero':           row[col] = 0; break;
            case 'empty_string':   row[col] = ''; break;
            case 'forward_fill':   row[col] = lastSeen; break;
            case 'backward_fill': {
              let fwd = null;
              for (let j = i + 1; j < data.length; j++) {
                if (!isEmpty(data[j][col])) { fwd = data[j][col]; break; }
              }
              row[col] = fwd;
              break;
            }
          }
        } else {
          lastSeen = row[col];
        }
        result.push(row);
      }
      return result;
    },

    /* ·· cast_types ············································· */
    cast_types(cfg, data) {
      const col = cfg.column;
      if (!col) return data;
      return data.map(row => {
        const r = { ...row };
        const v = r[col];
        switch (cfg.target_type) {
          case 'number':  r[col] = isNaN(parseFloat(v)) ? v : parseFloat(v); break;
          case 'integer': r[col] = isNaN(parseInt(v, 10)) ? v : parseInt(v, 10); break;
          case 'string':  r[col] = String(v ?? ''); break;
          case 'boolean': r[col] = ['true', '1', 'yes', 'y'].includes(String(v).toLowerCase()); break;
          case 'date': {
            const d = new Date(v);
            r[col] = isNaN(d) ? v : d.toISOString().split('T')[0];
            break;
          }
        }
        return r;
      });
    },

    /* ·· string_ops ············································· */
    string_ops(cfg, data) {
      const col = cfg.column;
      if (!col) return data;
      return data.map(row => {
        const r = { ...row };
        let v = String(r[col] ?? '');
        switch (cfg.operation) {
          case 'upper':         v = v.toUpperCase(); break;
          case 'lower':         v = v.toLowerCase(); break;
          case 'trim':          v = v.trim(); break;
          case 'strip_html':    v = v.replace(/<[^>]*>/g, ''); break;
          case 'replace':       v = v.split(cfg.pattern || '').join(cfg.replacement || ''); break;
          case 'regex_replace': try { v = v.replace(new RegExp(cfg.pattern || '', 'g'), cfg.replacement || ''); } catch (_) {} break;
          case 'substring': {
            const [s, e] = (cfg.pattern || '0,').split(',').map(Number);
            v = v.substring(s || 0, e || undefined);
            break;
          }
          case 'pad_left':      v = v.padStart(parseInt(cfg.pattern) || 0, cfg.replacement || ' '); break;
          case 'pad_right':     v = v.padEnd(parseInt(cfg.pattern) || 0, cfg.replacement || ' '); break;
          case 'extract_number': { const m = v.match(/[\d.]+/); v = m ? m[0] : ''; break; }
        }
        r[col] = v;
        return r;
      });
    },

    /* ·· split_column ··········································· */
    split_column(cfg, data) {
      const col     = cfg.column;
      const newCols = cfg.new_columns || [];
      if (!col || !newCols.length) return data;
      return data.map(row => {
        const r     = { ...row };
        const parts = String(r[col] ?? '').split(cfg.delimiter || ',');
        newCols.forEach((nc, i) => r[nc] = parts[i] ?? '');
        return r;
      });
    },

    /* ·· pivot ·················································· */
    pivot(cfg, data) {
      const { index, columns: colCol, values: valCol, aggfunc } = cfg;
      if (!index || !colCol || !valCol) return data;

      const colVals = [...new Set(data.map(r => r[colCol]))].sort((a, b) => String(a).localeCompare(String(b)));
      const groups  = new Map();

      data.forEach(row => {
        const key = row[index];
        if (!groups.has(key)) groups.set(key, { [index]: key });
        const g = groups.get(key);
        const c = String(row[colCol]);
        if (!g[`__${c}`]) g[`__${c}`] = [];
        g[`__${c}`].push(parseFloat(row[valCol]) || 0);
      });

      const aggFn = (vals, func) => {
        switch (func) {
          case 'sum':   return vals.reduce((a, b) => a + b, 0);
          case 'count': return vals.length;
          case 'mean':  return +(vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(4);
          case 'min':   return Math.min(...vals);
          case 'max':   return Math.max(...vals);
          default:      return vals.reduce((a, b) => a + b, 0);
        }
      };

      return Array.from(groups.values()).map(g => {
        const r = { [index]: g[index] };
        colVals.forEach(cv => { r[cv] = aggFn(g[`__${cv}`] || [0], aggfunc); });
        return r;
      });
    }
  }
};

/* ── Export ─────────────────────────────────────────────────── */
window.DataFlow = window.DataFlow || {};
window.DataFlow.Pipeline = Pipeline;
