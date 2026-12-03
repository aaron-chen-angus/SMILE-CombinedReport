# Changelog

All notable changes. Semantic versioning. `APP_VERSION` lives in `config/app.config.json` and is stamped into the footer, PDF and CSV filenames.

## 0.2.0 — 2026-12-03
- Reads three optional detail tabs written by the patched source apps: FA `Emotions`, PLR `Traces`, PD `TimeSeries` (`phase0-patches/`). Main tabs unchanged.
- FA: separate "Expression profile by procedure" chart (dashboard, PDF, print view).
- PD: timeline extended to arm-to-torso, finger curl and finger spread, driven by `pd-norms.json → seriesPanels`.
- Integrity → Summary: "Detail tabs" card with row and link counts. Gviz tab-signature check (a missing tab is no longer silently read as the first tab).

## 0.1.0 — 2026-12-03
- First prototype: gviz / Apps Script / CSV upload / RDS stub data sources; name and SGT-day matching with latest-attempt selection; Integrity view with suggested merges; FA, Speech, PLR and Pronator Drift panels with labelled fallbacks for pre-Phase-0 rows; A4 PDF report (11 sections plus title block); wide, long and integrity CSV exports; print-view fallback; in-browser tests.
