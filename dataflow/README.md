# ⬡ DataFlow ETL

<p align="center">
  <img src="https://img.shields.io/badge/version-2.0.0-0d9488?style=flat-square" />
  <img src="https://img.shields.io/badge/license-MIT-4f46e5?style=flat-square" />
  <img src="https://img.shields.io/badge/zero_build_step-✓-0d9488?style=flat-square" />
  <img src="https://img.shields.io/badge/browser_native-✓-0d9488?style=flat-square" />
</p>

<p align="center">
  <strong>A config-driven, browser-based ETL engine for CSV & Excel files.</strong><br>
  No install. No server. No build step. Just open <code>index.html</code>.
</p>

---

## 📁 Project Structure

```
dataflow/
├── index.html              ← Markup only. Clean, semantic HTML.
│
├── css/
│   ├── main.css            ← CSS variables, reset, layout, typography, animations
│   └── components.css      ← Buttons, forms, tables, modals, badges, cards
│
├── js/
│   ├── state.js            ← Central state store + EventBus + OPS_REGISTRY
│   ├── pipeline.js         ← All 12 ETL operation implementations
│   ├── io.js               ← File reading (CSV/XLSX) + output writing (CSV/XLSX/SQLite/JSON)
│   ├── ui.js               ← All UI rendering: tables, op list, modals, log, toasts
│   └── app.js              ← App controller: init, file handling, pipeline runner
│
├── examples/
│   ├── sales_pipeline.config.json
│   ├── employee_report.config.json
│   └── order_summary.config.json
│
├── README.md
├── CHANGELOG.md
├── CONTRIBUTING.md
├── LICENSE
└── .github/
    ├── workflows/deploy.yml
    ├── ISSUE_TEMPLATE/bug_report.md
    ├── ISSUE_TEMPLATE/feature_request.md
    └── PULL_REQUEST_TEMPLATE.md
```

---

## 🚀 Quick Start

```bash
git clone https://github.com/YOUR_USERNAME/dataflow-etl.git
cd dataflow-etl
open index.html    # macOS
start index.html   # Windows
xdg-open index.html # Linux
```

Or serve via GitHub Pages — the included workflow auto-deploys on push to `main`.

---

## ✨ Features

- **12 pipeline operations** — filter, transform, aggregate, pivot, and more
- **4 output formats** — CSV, Excel (XLSX), in-browser SQLite, JSON
- **Config-driven** — export/import your full pipeline as `pipeline.config.json`
- **Event-driven architecture** — state changes propagate via EventBus
- **Fully separated** — HTML / CSS / JS in distinct files
- **No frameworks** — vanilla JS, no build step, no npm

---

## 🏗 Architecture

### State (`js/state.js`)
The single source of truth. Holds all data, pipeline ops, and output config. Exposes mutation methods that emit events via `EventBus`. Components listen to events rather than directly coupling.

```javascript
State.addOp('filter_rows')   // → emits pipeline:change
State.setData(headers, rows) // → emits data:loaded
State.setStatus('running')   // → emits status:change
```

### EventBus
Lightweight pub/sub. Decouples state from UI.
```javascript
EventBus.on('pipeline:change', ops => UI.renderOpList(ops));
EventBus.on('data:loaded', ({ headers, count }) => ...);
```

### Pipeline (`js/pipeline.js`)
Pure data transformation. Each operation is a function: `(config, data[]) → data[]`. No side effects, no DOM access.

### IO (`js/io.js`)
File reading and output writing. Handles CSV parsing (auto-delimiter detection), XLSX via SheetJS, SQLite via sql.js WebAssembly, and JSON.

### UI (`js/ui.js`)
All DOM rendering. Stateless — receives data, renders HTML. Doesn't call State directly except through callbacks.

### App (`js/app.js`)
The controller. Wires event bus to UI, handles user interactions, orchestrates the pipeline run.

---

## ⚙️ Operations Reference

| Operation | Type | Description |
|-----------|------|-------------|
| `filter_rows` | Filter | Keep rows matching a condition |
| `select_columns` | Transform | Keep only chosen columns |
| `rename_columns` | Transform | Rename column headers |
| `compute_column` | Transform | Add column via JS expression |
| `sort` | Transform | Sort rows by a column |
| `deduplicate` | Transform | Remove duplicate rows |
| `fill_nulls` | Transform | Fill empty values (7 strategies) |
| `cast_types` | Transform | Convert column types |
| `string_ops` | Transform | 10 string transformations |
| `split_column` | Transform | Split one column into many |
| `aggregate` | Aggregate | Group-by with 8 agg functions |
| `pivot` | Aggregate | Pivot table reshape |

---

## 🤝 Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for the guide.

**Adding a new operation** — touch exactly 4 places:
1. `js/state.js` → add entry in `OPS_REGISTRY`
2. `index.html` → add button in the add-ops grid
3. `js/ui.js` → add `case` in `buildOpEditor()` and `readOpConfig()`
4. `js/pipeline.js` → add `case` in `_ops` object

---

## 📜 License

[MIT](LICENSE)
