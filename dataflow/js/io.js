/* ============================================================
   DataFlow ETL — js/io.js
   File reading, parsing (CSV / XLSX), output writing
   ============================================================ */

'use strict';

const IO = {

  /* ── CSV PARSER ─────────────────────────────────────────── */
  parseCSV(text, limitRows = 50000) {
    // Detect delimiter
    const candidates = [',', '\t', ';', '|'];
    const firstLine  = text.split('\n')[0] || '';
    let delim = ',';
    let maxCount = 0;
    candidates.forEach(d => {
      const re = new RegExp(d === '|' ? '\\|' : d, 'g');
      const count = (firstLine.match(re) || []).length;
      if (count > maxCount) { maxCount = count; delim = d; }
    });

    // Robust RFC-4180 parser
    const parseRow = (line) => {
      const cells = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === delim && !inQ) {
          cells.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cells.push(cur);
      return cells.map(c => c.trim());
    };

    const lines   = text.split('\n').filter(l => l.trim());
    const headers = parseRow(lines[0]);
    const rows    = [];
    const limit   = Math.min(lines.length - 1, limitRows);

    for (let i = 1; i <= limit; i++) {
      const cells = parseRow(lines[i]);
      const obj   = {};
      headers.forEach((h, j) => obj[h] = cells[j] ?? '');
      rows.push(obj);
    }

    return { headers, rows, delimiter: delim, totalLines: lines.length - 1 };
  },

  /* ── EXCEL READER ───────────────────────────────────────── */
  parseXLSX(buffer) {
    const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
    return {
      sheetNames: wb.SheetNames,
      getSheet(name, limitRows = 50000) {
        const ws   = wb.Sheets[name];
        const rows = XLSX.utils.sheet_to_json(ws, { defval: '', raw: false });
        const headers = rows.length ? Object.keys(rows[0]) : [];
        return { headers, rows: rows.slice(0, limitRows) };
      }
    };
  },

  /* ── FILE LOADING ───────────────────────────────────────── */
  async loadFile(file) {
    const ext = file.name.split('.').pop().toLowerCase();
    if (ext === 'csv') {
      const text = await file.text();
      const { headers, rows, delimiter, totalLines } = this.parseCSV(text);
      return { type: 'csv', headers, rows, meta: { delimiter, totalLines } };
    } else if (['xlsx', 'xls'].includes(ext)) {
      const buf = await file.arrayBuffer();
      const wb  = this.parseXLSX(buf);
      return { type: 'xlsx', workbook: wb, sheets: wb.sheetNames };
    }
    throw new Error(`Unsupported file type: .${ext}`);
  },

  /* ── CSV OUTPUT ─────────────────────────────────────────── */
  toCSV(headers, data, cfg = {}) {
    const d = cfg.delimiter || ',';
    const q = cfg.quote     || '"';
    const escape = (v) => {
      const s = String(v ?? '');
      return s.includes(d) || s.includes(q) || s.includes('\n') || s.includes('\r')
        ? `${q}${s.replace(new RegExp(q, 'g'), q + q)}${q}`
        : s;
    };
    const lines = [];
    if (cfg.include_header !== false) lines.push(headers.map(escape).join(d));
    data.forEach(row => lines.push(headers.map(h => escape(row[h] ?? '')).join(d)));
    return new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  },

  /* ── XLSX OUTPUT ────────────────────────────────────────── */
  toXLSX(data, cfg = {}) {
    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, cfg.sheet_name || 'Sheet1');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    return new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  },

  /* ── JSON OUTPUT ────────────────────────────────────────── */
  toJSON(headers, data, cfg = {}) {
    let json;
    switch (cfg.orientation) {
      case 'columns': {
        json = {};
        headers.forEach(h => json[h] = data.map(r => r[h]));
        break;
      }
      case 'index': {
        json = {};
        data.forEach((r, i) => json[i] = r);
        break;
      }
      default:
        json = data;
    }
    const str = cfg.pretty ? JSON.stringify(json, null, 2) : JSON.stringify(json);
    return new Blob([str], { type: 'application/json' });
  },

  /* ── SQLITE OUTPUT ──────────────────────────────────────── */
  async toSQLite(headers, data, cfg = {}) {
    const SQL = await initSqlJs({
      locateFile: f => `https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.2/${f}`
    });
    const db    = new SQL.Database();
    const table = cfg.table_name || 'data';

    if (cfg.if_exists === 'replace') db.run(`DROP TABLE IF EXISTS "${table}"`);

    const colDefs = headers.map(h => `"${h.replace(/"/g, '""')}" TEXT`).join(', ');
    db.run(`CREATE TABLE IF NOT EXISTS "${table}" (${colDefs})`);

    const placeholders = headers.map(() => '?').join(', ');
    const stmt = db.prepare(`INSERT INTO "${table}" VALUES (${placeholders})`);
    const batchSize = 500;
    for (let i = 0; i < data.length; i += batchSize) {
      const batch = data.slice(i, i + batchSize);
      db.run('BEGIN');
      batch.forEach(row => stmt.run(headers.map(h => String(row[h] ?? ''))));
      db.run('COMMIT');
    }
    stmt.free();

    const buf = db.export();
    db.close();
    return new Blob([buf], { type: 'application/x-sqlite3' });
  },

  /* ── DOWNLOAD HELPER ────────────────────────────────────── */
  download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a   = Object.assign(document.createElement('a'), { href: url, download: filename });
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  },

  /* ── CONFIG JSON EXPORT ─────────────────────────────────── */
  downloadConfig(config) {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    this.download(blob, 'pipeline.config.json');
  },

  /* ── CONFIG JSON IMPORT ─────────────────────────────────── */
  async importConfig() {
    return new Promise((resolve, reject) => {
      const inp = Object.assign(document.createElement('input'), { type: 'file', accept: '.json' });
      inp.onchange = async () => {
        try {
          const text = await inp.files[0].text();
          resolve(JSON.parse(text));
        } catch (e) { reject(e); }
      };
      inp.click();
    });
  }
};

/* ── Export ─────────────────────────────────────────────────── */
window.DataFlow = window.DataFlow || {};
window.DataFlow.IO = IO;
