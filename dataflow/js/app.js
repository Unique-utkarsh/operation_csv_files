/* ============================================================
   DataFlow ETL — js/app.js
   Application controller: init, event wiring, main actions
   ============================================================ */

'use strict';

const App = {

  /* ── Init ────────────────────────────────────────────────── */
  init() {
    const { State, EventBus, UI } = window.DataFlow;

    // Wire event bus → UI
    EventBus.on('status:change',     s   => UI.setStatus(s));
    EventBus.on('pipeline:change',   ops => { UI.renderOpList(ops); UI.renderConfigJson(State.toConfig()); });
    EventBus.on('output:typeChange', t   => {
      UI.renderOutputConfig(t, State.outputConfig[t]);
      this._syncOutputTabs(t);
      UI.renderConfigJson(State.toConfig());
    });
    EventBus.on('output:configChange', () => UI.renderConfigJson(State.toConfig()));
    EventBus.on('data:loaded', ({ headers, count }) => {
      UI.setFileBadge(`${State.activeFile?.name || 'Sample'} · ${count.toLocaleString()} rows`);
    });

    // Drop zone
    this._initDropZone();

    // Sidebar tabs
    document.querySelectorAll('.nav-tab').forEach(tab => {
      tab.addEventListener('click', () => this.switchTab(tab.dataset.tab));
    });

    // Modal close on backdrop click
    document.getElementById('modal-backdrop').addEventListener('click', e => {
      if (e.target === document.getElementById('modal-backdrop')) UI.closeModal();
    });

    // Initial render
    UI.renderOpList(State.ops);
    UI.renderOutputConfig(State.outputType, State.outputConfig[State.outputType]);
    UI.setStatus('ready');
    UI.setFileBadge(null);
    UI.renderConfigJson(State.toConfig());

    // Sample cards
    document.getElementById('sample-cards').innerHTML = UI.renderSampleCards();

    // Render empty tables
    UI.renderTable('input-table', [], [], { emptyIcon: '📂', emptyTitle: 'No data loaded', emptyDesc: 'Drop a CSV or Excel file, or choose a sample dataset to get started.' });
    UI.renderTable('output-table', [], [], { emptyIcon: '⚙️', emptyTitle: 'No output yet', emptyDesc: 'Configure your pipeline and click Run Pipeline.' });

    UI.log('DataFlow ETL ready. Load a file or pick a sample dataset.', 'ok');
    UI.log('Add operations in the Pipeline tab, configure output in the Output tab, then run.', 'dim');
  },

  /* ── Drop zone ───────────────────────────────────────────── */
  _initDropZone() {
    const dz  = document.getElementById('dropzone');
    const inp = document.getElementById('file-input');
    if (!dz || !inp) return;

    dz.addEventListener('click', () => inp.click());
    inp.addEventListener('change', () => this.handleFiles(inp.files));
    dz.addEventListener('dragover',  e => { e.preventDefault(); dz.classList.add('dragover'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
    dz.addEventListener('drop', e => {
      e.preventDefault();
      dz.classList.remove('dragover');
      this.handleFiles(e.dataTransfer.files);
    });
  },

  /* ── File handling ───────────────────────────────────────── */
  async handleFiles(files) {
    const { State, IO, UI } = window.DataFlow;
    for (const file of files) {
      if (State.files.find(f => f.name === file.name)) continue;
      State.files.push(file);
    }
    this._renderFileList();
    if (files.length > 0) await this.loadFile(files[0]);
  },

  _renderFileList() {
    const { State, UI } = window.DataFlow;
    const el = document.getElementById('file-list');
    if (!el) return;
    el.innerHTML = State.files.map(f => `
      <div class="file-pill ${State.activeFile?.name === f.name ? 'active' : ''}" onclick="App.loadFile('${f.name}')">
        <span class="file-pill-icon">${f.name.endsWith('.csv') ? '📄' : '📊'}</span>
        <span class="file-pill-name">${UI._esc(f.name)}</span>
        <span class="file-pill-size">${(f.size / 1024).toFixed(1)}K</span>
        <span class="file-pill-remove" onclick="event.stopPropagation();App.removeFile('${f.name}')">✕</span>
      </div>`).join('');
  },

  async loadFile(fileOrName) {
    const { State, IO, UI } = window.DataFlow;
    const file = typeof fileOrName === 'string'
      ? State.files.find(f => f.name === fileOrName)
      : fileOrName;
    if (!file) return;

    try {
      const result = await IO.loadFile(file);
      State.activeFile = file;

      if (result.type === 'csv') {
        State.setData(result.headers, result.rows);
        this._displayData(result.headers, result.rows);
        UI.log(`Loaded: ${file.name} · ${result.rows.length.toLocaleString()} rows × ${result.headers.length} cols (delimiter: "${result.meta.delimiter}")`, 'ok');
        document.getElementById('sheet-select').innerHTML = '<option value="">— CSV file —</option>';
      } else {
        // Excel: show sheet selector
        State._workbook = result.workbook;
        State._workbookSheets = result.sheets;
        const sel = document.getElementById('sheet-select');
        sel.innerHTML = result.sheets.map(s => `<option value="${UI._esc(s)}">${UI._esc(s)}</option>`).join('');
        sel.onchange = () => this.loadSheet(sel.value);
        State.activeFile = file;
        await this.loadSheet(result.sheets[0]);
      }
      this._renderFileList();
    } catch (e) {
      UI.toast(`Failed to load file: ${e.message}`, 'error');
      UI.log(`Error loading ${file.name}: ${e.message}`, 'error');
    }
  },

  async loadSheet(sheetName) {
    const { State, UI } = window.DataFlow;
    if (!State._workbook) return;
    const { headers, rows } = State._workbook.getSheet(sheetName, State.previewLimit);
    State.activeSheet = sheetName;
    State.setData(headers, rows);
    this._displayData(headers, rows);
    UI.log(`Sheet "${sheetName}": ${rows.length.toLocaleString()} rows × ${headers.length} cols`, 'ok');
  },

  _displayData(headers, rows) {
    const { UI } = window.DataFlow;
    UI.renderTable('input-table', headers, rows, {
      emptyIcon: '📂', emptyTitle: 'Empty dataset', emptyDesc: 'The file loaded but contained no rows.'
    });
    UI.setPaneMeta('input-meta', rows.length, headers.length);
    document.getElementById('run-btn').disabled = false;
    document.getElementById('preview-btn').disabled = false;
    UI.renderConfigJson(window.DataFlow.State.toConfig());
  },

  removeFile(name) {
    const { State, UI } = window.DataFlow;
    State.files = State.files.filter(f => f.name !== name);
    if (State.activeFile?.name === name) {
      State.activeFile = null;
      State.setData([], []);
      UI.renderTable('input-table', [], [], { emptyIcon: '📂', emptyTitle: 'No data loaded', emptyDesc: 'Drop a file or pick a sample to start.' });
      UI.setPaneMeta('input-meta', null);
      UI.setFileBadge(null);
    }
    this._renderFileList();
  },

  /* ── Sample data ─────────────────────────────────────────── */
  loadSample(type) {
    const { State, UI } = window.DataFlow;
    const { headers, rows } = this._generateSample(type);
    State.activeFile = { name: `${type}_sample.csv`, size: 0 };
    State.activeSheet = null;
    State._workbook = null;
    State.setData(headers, rows);
    this._displayData(headers, rows);
    document.getElementById('sheet-select').innerHTML = '<option value="">— sample data —</option>';
    UI.log(`Sample dataset "${type}" loaded: ${rows.length} rows × ${headers.length} cols`, 'ok');
    this.switchTab('source');
  },

  _generateSample(type) {
    const rand = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const rn   = (min, max) => +(Math.random() * (max - min) + min).toFixed(2);
    const date = (offset) => { const d = new Date(2024, Math.floor(offset/28)%12, (offset%28)+1); return d.toISOString().split('T')[0]; };

    if (type === 'sales') {
      const prods    = ['Widget A','Widget B','Gadget Pro','Gadget Lite','SuperTool','EcoItem'];
      const cats     = ['Electronics','Hardware','Software','Accessories'];
      const regions  = ['North','South','East','West','Central'];
      const reps     = ['Alice Johnson','Bob Smith','Carol White','Dave Brown','Eve Davis'];
      const statuses = ['completed','pending','returned','cancelled'];
      const rows = Array.from({ length: 200 }, (_, i) => {
        const u = Math.floor(rn(1, 100));
        const p = rn(10, 250);
        const d = rn(0, 0.3);
        return { date: date(i), product: rand(prods), category: rand(cats), region: rand(regions),
          sales_rep: rand(reps), units: u, unit_price: p, revenue: +(u * p * (1 - d)).toFixed(2),
          discount: d, status: statuses[i % statuses.length] };
      });
      return { headers: ['date','product','category','region','sales_rep','units','unit_price','revenue','discount','status'], rows };
    }

    if (type === 'employees') {
      const depts  = ['Engineering','Sales','Marketing','HR','Finance','Operations'];
      const titles = ['Junior','Senior','Lead','Manager','Director'];
      const cities = ['New York','San Francisco','Austin','Chicago','Boston','Seattle'];
      const perfs  = ['A','B','C','D'];
      const rows = Array.from({ length: 200 }, (_, i) => ({
        emp_id: `E${String(i+1).padStart(4,'0')}`, name: `Employee ${i+1}`,
        department: depts[i % depts.length], title: titles[i % titles.length],
        salary: Math.floor(rn(45000, 150000)), hire_date: date(i * 2),
        age: Math.floor(rn(24, 58)), city: rand(cities),
        active: i % 8 !== 0 ? 'true' : 'false', performance: perfs[i % perfs.length]
      }));
      return { headers: ['emp_id','name','department','title','salary','hire_date','age','city','active','performance'], rows };
    }

    if (type === 'orders') {
      const carriers = ['FedEx','UPS','DHL','USPS'];
      const statuses = ['shipped','delivered','processing','cancelled','returned'];
      const prods    = ['Product Alpha','Product Beta','Product Gamma','Product Delta','Product Epsilon'];
      const rows = Array.from({ length: 200 }, (_, i) => {
        const od = date(i);
        const sdDate = new Date(od); sdDate.setDate(sdDate.getDate() + Math.floor(rn(1, 8)));
        return {
          order_id: `ORD-${String(i+1).padStart(5,'0')}`,
          customer_id: `C${String(Math.floor(i/3)+1).padStart(4,'0')}`,
          customer: `Customer ${Math.floor(i/3)+1}`, product: rand(prods),
          quantity: Math.floor(rn(1, 15)), price: rn(20, 500),
          order_date: od, ship_date: i % statuses.length > 0 ? sdDate.toISOString().split('T')[0] : '',
          carrier: rand(carriers), status: statuses[i % statuses.length]
        };
      });
      return { headers: ['order_id','customer_id','customer','product','quantity','price','order_date','ship_date','carrier','status'], rows };
    }

    return { headers: [], rows: [] };
  },

  /* ── Sidebar tabs ────────────────────────────────────────── */
  switchTab(name) {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === name));
    document.querySelectorAll('.sidebar-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === name));
    if (name === 'config') window.DataFlow.UI.renderConfigJson(window.DataFlow.State.toConfig());
  },

  /* ── Pipeline operations ─────────────────────────────────── */
  addOp(type) {
    const { State } = window.DataFlow;
    State.addOp(type);
    this.switchTab('pipeline');
    // scroll op list to bottom
    setTimeout(() => {
      const el = document.getElementById('op-list');
      if (el) el.scrollTop = el.scrollHeight;
    }, 50);
  },

  removeOp(id)       { window.DataFlow.State.removeOp(id); },
  toggleOp(id)       { window.DataFlow.State.toggleOp(id); },
  moveOp(id, dir)    { window.DataFlow.State.moveOp(id, dir); },

  toggleOpExpand(id) {
    const card = document.getElementById(`op-card-${id}`);
    if (card) card.classList.toggle('expanded');
  },

  editOp(id) {
    const { State, UI, OPS_REGISTRY } = window.DataFlow;
    const op  = State.ops.find(o => o.id === id);
    const def = OPS_REGISTRY[op.type];
    if (!op) return;
    UI.openModal(`Configure: ${def.label}`, def.icon, UI.buildOpEditor(op), () => {
      const newConfig = UI.readOpConfig(op.type, op.config);
      State.updateOpConfig(id, newConfig);
      UI.toast('Operation updated', 'success');
    });
    this._currentEditOpId = id;
  },

  /* ── Output ──────────────────────────────────────────────── */
  setOutputType(type) { window.DataFlow.State.setOutputType(type); },

  _syncOutputTabs(type) {
    document.querySelectorAll('.output-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.type === type);
    });
  },

  patchOutput(key, value) { window.DataFlow.State.patchOutputConfig(key, value); },

  /* ── Run pipeline ────────────────────────────────────────── */
  async runPipeline(previewOnly = false) {
    const { State, Pipeline, IO, UI } = window.DataFlow;

    if (!State.rawData.length) {
      UI.toast('Load a file first', 'warn');
      return;
    }

    UI.clearLog();
    this.switchOutputView('log');

    State.setStatus('running');
    UI.setProgress(null); // indeterminate
    document.getElementById('run-btn').classList.add('loading');
    document.getElementById('run-btn').disabled = true;

    UI.log('━━━ Pipeline started ━━━', 'ok');
    UI.log(`Input: ${State.rawData.length.toLocaleString()} rows × ${State.headers.length} cols`, 'dim');

    const activeOps = State.ops.filter(o => o.enabled);
    UI.log(`Active operations: ${activeOps.length}`, 'dim');

    try {
      const result = await Pipeline.run(
        State.rawData,
        State.ops,
        ({ op, index, total, before, after }) => {
          const def = window.DataFlow.OPS_REGISTRY[op.type];
          UI.log(`[${index+1}/${total}] ${def.icon} ${def.label}: ${before.toLocaleString()} → ${after.toLocaleString()} rows`, 'info');
          UI.setProgress(((index + 1) / total) * 80);
        }
      );

      const outHeaders = result.length ? Object.keys(result[0]) : [];
      State.outputData = result;

      UI.log(`━━━ Pipeline complete: ${result.length.toLocaleString()} rows × ${outHeaders.length} cols ━━━`, 'ok');

      // Render output table
      UI.renderTable('output-table', outHeaders, result, {
        emptyIcon: '✓', emptyTitle: 'Empty result', emptyDesc: 'Pipeline ran but produced no rows.'
      });
      UI.setPaneMeta('output-meta', result.length, outHeaders.length);

      if (!previewOnly) {
        UI.log('Writing output...', 'info');
        UI.setProgress(90);
        await this._writeOutput(outHeaders, result);
        UI.setProgress(100);
        document.getElementById('download-btn').disabled = false;
        UI.toast('Pipeline complete — ready to download!', 'success');
      } else {
        UI.setProgress(100);
        UI.toast(`Preview ready: ${result.length.toLocaleString()} rows`, 'success');
        this.switchOutputView('table');
      }

      State.setStatus('done');
    } catch (err) {
      UI.log(`ERROR: ${err.message}`, 'error');
      UI.toast(err.message, 'error');
      State.setStatus('error');
      UI.setProgress(0);
    }

    document.getElementById('run-btn').classList.remove('loading');
    document.getElementById('run-btn').disabled = false;
    setTimeout(() => UI.setProgress(0), 1500);
  },

  async _writeOutput(headers, data) {
    const { State, IO, UI } = window.DataFlow;
    const type = State.outputType;
    const cfg  = State.outputConfig[type];
    let blob;

    try {
      switch (type) {
        case 'csv':    blob = IO.toCSV(headers, data, cfg); break;
        case 'xlsx':   blob = IO.toXLSX(data, cfg); break;
        case 'json':   blob = IO.toJSON(headers, data, cfg); break;
        case 'sqlite': blob = await IO.toSQLite(headers, data, cfg); break;
      }
      State.outputBlob = blob;
      UI.log(`Output ready: ${type.toUpperCase()} · ${(blob.size / 1024).toFixed(1)} KB`, 'ok');
    } catch (e) {
      UI.log(`Output write error: ${e.message}`, 'error');
      throw e;
    }
  },

  downloadOutput() {
    const { State, IO, UI } = window.DataFlow;
    if (!State.outputBlob) { UI.toast('Run the pipeline first', 'warn'); return; }
    const filename = State.outputConfig[State.outputType].filename || `output.${State.outputType}`;
    IO.download(State.outputBlob, filename);
    UI.log(`Downloaded: ${filename}`, 'ok');
    UI.toast(`Downloaded ${filename}`, 'success');
  },

  /* ── Output view toggle ──────────────────────────────────── */
  switchOutputView(view) {
    const tableEl = document.getElementById('output-table');
    const logEl   = document.getElementById('log-panel');
    const btnT    = document.getElementById('btn-view-table');
    const btnL    = document.getElementById('btn-view-log');
    if (tableEl) tableEl.style.display = view === 'table' ? 'flex' : 'none';
    if (logEl)   logEl.style.display   = view === 'log'   ? 'flex' : 'none';
    if (btnT) btnT.classList.toggle('active', view === 'table');
    if (btnL) btnL.classList.toggle('active', view === 'log');
  },

  /* ── Config export / import ──────────────────────────────── */
  async exportConfig() {
    const { State, IO, UI } = window.DataFlow;
    IO.downloadConfig(State.toConfig());
    UI.toast('Config exported', 'success');
    UI.log('Pipeline config exported as pipeline.config.json', 'ok');
  },

  async importConfig() {
    const { State, IO, UI } = window.DataFlow;
    try {
      const cfg = await IO.importConfig();
      State.loadConfig(cfg);
      UI.toast('Config imported successfully', 'success');
      UI.log('Pipeline config imported', 'ok');
    } catch (e) {
      UI.toast(`Import failed: ${e.message}`, 'error');
      UI.log(`Config import error: ${e.message}`, 'error');
    }
  },

  /* ── Copy table as TSV ───────────────────────────────────── */
  copyTable(which) {
    const { State, UI } = window.DataFlow;
    const data    = which === 'input' ? State.rawData : State.outputData;
    const headers = data.length ? Object.keys(data[0]) : [];
    const tsv     = [headers.join('\t'), ...data.map(r => headers.map(h => r[h] ?? '').join('\t'))].join('\n');
    navigator.clipboard.writeText(tsv)
      .then(() => UI.toast('Copied to clipboard (TSV)', 'success'))
      .catch(() => UI.toast('Copy failed', 'error'));
  },

  /* ── Resizer ─────────────────────────────────────────────── */
  initResizer() {
    const resizer = document.getElementById('h-resizer');
    const topPane = document.getElementById('top-pane');
    if (!resizer || !topPane) return;
    let dragging = false, startY, startH;
    resizer.addEventListener('mousedown', e => {
      dragging = true; startY = e.clientY; startH = topPane.offsetHeight;
      document.body.style.userSelect = 'none'; document.body.style.cursor = 'row-resize';
    });
    document.addEventListener('mousemove', e => {
      if (!dragging) return;
      const newH = Math.max(80, Math.min(window.innerHeight - 200, startH + e.clientY - startY));
      topPane.style.height = newH + 'px';
      topPane.style.flex = 'none';
    });
    document.addEventListener('mouseup', () => {
      dragging = false;
      document.body.style.userSelect = '';
      document.body.style.cursor = '';
    });
  }
};

/* ── Boot ───────────────────────────────────────────────────── */
window.DataFlow = window.DataFlow || {};
window.DataFlow.App = App;
window.App = App; // global shortcut for inline handlers

document.addEventListener('DOMContentLoaded', () => {
  App.init();
  App.initResizer();
  App.switchOutputView('log');
});
