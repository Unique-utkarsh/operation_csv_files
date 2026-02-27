# Changelog

All notable changes to DataFlow ETL will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2025-02-27

### Added
- Initial release
- 12 pipeline operations: filter_rows, select_columns, rename_columns, compute_column, sort, deduplicate, aggregate, fill_nulls, cast_types, string_ops, split_column, pivot
- 4 output formats: CSV, XLSX, SQLite, JSON
- Config import/export as `pipeline.config.json`
- Drag-and-drop file loading for CSV and Excel files
- Multi-sheet Excel support
- Auto-delimiter detection for CSV (comma, semicolon, tab, pipe)
- 3 built-in sample datasets: Sales, Employees, Orders
- Resizable input/output split pane
- Live execution log with timestamps
- In-browser SQLite via sql.js WebAssembly
- Single-file distribution (zero build step)

---

## [Unreleased]

### Planned
- Join / merge two datasets
- Conditional column (if/else transform)
- Date parsing and formatting operation
- Column statistics panel (min, max, mean, nulls %)
- Undo/redo for pipeline changes
- Dark/light theme toggle
- Offline-first mode (inline CDN scripts)
- Multiple output files in one run
