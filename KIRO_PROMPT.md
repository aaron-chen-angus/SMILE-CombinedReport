# Kiro prompts — SMILE-CombinedReport

Order of work:
1. **Prompt 0A–0D** (optional but needed for the full graphs): run once in each of the 4 source-app repos.
2. **Prompt 1** (main build): run in a new repo `SMILE-CombinedReport`, with this pack's `docs/` and `.kiro/` folders copied into the repo root.
3. **Prompt 2** (verification and manual): run after Prompt 1's tasks are done.

The dashboard works without Phase 0. Older records show labelled fallback charts. Phase 0 is what enables the emotion-per-phase, pupil-trace and arm-over-time graphs.

---

## PROMPT 1 — Main build (paste into Kiro, Spec mode)

```
Create a new spec named "smile-combined-report" for this repository.

AUTHORITATIVE SOURCE: docs/SMILE-CombinedReport_SPEC.md. Read it in full before writing anything.
Steering files are in .kiro/steering/ (product.md, tech.md, structure.md) — follow them.
Where the spec and your defaults disagree, the spec wins. If something in the spec is
ambiguous or contradictory, STOP and ask me; do not guess on matching rules, clinical
wording, thresholds or data contracts.

WHAT TO BUILD
A static, no-build GitHub Pages web app "SMILE-CombinedReport" that:
1. Reads the 4 SMILE apps' Google Sheets (FA Results; Speech sessions + parameters;
   PLR first tab; Pronator Drift Results) via a pluggable DataSource
   (gviz [default, public sheets] | appsScript [optional] | csvUpload | rdsApi stub) — spec §12.1.
2. Normalises names (UPPERCASE, NFKC, collapse spaces; match key = letters+digits only;
   display name = most frequent spaced variant) and timestamps (Asia/Singapore day) —
   spec §5, exactly as written, including the §5.6 worked examples as unit tests.
3. Keeps ONLY complete cases: same match key + same SGT day + all 4 tests present;
   per test take the LATEST attempt that day; combined ID "DISPLAY NAME - DDMMYYYY".
4. Shows a TRON-themed dashboard (spec §7.1 tokens exactly) with a searchable person
   combobox, identity card, 4-tile status strip + synthesis sentence, and four panels:
   FA (one combined chart: L/R "% of stronger side" bars per procedure with threshold
   lines + stacked expression profile per procedure), Speech (radar + six slur-marker
   distribution plots + out-of-range indicator table + both transcripts with word-match),
   PLR (L/R diameter traces with stimulus band + per-eye indicator table), Pronator Drift
   (L/R drift / palm rotation / elbow flexion over time + key markers). Fallback visuals
   when time-series columns are absent — never fabricate curves.
5. Generates a detailed, professional A4 medical-style PDF per case (spec §9, all 12
   sections, light print theme, jsPDF + autotable, embedded Noto fonts for non-Latin names).
6. Exports the combined wide CSV (spec §10: key block, selection block, FA__/SP__/PLR__/PD__
   prefixed source columns, pivoted speech parameters, DER__ derived block), plus long CSV
   and integrity CSV; UTF-8 BOM; formula-injection guard.
7. Provides the Integrity view (spec §7.8, §4 R7) and suggested-merge workflow with
   config/aliases.json (never auto-merge).
8. Includes apps-script/SMILE_ReadAPI.gs (Appendix B) and a TECHNICAL_MANUAL.md (spec §16).

HARD CONSTRAINTS
- Plain HTML + CSS + vanilla JavaScript ES modules. NO npm, NO Node, NO bundler, NO
  framework, NO TypeScript compile step. My institution does not allow installs.
- Libraries: Chart.js 4.5.x, chartjs-plugin-annotation 3.x, PapaParse 5.4.x, jsPDF +
  jspdf-autotable (matching majors). Pin exact versions, load from /vendor with jsDelivr
  fallback + SRI. Tell me which files to download into /vendor if you cannot fetch them.
- Bind source columns BY HEADER NAME (spec §2), never by position. Unknown extra columns
  pass through to raw/CSV.
- All thresholds, wording, windows, placeholders, aliases, status rules, talking points
  and references live in /config JSON. No magic numbers in logic.
- Matching, normalisation, status, synthesis and export logic must be pure functions with
  no DOM access (they will be reused server-side for AWS RDS later — spec §13).
- The Google Sheets are public test sheets (volunteers, non-real names). Read them directly
  via gviz (default); no login, passcode or privacy layer is needed.
- Patient LEFT = cyan, patient RIGHT = orange, everywhere (screen and PDF). Every status
  colour also has a text label. Disclaimer + "call 995" on every screen and PDF page.
- Landscape ≥1024×768; iPad Safari 16+ and desktop Chrome/Edge.
- Use the source apps' OWN flags/indicators/classifications; do not recompute them.
  The only new rule is the PLR anisocoria borderline rule, labelled "dashboard rule".
- Clinical wording is non-diagnostic ("screening indicator", "resembles", "outside
  context range") — never "abnormal", "stroke detected" or a probability.

SPEC OUTPUTS I EXPECT FROM YOU
- requirements.md: EARS requirements derived from spec §4 and §14 (keep the R/N IDs).
- design.md: architecture, module layout (spec §11.2), data flow, canonical model (§6),
  chart specifications (§7), PDF anatomy (§9), CSV layout (§10), security (§12),
  AWS seam (§13). Include a Mermaid component diagram.
- tasks.md: incremental, testable tasks in this order —
  T1 skeleton + config + theme tokens + vendor libs
  T2 util/time.js + util/num/bool + tests (spec §5.2, §15.1)
  T3 normalise/names.js + tests (§5.1, §5.3, §5.6)
  T4 data sources (appsScript, gviz, csvUpload, rdsApi stub) + loader UI
  T5 adapters fa/speech/plr/pd + fixtures (Appendix C) + tests
  T6 matching.js + suggestions.js + integrity.js + tests
  T7 picker combobox + identity card + status strip + synthesis
  T8 FA panel + chart   T9 Speech panel   T10 PLR panel   T11 PD panel
  T12 Integrity view    T13 CSV exports + tests
  T14 PDF report (sections one by one; print theme charts; fonts)
  T15 print.html fallback   T16 accessibility + performance pass (N1–N3)
  T17 README.md + TECHNICAL_MANUAL.md   T18 acceptance checklist run (§15.3)
  Each task: list files touched, tests added, and how I verify it in the browser.

Before implementing, show me requirements.md, design.md and tasks.md for approval.
Then implement task by task; after each task, run tests.html and report pass/fail.
```

