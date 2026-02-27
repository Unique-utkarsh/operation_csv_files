/* ============================================================
   DataFlow ETL — js/state.js
   Central state store + simple event bus
   ============================================================ */

'use strict';

/* ── Event Bus ───────────────────────────────────────────────── */
const EventBus = {
  _handlers: {},
  on(event, fn) {
    if (!this._handlers[event]) this._handlers[event] = [];
    this._handlers[event].push(fn);
    return () => this.off(event, fn);
  },
  off(event, fn) {
    this._handlers[event] = (this._handlers[event] || []).filter(h => h !== fn);
  },
  emit(event, data) {
    (this._handlers[event] || []).forEach(fn => fn(data));
  }
};

/* ── State ───────────────────────────────────────────────────── */
const State = {
  // Source
  files: [],
  activeFile: null,
  activeSheet: null,
  rawData: [],
  headers: [],
  previewLimit: 500,

  // Pipeline
  ops: [],
  _opIdCounter: 0,

  // Output
  outputType: 'csv',       // csv | xlsx | sqlite | json
  outputData: [],
  outputBlob: null,
  outputConfig: {
    csv:    { filename: 'output.csv',     delimiter: ',', quote: '"', include_header: true },
    xlsx:   { filename: 'output.xlsx',    sheet_name: 'Sheet1' },
    sqlite: { filename: 'output.sqlite',  table_name: 'data', if_exists: 'replace' },
    json:   { filename: 'output.json',    orientation: 'records', pretty: true }
  },

  // Runtime
  status: 'ready',    // ready | running | done | error
  sqlDb: null,

  // ── Mutations ───────────────────────────────────────────────
  setStatus(s) {
    this.status = s;
    EventBus.emit('status:change', s);
  },

  setData(headers, rows) {
    this.headers = headers;
    this.rawData  = rows;
    EventBus.emit('data:loaded', { headers, count: rows.length });
  },

  addOp(type) {
    const id = ++this._opIdCounter;
    const def = OPS_REGISTRY[type];
    if (!def) return null;
    const op = {
      id,
      type,
      enabled: true,
      config: JSON.parse(JSON.stringify(def.defaults))
    };
    this.ops.push(op);
    EventBus.emit('pipeline:change', this.ops);
    return op;
  },

  removeOp(id) {
    this.ops = this.ops.filter(o => o.id !== id);
    EventBus.emit('pipeline:change', this.ops);
  },

  toggleOp(id) {
    const op = this.ops.find(o => o.id === id);
    if (op) { op.enabled = !op.enabled; EventBus.emit('pipeline:change', this.ops); }
  },

  moveOp(id, dir) {
    const i = this.ops.findIndex(o => o.id === id);
    const j = i + dir;
    if (j < 0 || j >= this.ops.length) return;
    [this.ops[i], this.ops[j]] = [this.ops[j], this.ops[i]];
    EventBus.emit('pipeline:change', this.ops);
  },

  updateOpConfig(id, config) {
    const op = this.ops.find(o => o.id === id);
    if (op) { op.config = config; EventBus.emit('pipeline:change', this.ops); }
  },

  setOutputType(type) {
    this.outputType = type;
    EventBus.emit('output:typeChange', type);
  },

  patchOutputConfig(key, value) {
    this.outputConfig[this.outputType][key] = value;
    EventBus.emit('output:configChange', this.outputConfig[this.outputType]);
  },

  // ── Serialisation ───────────────────────────────────────────
  toConfig() {
    return {
      source: { file: this.activeFile?.name || null, sheet: this.activeSheet },
      pipeline: this.ops.map(({ type, enabled, config }) => ({ type, enabled, config })),
      output: { type: this.outputType, ...this.outputConfig[this.outputType] }
    };
  },

  loadConfig(cfg) {
    // ops
    this.ops = (cfg.pipeline || []).map(o => ({
      id: ++this._opIdCounter,
      type: o.type,
      enabled: o.enabled !== false,
      config: o.config || {}
    }));
    // output
    if (cfg.output) {
      const { type, ...rest } = cfg.output;
      if (type) this.outputType = type;
      if (this.outputConfig[this.outputType]) Object.assign(this.outputConfig[this.outputType], rest);
    }
    EventBus.emit('pipeline:change', this.ops);
    EventBus.emit('output:typeChange', this.outputType);
  }
};

/* ── Operation Registry ─────────────────────────────────────── */
const OPS_REGISTRY = {
  filter_rows:     { label: 'Filter Rows',       icon: '🔍', type: 'filter',    desc: 'Keep only rows that match a condition.',          defaults: { column: '', operator: '==', value: '', logic: 'and' } },
  select_columns:  { label: 'Select Columns',    icon: '📋', type: 'transform', desc: 'Keep only the columns you choose.',               defaults: { columns: [] } },
  rename_columns:  { label: 'Rename Columns',    icon: '✏️', type: 'transform', desc: 'Rename one or more column headers.',              defaults: { mapping: {} } },
  compute_column:  { label: 'Compute Column',    icon: '➕', type: 'transform', desc: 'Add a new column using a JS expression.',         defaults: { new_column: 'result', expression: '' } },
  sort:            { label: 'Sort Rows',          icon: '↕️', type: 'transform', desc: 'Sort the dataset by a column.',                  defaults: { column: '', direction: 'asc', numeric: false } },
  deduplicate:     { label: 'Deduplicate',        icon: '🔗', type: 'transform', desc: 'Remove duplicate rows by key columns.',          defaults: { columns: [], keep: 'first' } },
  aggregate:       { label: 'Aggregate',          icon: '📊', type: 'aggregate', desc: 'Group rows and apply aggregate functions.',       defaults: { group_by: [], aggregations: [{ column: '', func: 'sum', alias: '' }] } },
  fill_nulls:      { label: 'Fill Nulls',         icon: '🔧', type: 'transform', desc: 'Replace empty/null values using a strategy.',    defaults: { column: '', strategy: 'value', value: '' } },
  cast_types:      { label: 'Cast Types',         icon: '🔤', type: 'transform', desc: 'Convert a column to a different data type.',     defaults: { column: '', target_type: 'number' } },
  string_ops:      { label: 'String Operations',  icon: 'Aa', type: 'transform', desc: 'Apply string transforms to a text column.',      defaults: { column: '', operation: 'upper', pattern: '', replacement: '' } },
  split_column:    { label: 'Split Column',       icon: '✂️', type: 'transform', desc: 'Split one column into multiple by a delimiter.', defaults: { column: '', delimiter: ',', new_columns: [] } },
  pivot:           { label: 'Pivot',              icon: '⊞', type: 'aggregate', desc: 'Reshape data from rows into columns.',            defaults: { index: '', columns: '', values: '', aggfunc: 'sum' } },
};

/* ── Export globals ─────────────────────────────────────────── */
window.DataFlow = window.DataFlow || {};
window.DataFlow.State      = State;
window.DataFlow.EventBus   = EventBus;
window.DataFlow.OPS_REGISTRY = OPS_REGISTRY;
