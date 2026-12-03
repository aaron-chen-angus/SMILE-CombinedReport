# SMILE Combined Report

Clinician dashboard, PDF report and combined CSV for the four SMILE screening apps (Facial Asymmetry, Speech Signal, Pupillary Light Reflex, Pronator Drift). Project RPO_26GAP103, Republic Polytechnic School of Sports & Health, industry partner StraitSoft.

> **Research prototype — screening indicators only, not a diagnosis. If symptoms are sudden, call 995.**

The app keeps only people who completed **all four tests on the same Singapore calendar day**, uses the **latest attempt** of each test, and names each case `DISPLAY NAME - DDMMYYYY`.

Live URL (after deployment): `https://aaron-chen-angus.github.io/SMILE-CombinedReport/`

## What is in the box

| Path | Purpose |
|---|---|
| `index.html` | Dashboard (picker, identity, status strip, four test panels, Integrity view, PDF, CSV) |
| `print.html` | Print-view fallback for browsers where the PDF fails |
| `tests.html` | In-browser unit tests (no Node needed) |
| `tools/dictionary.html` | Lists every wide-CSV column from the loaded data, plus all case IDs |
| `tools/pdfcheck.html` | Builds PDFs from the fixtures and checks their structure |
| `config/*.json` | Every threshold, wording, window, alias and reference value |
| `apps-script/SMILE_ReadAPI.gs` | Optional read-only Apps Script reader (Appendix B) |
| `vendor/` | Pinned libraries and fonts (works offline after load) |
| `TECHNICAL_MANUAL.md` | Full technical manual |

No build step, no npm, no Node, no installs. Plain HTML, CSS and JavaScript modules.

## Run it locally (no installs)

ES modules do not load from `file://`, so open the app through a local web server. Windows PowerShell already has one built in:

```powershell
powershell -ExecutionPolicy Bypass -File tools/serve.ps1 -Port 8090
```

Then open `http://localhost:8090/`. Close the PowerShell window to stop the server.

Useful URLs:
- `http://localhost:8090/?source=fixtures` — demo with the synthetic fixture data
- `http://localhost:8090/?source=csvUpload` — drop the five CSV exports (offline mode)
- `http://localhost:8090/tests.html` — unit tests; the page title shows `RESULT pass=N fail=0`
- `http://localhost:8090/tools/dictionary.html` — column dictionary and case list

Optional command-line test run (uses the Edge that ships with Windows): `powershell -ExecutionPolicy Bypass -File tools/run-tests.ps1`

## Deploy to GitHub Pages (manual upload, no git)

1. On github.com create a public repository named **`SMILE-CombinedReport`**.
2. **Add file → Upload files**. Drag in everything in this folder **except** `_scratch/` (if present) and `.kiro/` (optional). Keep the folder structure. Include the hidden file `.nojekyll`. If your file browser hides it, create it on GitHub with **Add file → Create new file**, name `.nojekyll`, leave it empty.
   - GitHub's web uploader accepts folders when you drag them in from File Explorer. Upload in a few batches if needed (for example `js/` on its own).
3. **Commit changes**.
4. **Settings → Pages → Build and deployment → Source: Deploy from a branch → Branch: `main` / `(root)` → Save**.
5. Wait 1–2 minutes, then open `https://aaron-chen-angus.github.io/SMILE-CombinedReport/`.
6. After later edits, upload the changed files again. If an iPad shows an old version, add `?v=2` (any new number) to the URL.

## Data sources

Set `dataSource.mode` in `config/app.config.json`, or override it per visit with `?source=`:

| Mode | When to use |
|---|---|
| `gviz` (default) | Reads the four public Google Sheets directly |
| `appsScript` | If gviz blanks cells (see Integrity → partly blank columns). Deploy `apps-script/SMILE_ReadAPI.gs` and paste its `/exec` URL into `dataSource.appsScriptUrl` |
| `csvUpload` | Offline: drop the 5 CSV exports (File → Download → CSV from each sheet tab) |
| `rdsApi` | Stub for the future AWS RDS API |

## Time-series and emotion graphs

The emotion, pupil-trace and arm-over-time graphs need the source apps to write their detail to new tabs (`Emotions`, `Traces`, `TimeSeries`). Follow `phase0-patches/README.md` (FA, then PLR, then Pronator Drift). The `phase0-patches/` folder is for you to copy from; it does not need to be uploaded with this app.

## Merging name variants

The app never merges names automatically. The Integrity view → Partial cases lists suggestions, for example `MDM RABIAH → RABIAH`. Click **Add alias** to copy a JSON line, paste it into `config/aliases.json` under `"aliases"`, and upload the file.

## Version

`0.1.0` — see `CHANGELOG.md`.