---

## PROMPT 2 — Verification, hardening and manual (after Prompt 1)

```
Using docs/SMILE-CombinedReport_SPEC.md §15 and §16:
1. Run tests.html and fix all failures. Add any missing tests from §15.1.
2. Load the fixtures via csvUpload mode and walk through every acceptance criterion in
   §15.3. Report each as PASS/FAIL with evidence.
3. Generate the PDF for the fixture cases "FA red right + PD right drift" and "PLR
   asymmetric". Check: every section is present, no table row is split across pages,
   all figures are captioned and numbered, a non-Latin name renders, and the disclaimer
   footer appears on every page.
4. Generate the wide CSV and confirm the column count = key + selection + all source
   columns + pivoted speech parameters + derived. Open it as text and confirm the BOM and
   the injection guard.
5. Write TECHNICAL_MANUAL.md with all 17 sections of §16, including the full wide-CSV
   column dictionary (add tools/dictionary.html, which lists the columns from loaded data)
   and the adapter mapping tables (source column → canonical field) for all 4 tests.
6. List every file changed.
```

---

## PROMPT 0A — SMILE-FA patch FA-1 (run in the smile-fa repo)

```
Make a strictly ADDITIVE change to the Google Sheets export. Do not change any
computation, UI, consent gating or existing columns.
In js/data/sheets.js buildRow(), append these keys at the END of the row object, after
the N02 metric columns:
  X12_phase_json        JSON {"P1":[neutral,happy,sad,angry,fearful,disgusted,surprised],...}
                        per-phase mean probabilities from result.emotion.summary.X12, 3 dp
  X13_phase_json        JSON per-phase dominant-label percentages from result.emotion.summary.X13
  phase_compliance_json JSON {"P1":true,...,"P7":"not_performed"} from result.quality.phases
  C07_sunnybrook        composites.C07 (or '')
  fa_app_version        app version string
Use '' when unavailable. Keep each cell under 8 kB.
Update README §4.11 (header row) and the Apps Script receiver so the header gets these 5
columns appended at the END (existing sheets: append to row 1, don't rewrite it).
Bump the app version. Run tests.html and confirm existing tests pass. Tell me the exact
Apps Script steps, including "Deploy → Manage deployments → New version".
```

