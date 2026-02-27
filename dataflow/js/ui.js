/* ============================================================
   DataFlow ETL — js/ui.js
   All UI rendering: panels, tables, modals, toasts, log
   ============================================================ */

'use strict';

const UI = {

  /* ── Toast notifications ─────────────────────────────────── */
  toast(msg, type = 'info') {
    const icons = { success: '✓', error: '✕', warn: '⚠', info: 'ℹ' };
    const container = document.getElementById('toast-container');
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.innerHTML = `<span class="toast-icon">${icons[type] || 'ℹ'}</span><span class="toast-msg">${msg}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.classList.add('fade-out');
      setTimeout(() => el.remove(), 320);
    }, 3200);
  },

  /* ── Log panel ───────────────────────────────────────────── */
  log(msg, level = 'info') {
    const pane = document.getElementById('log-panel');
    if (!pane) return;
    const time = new Date().toLocaleTimeString('en', { hour12: false });
    const entry = document.createElement('div');
    entry.className = 'log-entry';
    const levelMap = { info: 'INFO', warn: 'WARN', error: 'ERR!', ok: 'DONE', dim: '···' };
    entry.innerHTML = `
      <span class="log-time">${time}</span>
      <span class="log-level ${level}">${levelMap[level] || level}</span>
      <span class="log-msg ${level}">${msg}</span>`;
    pane.appendChild(entry);
    pane.scrollTop = pane.scrollHeight;
  },

  clearLog() {
    const pane = document.getElementById('log-panel');
    if (pane) pane.innerHTML = '';
  },

  /* ── Status chip ─────────────────────────────────────────── */
  setStatus(status) {
    const chip = document.getElementById('status-chip');
    if (!chip) return;
    const map = {
      ready:   { cls: 'ready',   text: '● Ready' },
      running: { cls: 'running', text: '⟳ Running' },
      done:    { cls: 'done',    text: '✓ Done' },
      error:   { cls: 'error',   text: '✕ Error' }
    };
    const s = map[status] || map.ready;
    chip.className = `status-chip ${s.cls}`;
    chip.textContent = s.text;
  },

  /* ── File badge in header ────────────────────────────────── */
  setFileBadge(text) {
    const el = document.getElementById('file-badge-text');
    if (el) el.textContent = text || 'No file loaded';
    const dot = document.getElementById('file-badge-dot');
    if (dot) dot.style.display = text ? 'block' : 'none';
  },

  /* ── Progress bar ────────────────────────────────────────── */
  setProgress(pct) {
    const fill = document.getElementById('progress-fill');
    if (!fill) return;
    if (pct == null) {
      fill.classList.add('indeterminate');
      fill.style.width = '';
    } else {
      fill.classList.remove('indeterminate');
      fill.style.width = `${Math.min(100, pct)}%`;
    }
  },

  /* ── Table renderer ──────────────────────────────────────── */
  renderTable(containerId, headers, data, opts = {}) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const MAX = opts.maxRows || 1000;

    if (!headers.length) {
      container.innerHTML = this._emptyState(opts.emptyIcon || '📂', opts.emptyTitle || 'No data', opts.emptyDesc || 'Load a file to begin');
      return;
    }

    const rows = data.slice(0, MAX);
    let html = `<div class="data-table-wrap"><table class="data-table"><thead><tr>
      <th title="Row number">#</th>
      ${headers.map(h => `<th title="${this._esc(h)}">${this._esc(h)}</th>`).join('')}
    </tr></thead><tbody>`;

    rows.forEach((row, i) => {
      html += `<tr>`;
      html += `<td>${i + 1}</td>`;
      headers.forEach(h => {
        const v = row[h];
        const isEmpty = v === '' || v == null;
        html += `<td class="${isEmpty ? 'null-cell' : ''}" title="${this._esc(v)}">${isEmpty ? '—' : this._esc(v)}</td>`;
      });
      html += `</tr>`;
    });

    html += `</tbody></table></div>`;
    if (data.length > MAX) {
      html += `<div class="table-footer"><span>Showing ${MAX.toLocaleString()} of ${data.length.toLocaleString()} rows</span><span>Scroll to explore</span></div>`;
    } else {
      html += `<div class="table-footer"><span>${data.length.toLocaleString()} rows × ${headers.length} columns</span></div>`;
    }

    container.innerHTML = html;
    return { rowCount: data.length, colCount: headers.length };
  },

  /* ── Pane meta text ──────────────────────────────────────── */
  setPaneMeta(id, rows, cols) {
    const el = document.getElementById(id);
    if (el) el.textContent = rows != null ? `${rows.toLocaleString()} rows × ${cols} cols` : '';
  },

  /* ── Op list renderer ────────────────────────────────────── */
  renderOpList(ops) {
    const { OPS_REGISTRY } = window.DataFlow;
    const el = document.getElementById('op-list');
    if (!el) return;

    if (!ops.length) {
      el.innerHTML = `<div class="empty-state" style="padding:30px 20px">
        <div class="empty-state-icon">🧩</div>
        <div class="empty-state-title">No operations yet</div>
        <div class="empty-state-desc">Add operations below to transform your data</div>
      </div>`;
      return;
    }

    el.innerHTML = ops.map((op, idx) => {
      const def  = OPS_REGISTRY[op.type];
      const badge = `type-${def.type}`;
      const preview = this._opPreview(op);
      return `<div class="op-card ${op.enabled ? '' : 'disabled'}" id="op-card-${op.id}">
        <div class="op-card-head" onclick="App.toggleOpExpand(${op.id})">
          <div class="toggle ${op.enabled ? 'on' : ''}" onclick="event.stopPropagation(); App.toggleOp(${op.id})" title="${op.enabled ? 'Disable' : 'Enable'} operation"></div>
          <div class="op-num">${idx + 1}</div>
          <span class="badge ${badge}" style="flex-shrink:0">${def.type.toUpperCase()}</span>
          <span class="op-card-name">${def.icon} ${def.label}</span>
          <span class="op-card-chevron">▾</span>
        </div>
        <div class="op-card-body">
          <div class="op-card-desc">${def.desc}</div>
          ${preview ? `<div class="op-card-preview">${this._esc(preview)}</div>` : ''}
          <div class="op-card-actions">
            <button class="btn btn-ghost btn-sm" onclick="App.editOp(${op.id})" style="flex:1">⚙ Configure</button>
            ${idx > 0 ? `<button class="btn btn-ghost btn-icon btn-sm" onclick="App.moveOp(${op.id},-1)" title="Move up">↑</button>` : ''}
            ${idx < ops.length - 1 ? `<button class="btn btn-ghost btn-icon btn-sm" onclick="App.moveOp(${op.id},1)" title="Move down">↓</button>` : ''}
            <button class="btn btn-danger btn-icon btn-sm" onclick="App.removeOp(${op.id})" title="Remove">🗑</button>
          </div>
        </div>
      </div>`;
    }).join('');
  },

  _opPreview(op) {
    const cfg = op.config;
    switch (op.type) {
      case 'filter_rows':    return cfg.column ? `${cfg.column} ${cfg.operator} "${cfg.value}"` : null;
      case 'sort':           return cfg.column ? `ORDER BY ${cfg.column} ${cfg.direction?.toUpperCase()}` : null;
      case 'compute_column': return cfg.new_column ? `${cfg.new_column} = ${(cfg.expression || '').substring(0, 50)}` : null;
      case 'aggregate':      return (cfg.group_by?.length) ? `GROUP BY ${cfg.group_by.join(', ')}` : null;
      case 'select_columns': return (cfg.columns?.length) ? cfg.columns.join(', ') : null;
      case 'rename_columns': return Object.entries(cfg.mapping || {}).map(([k, v]) => `${k} → ${v}`).join(', ') || null;
      default: return null;
    }
  },

  /* ── Modal helpers ───────────────────────────────────────── */
  openModal(title, icon, bodyHtml, onSave) {
    document.getElementById('modal-icon').textContent  = icon;
    document.getElementById('modal-title').textContent = title;
    document.getElementById('modal-body').innerHTML    = bodyHtml;
    document.getElementById('modal-backdrop').classList.add('open');
    this._modalSaveCallback = onSave;
  },

  closeModal() {
    document.getElementById('modal-backdrop').classList.remove('open');
    this._modalSaveCallback = null;
  },

  saveModal() {
    if (this._modalSaveCallback) {
      const result = this._modalSaveCallback();
      if (result !== false) this.closeModal();
    }
  },

  /* ── Op config editor ────────────────────────────────────── */
  buildOpEditor(op) {
    const { OPS_REGISTRY, State } = window.DataFlow;
    const def  = OPS_REGISTRY[op.type];
    const cfg  = op.config;
    const cols = State.headers;

    const colSelect = (id, val) => `<select class="form-control" id="${id}">
      <option value="">— Select column —</option>
      ${cols.map(c => `<option value="${this._esc(c)}" ${val === c ? 'selected' : ''}>${this._esc(c)}</option>`).join('')}
    </select>`;

    const colPicker = (inputId, selectedArr, colorClass = '') => `
      <div class="col-picker" style="display:flex;flex-wrap:wrap;gap:5px;margin-top:4px">
        ${cols.map(h => `<div class="chip ${selectedArr.includes(h) ? 'col-selected' : ''}" onclick="UI._toggleChip(this,'${this._esc(inputId)}','${this._esc(h)}')">${this._esc(h)}</div>`).join('')}
      </div>
      <input type="hidden" id="${inputId}" value="${(selectedArr || []).join(',')}">`;

    switch (op.type) {

      case 'filter_rows': return `
        <div class="form-group">
          <label class="form-label">Column</label>
          ${colSelect('f_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Operator</label>
          <select class="form-control" id="f_op">
            ${['==','!=','>','>=','<','<=','contains','not_contains','starts_with','ends_with','is_null','is_not_null'].map(o => `<option ${cfg.operator===o?'selected':''}>${o}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">Value</label>
          <input class="form-control" id="f_val" value="${this._esc(cfg.value || '')}" placeholder="Comparison value (leave empty for null checks)">
        </div>`;

      case 'select_columns': return `
        <div class="form-group">
          <label class="form-label">Columns to keep</label>
          <div class="form-hint">Click to toggle selection. Order is preserved.</div>
          ${colPicker('sc_cols', cfg.columns || [])}
        </div>`;

      case 'rename_columns': return `
        <div class="form-group">
          <label class="form-label">Rename mapping</label>
          <div class="form-hint">One rename per line: <code>old_name = new_name</code></div>
          <textarea class="form-control mono" id="rc_map" rows="7">${Object.entries(cfg.mapping||{}).map(([k,v])=>`${k} = ${v}`).join('\n')}</textarea>
        </div>
        <div class="form-hint">Available columns: ${cols.join(', ') || 'load data first'}</div>`;

      case 'compute_column': return `
        <div class="form-group">
          <label class="form-label">New Column Name</label>
          <input class="form-control mono" id="cc_name" value="${this._esc(cfg.new_column || 'result')}">
        </div>
        <div class="form-group">
          <label class="form-label">JavaScript Expression</label>
          <textarea class="form-control mono" id="cc_expr" rows="4" placeholder="e.g. parseFloat(row['price']) * parseFloat(row['qty'])">${this._esc(cfg.expression || '')}</textarea>
          <div class="form-hint">Use <code>row["column_name"]</code> to reference values.<br>
          Examples: <code>row["a"] + row["b"]</code> · <code>new Date(row["date"]).getFullYear()</code> · <code>row["first"]+" "+row["last"]</code></div>
        </div>`;

      case 'sort': return `
        <div class="form-group">
          <label class="form-label">Sort by Column</label>
          ${colSelect('s_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Direction</label>
          <select class="form-control" id="s_dir">
            <option value="asc"  ${cfg.direction==='asc' ?'selected':''}>↑ Ascending (A → Z, 0 → 9)</option>
            <option value="desc" ${cfg.direction==='desc'?'selected':''}>↓ Descending (Z → A, 9 → 0)</option>
          </select>
        </div>
        <div class="form-group">
          <label class="check-wrap"><input type="checkbox" id="s_num" ${cfg.numeric?'checked':''}><span class="check-label">Treat values as numeric</span></label>
        </div>`;

      case 'deduplicate': return `
        <div class="form-group">
          <label class="form-label">Key Columns</label>
          <div class="form-hint">Select columns to define uniqueness. Leave empty to use all columns.</div>
          ${colPicker('dup_cols', cfg.columns || [])}
        </div>
        <div class="form-group" style="margin-top:12px">
          <label class="form-label">Keep</label>
          <select class="form-control" id="dup_keep">
            <option value="first" ${cfg.keep==='first'?'selected':''}>First occurrence</option>
            <option value="last"  ${cfg.keep==='last' ?'selected':''}>Last occurrence</option>
          </select>
        </div>`;

      case 'aggregate': return `
        <div class="form-group">
          <label class="form-label">Group By Columns</label>
          <div class="form-hint">The result will have one row per unique combination.</div>
          ${colPicker('agg_gb', cfg.group_by || [])}
        </div>
        <div class="form-group" style="margin-top:12px">
          <label class="form-label">Aggregations</label>
          <div class="form-hint">Format: <code>column : function : alias</code> — one per line.<br>Functions: sum · count · mean · min · max · first · last · std</div>
          <textarea class="form-control mono" id="agg_ops" rows="6">${(cfg.aggregations||[]).map(a=>`${a.column} : ${a.func} : ${a.alias||a.column+'_'+a.func}`).join('\n')}</textarea>
        </div>`;

      case 'fill_nulls': return `
        <div class="form-group">
          <label class="form-label">Column</label>
          ${colSelect('fn_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Fill Strategy</label>
          <select class="form-control" id="fn_strat" onchange="UI._toggleFillVal(this)">
            ${['value','forward_fill','backward_fill','mean','median','mode','zero','empty_string'].map(s=>`<option value="${s}" ${cfg.strategy===s?'selected':''}>${s.replace(/_/g,' ')}</option>`).join('')}
          </select>
        </div>
        <div class="form-group" id="fn_val_group" style="${cfg.strategy==='value'||!cfg.strategy?'':'display:none'}">
          <label class="form-label">Fill Value</label>
          <input class="form-control" id="fn_val" value="${this._esc(cfg.value||'')}">
        </div>`;

      case 'cast_types': return `
        <div class="form-group">
          <label class="form-label">Column</label>
          ${colSelect('ct_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Target Type</label>
          <select class="form-control" id="ct_type">
            ${['number','integer','string','boolean','date'].map(t=>`<option value="${t}" ${cfg.target_type===t?'selected':''}>${t}</option>`).join('')}
          </select>
        </div>`;

      case 'string_ops': return `
        <div class="form-group">
          <label class="form-label">Column</label>
          ${colSelect('so_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Operation</label>
          <select class="form-control" id="so_op" onchange="UI._toggleStringFields(this)">
            ${['upper','lower','trim','strip_html','replace','regex_replace','substring','pad_left','pad_right','extract_number'].map(o=>`<option value="${o}" ${cfg.operation===o?'selected':''}>${o}</option>`).join('')}
          </select>
        </div>
        <div id="so_extra_fields">
          <div class="form-group">
            <label class="form-label">Pattern / Search / Start,End</label>
            <input class="form-control mono" id="so_pat" value="${this._esc(cfg.pattern||'')}">
          </div>
          <div class="form-group">
            <label class="form-label">Replacement / Value / Pad char</label>
            <input class="form-control mono" id="so_rep" value="${this._esc(cfg.replacement||'')}">
          </div>
        </div>`;

      case 'split_column': return `
        <div class="form-group">
          <label class="form-label">Column to Split</label>
          ${colSelect('sp_col', cfg.column)}
        </div>
        <div class="form-group">
          <label class="form-label">Delimiter</label>
          <input class="form-control mono" id="sp_delim" value="${this._esc(cfg.delimiter||',')}">
        </div>
        <div class="form-group">
          <label class="form-label">New Column Names</label>
          <div class="form-hint">Comma-separated. e.g. <code>first_name, last_name</code></div>
          <input class="form-control mono" id="sp_names" value="${(cfg.new_columns||[]).join(', ')}">
        </div>`;

      case 'pivot': return `
        <div class="form-group">
          <label class="form-label">Index Column <span style="color:var(--ink3)">(row labels)</span></label>
          ${colSelect('pv_idx', cfg.index)}
        </div>
        <div class="form-group">
          <label class="form-label">Columns Column <span style="color:var(--ink3)">(pivot axis)</span></label>
          ${colSelect('pv_col', cfg.columns)}
        </div>
        <div class="form-group">
          <label class="form-label">Values Column</label>
          ${colSelect('pv_val', cfg.values)}
        </div>
        <div class="form-group">
          <label class="form-label">Aggregation</label>
          <select class="form-control" id="pv_agg">
            ${['sum','count','mean','min','max'].map(f=>`<option value="${f}" ${cfg.aggfunc===f?'selected':''}>${f}</option>`).join('')}
          </select>
        </div>`;

      default: return `<textarea class="form-control mono" id="raw_cfg" rows="10">${JSON.stringify(cfg, null, 2)}</textarea>`;
    }
  },

  /* ── Read op config from modal ───────────────────────────── */
  readOpConfig(type, cfg) {
    const gv  = id => document.getElementById(id)?.value ?? '';
    const gc  = id => document.getElementById(id)?.checked ?? false;

    switch (type) {
      case 'filter_rows':
        return { ...cfg, column: gv('f_col'), operator: gv('f_op'), value: gv('f_val') };
      case 'select_columns':
        return { ...cfg, columns: gv('sc_cols').split(',').map(s => s.trim()).filter(Boolean) };
      case 'rename_columns': {
        const mapping = {};
        gv('rc_map').split('\n').forEach(line => {
          const [k, ...rest] = line.split('=');
          if (k?.trim() && rest.length) mapping[k.trim()] = rest.join('=').trim();
        });
        return { ...cfg, mapping };
      }
      case 'compute_column':
        return { ...cfg, new_column: gv('cc_name'), expression: gv('cc_expr') };
      case 'sort':
        return { ...cfg, column: gv('s_col'), direction: gv('s_dir'), numeric: gc('s_num') };
      case 'deduplicate':
        return { ...cfg, columns: gv('dup_cols').split(',').map(s=>s.trim()).filter(Boolean), keep: gv('dup_keep') };
      case 'aggregate': {
        const aggs = gv('agg_ops').split('\n').filter(Boolean).map(l => {
          const parts = l.split(':').map(s => s.trim());
          return { column: parts[0], func: parts[1] || 'sum', alias: parts[2] || `${parts[0]}_${parts[1]}` };
        });
        return { ...cfg, group_by: gv('agg_gb').split(',').map(s=>s.trim()).filter(Boolean), aggregations: aggs };
      }
      case 'fill_nulls':
        return { ...cfg, column: gv('fn_col'), strategy: gv('fn_strat'), value: gv('fn_val') };
      case 'cast_types':
        return { ...cfg, column: gv('ct_col'), target_type: gv('ct_type') };
      case 'string_ops':
        return { ...cfg, column: gv('so_col'), operation: gv('so_op'), pattern: gv('so_pat'), replacement: gv('so_rep') };
      case 'split_column':
        return { ...cfg, column: gv('sp_col'), delimiter: gv('sp_delim'), new_columns: gv('sp_names').split(',').map(s=>s.trim()).filter(Boolean) };
      case 'pivot':
        return { ...cfg, index: gv('pv_idx'), columns: gv('pv_col'), values: gv('pv_val'), aggfunc: gv('pv_agg') };
      default: {
        try { return JSON.parse(gv('raw_cfg')); } catch { return cfg; }
      }
    }
  },

  /* ── Output config forms ─────────────────────────────────── */
  renderOutputConfig(type, cfg) {
    const el = document.getElementById('output-config-body');
    if (!el) return;
    switch (type) {
      case 'csv': el.innerHTML = `
        <div class="form-group">
          <label class="form-label">Filename</label>
          <input class="form-control" id="oc_filename" value="${cfg.filename}" oninput="App.patchOutput('filename',this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">Delimiter</label>
          <select class="form-control" id="oc_delim" onchange="App.patchOutput('delimiter',this.value)">
            <option value=","  ${cfg.delimiter===','  ?'selected':''}>Comma ( , )</option>
            <option value=";"  ${cfg.delimiter===';'  ?'selected':''}>Semicolon ( ; )</option>
            <option value="\t" ${cfg.delimiter==='\t' ?'selected':''}>Tab ( ⇥ )</option>
            <option value="|"  ${cfg.delimiter==='|'  ?'selected':''}>Pipe ( | )</option>
          </select>
        </div>
        <div class="form-group">
          <label class="check-wrap"><input type="checkbox" id="oc_header" ${cfg.include_header?'checked':''} onchange="App.patchOutput('include_header',this.checked)"><span class="check-label">Include header row</span></label>
        </div>`; break;

      case 'xlsx': el.innerHTML = `
        <div class="form-group">
          <label class="form-label">Filename</label>
          <input class="form-control" id="oc_filename" value="${cfg.filename}" oninput="App.patchOutput('filename',this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">Sheet Name</label>
          <input class="form-control" id="oc_sheet" value="${cfg.sheet_name}" oninput="App.patchOutput('sheet_name',this.value)">
        </div>`; break;

      case 'sqlite': el.innerHTML = `
        <div class="form-group">
          <label class="form-label">Filename</label>
          <input class="form-control" id="oc_filename" value="${cfg.filename}" oninput="App.patchOutput('filename',this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">Table Name</label>
          <input class="form-control mono" id="oc_table" value="${cfg.table_name}" oninput="App.patchOutput('table_name',this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">If Table Exists</label>
          <select class="form-control" onchange="App.patchOutput('if_exists',this.value)">
            <option value="replace" ${cfg.if_exists==='replace'?'selected':''}>Replace (drop & recreate)</option>
            <option value="append"  ${cfg.if_exists==='append' ?'selected':''}>Append rows</option>
            <option value="fail"    ${cfg.if_exists==='fail'   ?'selected':''}>Fail if exists</option>
          </select>
        </div>`; break;

      case 'json': el.innerHTML = `
        <div class="form-group">
          <label class="form-label">Filename</label>
          <input class="form-control" id="oc_filename" value="${cfg.filename}" oninput="App.patchOutput('filename',this.value)">
        </div>
        <div class="form-group">
          <label class="form-label">Structure</label>
          <select class="form-control" onchange="App.patchOutput('orientation',this.value)">
            <option value="records" ${cfg.orientation==='records'?'selected':''}>Records — [{col:val}, ...]</option>
            <option value="columns" ${cfg.orientation==='columns'?'selected':''}>Columns — {col: [vals]}</option>
            <option value="index"   ${cfg.orientation==='index'  ?'selected':''}>Index — {0: {col:val}}</option>
          </select>
        </div>
        <div class="form-group">
          <label class="check-wrap"><input type="checkbox" ${cfg.pretty?'checked':''} onchange="App.patchOutput('pretty',this.checked)"><span class="check-label">Pretty print (indented)</span></label>
        </div>`; break;
    }
  },

  /* ── Config JSON viewer ──────────────────────────────────── */
  renderConfigJson(config) {
    const el = document.getElementById('config-json-view');
    if (!el) return;
    el.innerHTML = this._syntaxHighlight(JSON.stringify(config, null, 2));
  },

  _syntaxHighlight(json) {
    return json
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"([\w$_][\w$_\s]*)"\s*:/g, '<span class="json-key">"$1"</span>:')
      .replace(/:\s*"([^"]*)"/g, ': <span class="json-str">"$1"</span>')
      .replace(/:\s*(true|false)/g, ': <span class="json-bool">$1</span>')
      .replace(/:\s*null/g, ': <span class="json-null">null</span>')
      .replace(/:\s*([\d.]+)/g, ': <span class="json-num">$1</span>');
  },

  /* ── Chip toggler (for column pickers) ───────────────────── */
  _toggleChip(el, inputId, col) {
    el.classList.toggle('col-selected');
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const cur = inp.value ? inp.value.split(',') : [];
    if (el.classList.contains('col-selected')) {
      if (!cur.includes(col)) cur.push(col);
    } else {
      const i = cur.indexOf(col);
      if (i >= 0) cur.splice(i, 1);
    }
    inp.value = cur.filter(Boolean).join(',');
  },

  _toggleFillVal(sel) {
    const g = document.getElementById('fn_val_group');
    if (g) g.style.display = sel.value === 'value' ? '' : 'none';
  },

  _toggleStringFields(sel) {
    const g = document.getElementById('so_extra_fields');
    const simple = ['upper','lower','trim','strip_html','extract_number'];
    if (g) g.style.display = simple.includes(sel.value) ? 'none' : '';
  },

  /* ── Sample dataset cards ────────────────────────────────── */
  renderSampleCards() {
    const samples = [
      { id: 'sales',     label: 'Sales Data',     icon: '📊', desc: '200 rows · revenue, products, regions' },
      { id: 'employees', label: 'Employees',       icon: '👥', desc: '200 rows · departments, salaries' },
      { id: 'orders',    label: 'Orders',          icon: '📦', desc: '200 rows · customers, shipping' },
    ];
    return samples.map(s => `
      <button class="add-op-btn" onclick="App.loadSample('${s.id}')" style="flex-direction:column;align-items:flex-start;padding:10px;height:auto;gap:3px">
        <span style="font-size:1.1rem">${s.icon} ${s.label}</span>
        <span style="font-size:.65rem;color:var(--ink3);font-family:var(--font-mono)">${s.desc}</span>
      </button>`).join('');
  },

  /* ── Helpers ─────────────────────────────────────────────── */
  _esc(v) {
    return String(v ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  },

  _emptyState(icon, title, desc) {
    return `<div class="empty-state">
      <div class="empty-state-icon">${icon}</div>
      <div class="empty-state-title">${title}</div>
      <div class="empty-state-desc">${desc}</div>
    </div>`;
  }
};

/* ── Export ─────────────────────────────────────────────────── */
window.DataFlow = window.DataFlow || {};
window.DataFlow.UI = UI;
