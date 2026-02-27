# Contributing to DataFlow ETL

Thank you for your interest in contributing! This is a single-file project, which makes contributing very straightforward.

---

## Getting Started

```bash
git clone https://github.com/YOUR_USERNAME/dataflow-etl.git
cd dataflow-etl
open index.html   # No build step needed
```

---

## Project Structure

Everything lives in `index.html`. The file is structured in clear sections marked with `// ═══` comments:

| Section | What it does |
|---------|-------------|
| `STATE` | Central application state object |
| `LOG` | Log panel helpers |
| `FILE HANDLING` | File drag/drop, parsing CSV/XLSX |
| `SAMPLE DATA` | Built-in sample dataset generators |
| `TABLE RENDERING` | HTML table builder |
| `SIDEBAR PANELS` | Tab switching logic |
| `OPERATIONS` | `OP_DEFS`, `addOp`, `renderOps` |
| `OP EDITOR MODAL` | Per-operation config UI |
| `OUTPUT CONFIG` | Output format settings UI |
| `PIPELINE EXECUTION` | `runPipeline`, `applyOp` |
| `OUTPUT WRITING` | Serialize to CSV / XLSX / SQLite / JSON |
| `CONFIG JSON` | Export / import pipeline config |

---

## Adding a New Operation

### Step 1 — Register in `OP_DEFS`

```javascript
your_op: {
  label: 'Your Operation',
  badge: 'transform',        // filter | transform | aggregate | output
  icon: '🔧',
  defaults: { column: '', your_field: 'default' },
  description: 'What it does in one sentence',
},
```

### Step 2 — Add the chip in the HTML

```html
<div class="add-op-chip" onclick="addOp('your_op')">🔧 Your Op</div>
```

### Step 3 — Build the config form in `buildOpEditor()`

```javascript
case 'your_op': return `
  <label>Column</label>
  <select id="yo_col">
    <option value="">—</option>
    ${cols.map(h => `<option value="${h}">${h}</option>`).join('')}
  </select>
  <label>Your Field</label>
  <input id="yo_field" value="${cfg.your_field || ''}">
`;
```

### Step 4 — Save config in `saveModal()`

```javascript
case 'your_op':
  cfg.column = gv('yo_col');
  cfg.your_field = gv('yo_field');
  break;
```

### Step 5 — Implement the transform in `applyOp()`

```javascript
case 'your_op': {
  const col = cfg.column;
  return data.map(row => {
    const r = { ...row };
    r[col] = /* your transformation */;
    return r;
  });
}
```

---

## Code Style

- Use `const` / `let`, no `var`
- Keep functions focused — one job per function
- Add `log('...', 'info')` calls inside `applyOp` for user-visible progress
- Match the existing naming patterns: `cfg`, `row`, `data`, `headers`
- No external dependencies — keep it a single HTML file

---

## Submitting a PR

1. Fork → branch → change → test
2. Fill out the PR template
3. Make sure it works in Chrome **and** Firefox before submitting