## PROMPT 0B — Speech Signal patch SP-1 (run in the speechsignal repo)

```
Make a strictly ADDITIVE change. Do not change DSP, scoring, UI or existing columns.
1. src/app/sheet.js sheetPayload(): add
   extras: { wpm, cppsOffset, slur: slurRows(...) mapped to [{id,value,lr,badge,gated}],
             affect: {textValence,textArousal,acousticArousal} if computed, tool_build }
   using the SAME accessors the Results page already uses (wpmValue, slurRows).
2. reference/google-apps-script.gs: append to the END of SESSIONS_HEADERS:
   'wpm','cppsOffset','slur_json','affect_json','tool_build', and write them in the
   sessions appendRow (JSON.stringify for the json fields; '' if missing).
3. Update README §12.4 header listings. Bump the version. Run tests/browser.html.
Explain how to append the 5 header cells to the existing 'sessions' tab and redeploy
the Apps Script as a NEW VERSION.
```

## PROMPT 0C — PLR Screener patch PLR-1 (run in the pupil-plr-screener repo)

```
Make a strictly ADDITIVE change to buildSheetRow in BOTH src/sheets.ts and app/sheets.js
(keep them identical). Do not alter metrics, protocol or UI.
Append to the END of the row and to the HEADERS list in the README Apps Script:
  right_trace, left_trace  JSON [[tMs, diameterMm|null], ...] from eyes.{side}.samples,
                           resampled to 20 Hz (50 ms bins, median of non-dropped samples,
                           null if none), tMs integer, mm 1 dp; '' if the eye is missing
  baselineMs, stimulusMs, redilationMs   from config
  eyeOrder                 config.order joined with ','
Keep each trace cell under 4 kB. Update DOCUMENTATION.md §7.8 (columns 26–31). Do NOT
change tools/seed-synthetic-data.ps1 behaviour except to emit '' for the new columns.
Bump appVersion. Tell me how to append the header cells and redeploy as a NEW VERSION.
```

## PROMPT 0D — Pronator Drift patch PD-1 (run in the pronator-drift-app repo)

```
Make a strictly ADDITIVE change to src/integrations/sheetsExport.ts and README §14.2.
Do not change any analysis, classification or UI.
Add a payload field seriesJson (header "Series JSON", appended at the END of HEADERS_()
and buildRow_) containing:
  {"hz":5,"t":[seconds...],
   "L":{"drift":[...],"palm":[...],"elbow":[...]},
   "R":{"drift":[...],"palm":[...],"elbow":[...]},
   "onset":{"L":driftOnsetSeconds|null,"R":...}}
resampled to 5 Hz from the existing TimeSeriesIndicator arrays (Wrist_Drift,
Palm_Rotation_Change, Elbow_Flexion_Change) for each arm; drift 4 dp, angles 1 dp,
null for invalid frames. Keep it under 8 kB. Run the vitest suite (or tell me which
tests to run if Node is unavailable), rebuild the single-file build per README §14.5,
and tell me the Apps Script redeploy steps (NEW VERSION).
```
