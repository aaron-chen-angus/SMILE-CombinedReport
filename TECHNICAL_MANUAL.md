# SMILE Combined Report — Technical Manual

Version 0.1.0 · 3 Dec 2026 · Authoritative specification: `docs/SMILE-CombinedReport_SPEC.md`

---

## 1. Overview and intended use

SMILE Combined Report joins the results of the four SMILE screening apps (Facial Asymmetry **FA**, Speech Signal **SP**, Pupillary Light Reflex **PLR**, Pronator Drift **PD**). It keeps only people who completed all four tests on the same Asia/Singapore calendar day, uses the latest attempt of each test, and presents one person at a time in a clinician dashboard. It also generates an A4 PDF report and combined CSV exports.

**Disclaimers.** Research prototype. Screening aid, not diagnostic. It never outputs a probability, a combined "stroke score" or the word "abnormal". Every screen and every PDF page shows: *"Research prototype — screening indicators only, not a diagnosis. If symptoms are sudden, call 995."* Statuses come from each source app's own flags. The only new rule is the PLR anisocoria borderline rule, labelled "dashboard rule".

## 2. System context

```mermaid
flowchart LR
  FA[SMILE-FA app] -->|Apps Script append| S1[(FA sheet: Results)]
  SP[Speech Signal Lab] --> S2[(Speech sheet: sessions + parameters)]
  PLR[PLR Screener] --> S3[(PLR sheet: first tab)]
  PD[Pronator Drift app] --> S4[(PD sheet: Results)]
  S1 & S2 & S3 & S4 -->|gviz CSV, default| DS[DataSource]
  S1 & S2 & S3 & S4 -->|optional| RA[SMILE Read API Apps Script] --> DS
  CSV[CSV exports] -->|csvUpload| DS
  DS --> AD[Adapters] --> MT[Matching + Integrity] --> UI[Dashboard / PDF / CSV]
  RDS[(Future: AWS RDS API)] -.->|rdsApi| DS
```

The browser does everything. No data is written back and nothing is stored between visits.

## 3. Source data contracts

Columns are bound **by header name, never by position**. Unknown extra columns pass through to `raw` and appear in the wide CSV automatically. Header lists below are exact (verified against the live sheets on 3 Dec 2026).

### 3.1 FA — sheet `1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M`, tab `Results` (118 columns)
Meta: `submitted_at, M03_timestamp, participant_name, gender, year_of_birth, mode, language, M10_symptom_onset, M11_confounders, thresholds_version`. Composites: `C01_UFAI … C12_flags, Q17_quality` (C07 not yet stored). Then `{ID}_value, {ID}_L, {ID}_R, {ID}_flag` for R02, R03, R04, R07, R09, R12, B01, B02, B03, E01, E02, E03, E05, S01, S02, S03, S07, S08, S13, S14, P01, P02, N01, N02. Flags are `none | border | sig`. `C06_affected_side` is the patient's anatomical side.
Phase 0 patch FA-1 (appended at the end): `X12_phase_json` (`{"P1":[neutral,happy,sad,angry,fearful,disgusted,surprised],…}`, 0–1, 3 dp), `X13_phase_json`, `phase_compliance_json`, `C07_sunnybrook`, `fa_app_version`.

### 3.2 Speech — sheet `1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw`
`sessions` (22): `receivedAt, participant, age, sex, language, languageName, timepoint, recordedAt, analysisRate, inputRate, script, tool, version, deviationIndex, domain_pronunciation, domain_intonation, domain_fluency, domain_voice, domain_clarity, transcript_read, transcript_free, sessionId`. Patch SP-1 appends `wpm, cppsOffset, slur_json, affect_json, tool_build`.
`parameters` (14, long format): `receivedAt, sessionId, participant, timepoint, language, recordedAt, parameter, label, value, unit, task, z, flag, provisional`. `flag ∈ ok|watch|out`, `task ∈ read|free|vowel`. Parameter keys are the `REF` keys vendored in `config/reference/sp-reference.json`.

### 3.3 PLR — sheet `10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo`, first tab (gid 0, 25 columns)
`name, age, gender, testTakenAt, createdAt, appVersion, stimulusDelivered, indicator, asymmetryScore, asymmetryThreshold, unreliable, right_baselineMm, right_minMm, right_percentConstriction, right_latencyMs, right_meanVelocity, right_maxVelocity, right_reliable,` and the same seven `left_…` columns. Rows with `appVersion` containing `synthetic` are excluded. Patch PLR-1 appends `right_trace, left_trace` (`[[tMs, mm|null],…]`, 20 Hz), `baselineMs, stimulusMs, redilationMs, eyeOrder`.

### 3.4 PD — sheet `1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ`, tab `Results` (71 columns)
Intake, session, quality and analysis columns, then 20 fields per arm prefixed `Left ` / `Right ` (including `Supination→Pronation Trend` with the arrow character), then `Norm: Wrist Drift, Norm: Palm Rotation, Norm: Wrist Tremor Freq, Any Indicator Outside Range`. Patch PD-1 appends `Series JSON` (`{"hz":5,"t":[…],"L":{"drift":[],"palm":[],"elbow":[]},"R":{…},"onset":{"L":s|null,"R":s|null}}`; drift is a fraction of arm length).

### 3.4a Detail tabs (Phase 0, chosen implementation)
The time series and emotion data go to **separate tabs**, so the main tabs never change (`phase0-patches/README.md` has the step-by-step guide and ready-to-paste files). All three are optional: until a tab exists, the dashboard shows the labelled fallback charts.

| Tab (sheet) | Columns | Linked to main row by (fallback) | Dashboard field |
|---|---|---|---|
| `Emotions` (FA) | `submitted_at, M03_timestamp, participant_name, phase, phase_label, n_samples, neutral_pct … surprised_pct, dominant, dominant_pct` | `submitted_at` (M03 + name) | `data.phaseEmotion`, `phaseDominant`, `phaseSamples` |
| `Traces` (PLR) | `createdAt, testTakenAt, name, eye, t_ms, diameter_mm, baselineMs, stimulusMs, redilationMs, eyeOrder` (20 Hz, blank = dropped) | `createdAt` (testTakenAt + name) | `eyes.{side}.trace`, `protocol` |
| `TimeSeries` (PD) | `Assessment ID, Participant Name, Test Date/Time, Arm, Time (s), Wrist Drift (norm), Palm Rotation (deg), Elbow Flexion (deg), Arm-to-Torso (deg), Finger Curl, Finger Spread, Wrist Tremor Amp, Elbow Drift (norm), Stability` (5 Hz) | `Assessment ID` (Test Date/Time + name) | `data.series` |

Linking code: `js/data/detail.js`. Inline JSON columns from older patch designs, if present, take precedence. Integrity → Summary → *Detail tabs* shows rows, tests and links per tab. Config: `sources.json` keys `FAE`, `PLRT`, `PDT` (`optional: true`); the PD timeline panels are listed in `reference/pd-norms.json → seriesPanels`.

### 3.5 Identity and time fields
| Test | Name | Timestamp priority | Demographics |
|---|---|---|---|
| FA | `participant_name` | `M03_timestamp` → `submitted_at` | `gender`, `year_of_birth` (age = test year − yob) |
| SP | `participant` | `recordedAt` → `receivedAt` | `age`, `sex` |
| PLR | `name` | `testTakenAt` → `createdAt` | `age`, `gender` |
| PD | `Participant Name` | `Test Date/Time` → `Started At` → `Exported At` | `Age`, `Gender` |

## 4. Normalisation and matching

Code: `js/data/normalise/names.js`, `js/data/normalise/time.js`, `js/data/matching.js`, `js/data/suggestions.js`. All pure functions.

**Names.** `raw → NFKC → strip zero-width → trim → collapse spaces → UPPERCASE` = clean name. Then exact-match aliasing from `config/aliases.json`. Then the **match key** removes every character that is not a letter, digit or combining mark. Combining marks are kept because Tamil, Thai and Devanagari vowel signs are marks; dropping them would corrupt the name (`முருகன்`). Placeholders (`config.placeholderNames`) and empty keys → `NAME_BLANK`. `excludeNames` regexes → `NAME_EXCLUDED`. Honorifics are never stripped automatically.

**Display name.** Per match key across all sources and dates: most frequent variant, then the spaced variant, then the most recently seen.

**Time.** Accepts ISO with `Z` or offset, ISO without offset (read as SGT), gviz `Date(y,m,d,h,mi,s)` (0-based month), `dd/mm/yyyy` / `m/d/yyyy` (order from `sheetLocaleDateOrder`, auto-resolved when a part > 12) and Date objects. The test day is the Asia/Singapore calendar date, so `2026-11-27T16:00:00Z` belongs to 28 Nov. Unparseable → `TIME_INVALID`; before `minValidDate` or more than `maxFutureDays` ahead → `TIME_OUT_OF_RANGE`.

**Grouping.** Records are grouped by `matchKey|testDay` (or by `visit_id` when `groupBy:"visit"`). A group with all four tests is a complete case; per test the latest timestamp is selected and the rest are kept as superseded attempts. Combined ID `DISPLAY NAME - DDMMYYYY`. Test span over `spanWarnMinutes` adds `SPAN_LONG`. Same name, same test, attempts more than `collisionGapMinutes` apart with age differing by more than 2 years or a different gender add `POSSIBLE_DIFFERENT_PEOPLE`. Quality does not drive selection (`preferLatestValid` defaults to false).

**Worked examples** (all are unit tests in `tests/matching.test.js`): four spellings of Yu Xi → one case; `YuXi`×1 vs `Yu Xi`×3 → `YU XI`; `Mdm Rabiah` → partial plus suggestion; PLR 16:30Z → next day; four PLR attempts → latest selected, 3 superseded; synthetic → `SYNTHETIC`; blank → `NAME_BLANK`.

**Suggestions** (never applied automatically). For each partial group missing test T, the same day's T records are scored: Levenshtein ≤ 2 on the key (min length 4), equal after removing a leading honorific, token subset, and within ±60 min. The top 3 are shown with an **Add alias** button.

**How to add an alias.** Integrity → Partial cases → Add alias copies a line such as `"MDM RABIAH": "RABIAH"`. Paste it inside `"aliases": { … }` in `config/aliases.json` (comma-separated) and upload the file. Reload; the case becomes complete.

## 5. Canonical model and adapter mapping

Every adapter returns `CanonicalRecord { test, sourceRowIndex (sheet row, header = 1), rawName, cleanName, aliasedName, matchKey, tsISO, tsMs, tsSGT, testDay, tsField, appVersion, thresholdsVersion, demographics, status, statusReason, quality, data, raw }`. `toNum('')` is `null`, never 0; `toBool` accepts TRUE/FALSE/true/1/0.

**FA (`js/data/adapters/fa.js`)**
| Source | Canonical |
|---|---|
| `C01_UFAI, C02_LFAI, C03_SMILE_FAI, C04_lower_upper_ratio, C08_nihss4_cv, C10_baseline_z` | `data.composites.UFAI, LFAI, FAI, lowerUpperRatio, nihss4, baselineZ` |
| `C05_pattern, C06_affected_side, C09_cpss_face_cv, C11_indicator, C12_flags` | `composites.pattern, affectedSide, cpss, indicator, flags[]` |
| `Q17_quality` | `data.q17`, `quality.score` |
| `{ID}_value/_L/_R/_flag` | `data.metrics[ID].value/L/R/flag` (any `X99_value` column is picked up) |
| `X12_phase_json` | `data.phaseEmotion[Pn][emotion]` |
| `X13_phase_json, phase_compliance_json, C07_sunnybrook` | `phaseDominant, phaseCompliance, sunnybrook` |
| `M11_confounders, M10_symptom_onset, mode, language` | `confounders[], symptomOnset, mode, language` |
| `thresholds_version, fa_app_version` | `thresholdsVersion, appVersion` |

**SP (`speech.js`)**
| Source | Canonical |
|---|---|
| `sessionId` (else `participant__recordedAt`) | `data.sessionId`; joins `parameters` rows |
| `language, languageName, script, deviationIndex` | same names |
| `domain_*` | `data.domains.{pronunciation,intonation,fluency,voice,clarity}` |
| `transcript_read, transcript_free` | `data.transcripts.read/free` |
| parameters `parameter,label,value,unit,task,z,flag,provisional` | `data.params[]` |
| `wpm, cppsOffset, slur_json, affect_json` | `wpm, cppsOffset, slur, affect` |
| none found | `data.paramsMissing = true` |
| `version` | `appVersion` |

**PLR (`plr.js`)**
| Source | Canonical |
|---|---|
| `indicator, asymmetryScore, asymmetryThreshold, unreliable, stimulusDelivered` | same names |
| `{right,left}_baselineMm, _minMm, _percentConstriction, _latencyMs, _meanVelocity, _maxVelocity, _reliable` | `data.eyes.{right,left}.*` |
| `{side}_trace` | `eyes.{side}.trace` |
| `baselineMs, stimulusMs, redilationMs, eyeOrder` | `data.protocol` |
| derived | `anisocoriaMm = |baselineL − baselineR|`, `deltaCon`, `deltaACV` |

**PD (`pd.js`)** — per-arm map `PD_ARM_FIELDS`:
| Source suffix after `Left `/`Right ` | Canonical `data.arms.{left,right}.` |
|---|---|
| Max Drift (norm), Drift Onset (s), Drift Duration (ms), Sustained Drift | maxDrift, onsetS, durationMs, sustained |
| Elbow Drift (norm), Baseline Wrist Height, Pronation (deg), Possible Pronation | elbowDrift, baselineWristHeight, pronationDeg, possiblePronation |
| Supination→Pronation Trend, Elbow Flexion Change (deg), Arm-to-Torso Change (deg) | supToProTrend, elbowFlexChange, armTorsoChange |
| Wrist Tremor Amp, Fingertip Tremor Amp, Tremor Freq (Hz), Stability | wristTremorAmp, fingertipTremorAmp, tremorHz, stability |
| Finger Curl Change, Finger Spread Change, Wrist Tremor SD, Stability Mean, Confidence | fingerCurl, fingerSpread, wristTremorSd, stabilityMean, confidence |

Plus `Overall Classification → classification`, `Assessed Arm → assessedArm`, `Quality → quality`, `Valid Frame %, Avg … Confidence, Camera Stability, Primary Failure Reason → qualityMetrics`, `Effective FPS, Frame Rate Below Min, Delivered/Dropped Frames, Recording Status, Used Pose-Only Path, Tremor Freq Bandwidth Limited → analysis`, `Norm: … → norms`, `Series JSON → series`.

`CombinedCase { combinedId, displayName, matchKey, testDay, selected{FA,SP,PLR,PD}, superseded{…[]}, spanMinutes, warnings[], demographics{age,gender,conflicts[]}, startMs, endMs }`.

## 6. Interpretation rules

**Status** (`js/interpret/status.js`, `config/status-rules.json`):
| Test | Unable | Flagged | Borderline | Within |
|---|---|---|---|---|
| FA | `C11 = unable` or Q17 < 60 | `C11 = red` | `amber` | `green` |
| SP | DI null or params missing | DI ≥ 50 | 25–49 | < 25 |
| PLR | unreliable, insufficient or stimulus not delivered | asymmetric | symmetric and anisocoria > 1.0 mm (**dashboard rule**) | symmetric |
| PD | `unable_to_assess` or Quality low/unable | left/right/bilateral drift | drift without pronation, pronation without drift, or any indicator outside range | no significant drift |

Every status shows a text label and icon: ● Within, ▲ Borderline, ■ Flagged, ○ Unable to assess.

**Talking points** (`talkingPoints.js`, templates in `config/talking-points.json`, max 4 per test, ordered by severity). FA smile/pucker/brow points use the source app's flag on the ratio metric and report "% as much as the stronger side". The forehead-sparing note appears only when C05 = central.

**Synthesis** (`synthesis.js`): counts flagged/borderline tests. Face side = C06 when pattern ≠ none. Arm side comes from left/right classifications, or for drift without pronation from the assessed arm with sustained drift. Equal sides → concordant; different → discordant. Speech and pupils are non-lateralising. Fixed suffix: "These are screening indicators. Interpret with clinical examination. If onset is sudden, call 995."

**Slur markers** (`slur.js`, `config/reference/sp-slur.json` from speechsignal `slur.js`): LR = N(x; impaired) / N(x; control). Badges: LR ≥ 3 resembles impaired, ≤ 0.33 resembles control, otherwise overlap. LRs are never combined. Rate markers are greyed for non-English. CPPS needs a Praat calibration offset.

**Word match** (`wordMatch.js`): token Levenshtein alignment, match = 1 − WER (character level for zh, yue, nan, ja, th, my). Labelled "ASR intelligibility proxy — not a clinical intelligibility score".

**PLR context** (`config/reference/plr-context.json`, from PLR DOCUMENTATION §2.2, paediatric/normative): MAX ≈ 6.6 mm, MIN ≈ 4.7 mm, %CON ≈ 30 %, LAT ≈ 230 ms, ACV ≈ 3.7 mm/s; anisocoria ≤ 0.5 mm common, ≤ 1.0 mm in most healthy people. These are context, not thresholds. No MCV cut-off is applied until the owner confirms one.

**Citations**: `config/references.json` (CPSS — Kothari 1999; NIHSS — Brott 1989; Sunnybrook — Ross 1996; House–Brackmann 1985; Emotrics — Guarin 2018; MediaPipe; FCR — Sapir 2010; de Jong & Wempe 2009; Awan 2010; Boersma 1993; TORGO; pupillometry; pronator drift). Verify each entry against the source app READMEs before clinical use.

## 7. Visualisation catalogue

Screen theme `darkTheme`, PDF theme `printTheme` (`js/charts/theme.js`). Patient LEFT = cyan (`#00e5ff` / print `#0096b4`), RIGHT = orange (`#ff6b00` / `#e05e00`). Each chart is a factory `(canvas, record, theme, config) → Chart`, shared by the screen and the PDF.

| Chart | Data | Encoding | Fallback |
|---|---|---|---|
| FA symmetry (`faChart.js`) | per procedure P1–P7 metric L/R; ratio metric flag | L/R bars as % of stronger side; dashed per-procedure border (yellow) and sig (red) lines; weaker bar outlined and ▲ when the app flag is border/sig | Missing L/R → hatched "not performed / below floor" stub |
| FA expression profile (`faEmotionChart.js`) | `Emotions` tab per phase P1–P9 | 100 % stacked bars of 7 expression categories per procedure; dominant label in tooltip and caption | No data → note "Expression data not captured" |
| Speech radar (`speechRadar.js`) | 5 domains | Patient polygon cyan, green typical zone ≥ 56 | — |
| Slur markers (`slurPlots.js`) | 6 markers | Control Gaussian green, impaired rose, white needle; badge + LR | Gated markers greyed with reason |
| PLR traces (`plrChart.js`) | `{side}_trace`, protocol | L/R diameter vs ms from light onset; yellow LIGHT ON band; ◆ MAX, ▼ MIN, latency line; gaps for dropped frames | Dumbbell MIN→MAX per eye with %CON; caption says traces not captured |
| PD arm hold (`pdChart.js`) | `TimeSeries` tab (or legacy `Series JSON`) | Stacked panels from `seriesPanels` (drift %, palm °, elbow °, arm-to-torso °, finger curl, finger spread; empty measures hidden), reference bands, onset lines when inside the time axis | Horizontal grouped bars of max values with reference boxes |

Charts never draw modelled or fabricated curves.

## 8. PDF report anatomy

`js/export/pdf/report.js` orchestrates; `doc.js` handles layout (cursor, keep-with-next headings, numbered tables and figures, `rowPageBreak:'avoid'`, running header and footer); `charts.js` renders charts off-screen in the print theme at 2× and composes the slur grid; sections are in `js/export/pdf/sections/`.

Order: title block (wordmark, RP · SSH, report ID `SMILE-{matchKey}-{YYYYMMDD}-{hash6}`, generated time, disclaimer box) → 1 Patient identification → 2 Summary of findings → 3 Facial Asymmetry → 4 Speech Signal → 5 Pupillary Light Reflex → 6 Pronator Drift → 7 Integrated interpretation → 8 Data quality & provenance → 9 Limitations & disclaimers → 10 References → 11 Sign-off. A4 portrait, 18 mm margins, Helvetica 9.5 pt body. Every page carries the header "SMILE — Combined Neurological Screening Report · combined ID" and the footer "Research prototype — not a diagnostic device · Page n of N · generated time (SGT) · If symptoms are sudden, call 995." Filename `SMILE_Report_{NAME}_{DDMMYYYY}.pdf`. Fixture reports run 10–11 pages.

**Non-Latin text.** jsPDF's built-in fonts only cover WinAnsi, and jsPDF has no OpenType shaping. Embedding a Tamil TTF would therefore still render Tamil incorrectly, and a full Noto Sans SC TTF is about 10 MB. Instead, any text outside WinAnsi (names, Mandarin scripts and transcripts, raw names in tables) is drawn by the browser's text engine onto a 4× canvas and placed as an image (`fonts.js → textImage`). Every script renders correctly with no font download. The trade-off: that text is not selectable or searchable in the PDF.

**Adding a section.** Write `async function mySection(doc, ctx)` in `sections/`, using `doc.h1/h2/para/bullets/table/figure/box`, and add it to the `steps` array in `report.js`.

**Fallback.** If jsPDF fails, the dashboard opens `print.html#/case/…`, an HTML report with `@media print` CSS (use the browser's Print → Save as PDF).

## 9. CSV dictionaries

All CSVs: UTF-8 with BOM, CRLF, every field quoted, formula-injection guard (cells starting `= + - @ TAB CR` get a leading `'`, pure numbers excepted).

**Wide** (`SMILE_Combined_wide_{YYYYMMDD-HHmm}.csv`, one row per complete case, sorted by day desc then name):
1. Key block (10): `combined_id, display_name, match_key, test_day_sgt, test_day_ddmmyyyy, age_consensus, gender_consensus, demographic_conflicts, span_minutes, warnings`.
2. Selection block (24): for FA, SP, PLR, PD: `{T}__selected_ts_sgt, {T}__ts_field, {T}__source_row, {T}__raw_name, {T}__attempts_that_day, {T}__status`.
3. `FA__{header}` for every FA column in sheet order.
4. `SP__{sessions header}`, then pivoted parameters `SP__p__{parameter}__{value|unit|z|flag|task|provisional}` (union across the dataset, `reference.js` order; read task preferred).
5. `PLR__{header}`. 6. `PD__{header}` sanitised (`→` → `to`, other punctuation/spaces → `_`).
7. Derived (7): `DER__plr_anisocoria_mm, DER__sp_word_match_pct, DER__fa_status, DER__sp_status, DER__plr_status, DER__pd_status, DER__synthesis`.

With the live data on 3 Dec 2026 this gave **415 columns** = 10 + 24 + 118 (FA) + 22 (SP sessions) + 138 (23 parameters × 6) + 25 (PLR) + 71 (PD) + 7. Open `tools/dictionary.html` for the full current column list (with origin per column) and a **Download dictionary CSV** button. Re-generate after any upstream header change.

PD header mapping examples: `Duration (s)` → `PD__Duration_s`; `Valid Frame %` → `PD__Valid_Frame`; `Left Supination→Pronation Trend` → `PD__Left_Supination_to_Pronation_Trend`; `Norm: Wrist Drift` → `PD__Norm_Wrist_Drift`; `Series JSON` → `PD__Series_JSON`. JSON columns are exported verbatim.

**Long** (`SMILE_Combined_long_…csv`): `combined_id, test, field, value, unit, flag`. One row per non-empty source field, plus `p:{parameter}:{task}` rows for speech. FA metric rows carry unit and app flag.

**Integrity** (`SMILE_Integrity_…csv`): `kind, test, source_row, name, timestamp_or_day, detail` with kinds `SOURCE, EXCLUDED, PARTIAL, DUPLICATE, POSSIBLE_DIFFERENT_PEOPLE, DEMOGRAPHIC_CONFLICT, SUGGESTED_MERGE`. Each Integrity tab also has its own CSV button. **Filtered** wide CSV = the wide layout for the cases matching the current filters.

## 10. Configuration reference

**`app.config.json`**: `appVersion`; `dataSource.{mode, appsScriptUrl, rdsApiBase, autoRefresh (false), autoRefreshSeconds (300), minAutoRefreshSeconds (60), fetchTimeoutMs}`; `timezone` (Asia/Singapore); `assumedOffsetMinutes` (480, for zone-less timestamps); `sheetLocaleDateOrder` (DMY); `minValidDate`; `maxFutureDays`; `placeholderNames`; `excludeNames` (regex list); `syntheticMarkers`; `honorifics`; `spanWarnMinutes` (240); `collisionGapMinutes` (90); `collisionAgeYears` (2); `preferLatestValid` (false); `groupBy` (nameDay | visit); `suggestions.{levenshteinMax, minLength, timeWindowMinutes, top}`; `wordMatch.{charLevelLanguages, wordLevelLanguages}`; `pickerMaxResults`; `disclaimer`, `footerDisclaimer`, `emergencyText`; `precision`; `pdf.{marginMm, bodyPt, dpr, maxSeconds}`; `csv.{bom, eol}`.
**`sources.json`**: per table `FA | SPS | SPP | PLR | PD`: `label, sheetId, tab, gid, nameColumn, timestampColumns, signature` (header columns used to recognise uploaded CSVs); `tests`, `testLabels`, `chipLabels`.
**`aliases.json`**: `aliases` map `"VARIANT": "CANONICAL"`.
**`status-rules.json`**: `labels`, `icons`, per-test rules (§6), `synthesis` templates.
**`talking-points.json`**: `max`, `qualityNoteBelow`, templates per test, `integrated` texts.
**`references.json`**: reference list.
**`reference/fa-thresholds.json`**: verbatim copy of smile-fa `config/thresholds.json` (thr-prov-0.1). **`reference/fa-metrics.json`**: metric names, units, decimals, meanings, the procedure → metric map with threshold-line percentages, emotion classes, composite bands. **`reference/sp-reference.json`**: speechsignal `REF` and domains, `typicalDomainScore` 56. **`reference/sp-slur.json`**: speechsignal `SLUR` distributions, badge cut-offs, tonal and English codes. **`reference/plr-context.json`**: context values, captions, notes. **`reference/pd-norms.json`**: prototype ranges, classification labels and sides, norm labels.

## 11. Deployment

GitHub Pages, manual upload (no git or installs needed): see `README.md` → *Deploy to GitHub Pages*. Keep `.nojekyll`. All paths are relative, so the app works under `/SMILE-CombinedReport/`.

**Libraries** (vendored in `/vendor`, loaded by `js/vendorLoader.js`, with jsDelivr fallback and SRI): Chart.js 4.5.0, chartjs-plugin-annotation 3.1.0, PapaParse 5.4.1, jsPDF 2.5.2, jspdf-autotable 3.8.4. Fonts: Orbitron and Exo 2 in `vendor/fonts` (re-download with `tools/get-fonts.ps1`). After replacing a vendor file, update its `sri` hash in `vendorLoader.js` (PowerShell: `[Convert]::ToBase64String([Security.Cryptography.SHA384]::Create().ComputeHash([IO.File]::ReadAllBytes('vendor\chart.umd.js')))`, prefixed `sha384-`).

**Optional Read API**: deploy `apps-script/SMILE_ReadAPI.gs` (instructions in the file header), paste the `/exec` URL into `dataSource.appsScriptUrl`, and set `mode: "appsScript"`.

**Cache-busting**: GitHub Pages caches for about 10 minutes. Add `?v=N` to the URL on iPads after an update.

## 12. Data flows

```
DataSource.fetchAll() → {tables:{FA,SPS,SPP,PLR,PD}, status}
 → adapters (fa/speech/plr/pd) → CanonicalRecord[] + exclusions[]
 → status.computeStatus → names.buildDisplayMap → matching.buildCases → suggestions → integrity
 → state.dataset → UI panels / PDF sections / CSV builders
```
Examples: `C03_SMILE_FAI` → `data.composites.FAI` → FA KPI, the PDF composite table and `FA__C03_SMILE_FAI` in the CSV. `right_baselineMm − left_baselineMm` → `anisocoriaMm` → PLR KPI, the dashboard rule and `DER__plr_anisocoria_mm`.

## 13. Testing

Open `tests.html` through the local server (`tools/serve.ps1`). The title shows `RESULT pass=N fail=M`, and failures list in red. Command line: `tools/run-tests.ps1` (headless Edge). Suites: `time`, `names`, `matching` (all §5.6 worked examples, 20,000-row performance), `adapters` (fixtures), `interpret` (every §8.1 status row, hand-computed LR, gating, word match, synthesis, talking points), `csv` (BOM, quoting, injection guard, header sanitising, column count, search, router).

Fixtures `tests/fixtures/*.csv` use the exact live headers plus Phase 0 columns. They contain: 6 complete cases (all normal: Alice; FA red right + PD right drift with patched columns: Ben; SP high deviation in Mandarin: 陈美玲; PLR asymmetric with 4 attempts: Dev; unable mix: Eve; Tamil name: முருகன்), partials (Rabiah honorific, Farid SGT-midnight edge, Gina, Hari), duplicates, a synthetic PLR row and blank names.

**Adding a test**: create `tests/foo.test.js` using `suite/test/eq/ok/near` from `harness.js`, and import it in `tests/all.js`. `tools/pdfcheck.html` builds fixture PDFs and checks sections, page count and footer text.

## 14. Troubleshooting

| Symptom | Cause / fix |
|---|---|
| Blank page when opened by double-click | ES modules need http(s). Use `tools/serve.ps1` or GitHub Pages |
| A source shows "Sheet is not public or the tab was not found" | Sheet sharing must be *Anyone with the link – Viewer*; check the tab name in `sources.json` |
| CORS errors | gviz CSV supports CORS for public sheets. Apps Script must be deployed with access *Anyone* |
| Cells blank that are filled in the sheet | gviz type coercion. Integrity → Summary → *Partly blank columns*; switch to `appsScript` mode |
| Apps Script changes have no effect | Redeploy: Deploy → Manage deployments → Edit → Version **New version** |
| Test appears on the wrong day | Day boundaries are SGT midnight; a UTC timestamp after 16:00Z is the next SGT day |
| Name shows boxes in PDF | Should not happen: non-WinAnsi text is drawn as an image. If a symbol is missing, add it to `SYMBOLS` in `js/export/pdf/fonts.js` |
| iPad: PDF opens in a new tab instead of downloading | Expected Safari behaviour; use Share → Save to Files |
| PDF fails on an old browser | The app opens `print.html` automatically; use Print → Save as PDF |
| Person missing from picker | Not all four tests on the same SGT day, or a name variant. Check Integrity → Partial cases and add an alias |
| `tools/serve.ps1` "could not start" | Port in use; run with `-Port 8091` |

## 15. AWS migration guide

The target is the SMILE Wrapper App with `subject_id` / `visit_id` and Amazon RDS (PostgreSQL schema in spec §13.2).
1. Implement `js/data/sources/rdsApiSource.js`. **Interface contract:** `fetchAll(onProgress) → Promise<{ tables: {FA, SPS, SPP, PLR, PD}, status: {KEY: {ok, rows, error?}}, fetchedAt }>`, where each table is `{ header: string[], rows: Record<string,string>[] }` with the same column names as the sheets (map `summary`/`raw` jsonb back to columns). Call `GET {rdsApiBase}/v1/screening/{test}` with a Cognito JWT in `Authorization: Bearer …`. Call `onProgress(key, {status:'loading'|'ok'|'error', rows, error})`.
2. Set `dataSource.mode: "rdsApi"` and `rdsApiBase`.
3. Put `visit_id` on records (adapter: `r.visitId = row.visit_id`) and set `groupBy: "visit"`. Legacy rows without `visit_id` keep name + SGT-day matching.
4. The pure core (`normalise/*`, `adapters/*`, `matching`, `suggestions`, `integrity`, `interpret/*`, `export/csv.js`) has no DOM access and can be ported to Node/Lambda for the migration ETL. Note that `time.js` uses `Intl`.

## 16. Change log

See `CHANGELOG.md`. 0.1.0 (3 Dec 2026): first prototype.

## 17. Glossary

| Term | Meaning |
|---|---|
| FAST / BE-FAST | Face, Arm, Speech, Time (Balance, Eyes = vision loss) stroke recognition mnemonic |
| CPSS | Cincinnati Prehospital Stroke Scale (facial droop, arm drift, speech) |
| NIHSS-4 | NIH Stroke Scale item 4, facial palsy (0–3); SMILE reports a CV-estimated analogue |
| Sunnybrook | Facial grading system (resting symmetry, voluntary movement, synkinesis) |
| House–Brackmann | Six-grade facial nerve function scale |
| SMILE-FAI | SMILE facial asymmetry index (0–100, higher = more asymmetric) |
| Forehead sparing | Lower-face weakness with preserved forehead movement; suggests a central pattern |
| DI | Speech deviation index (0–100 from typical) |
| FCR | Formant centralisation ratio; rises with articulatory undershoot |
| F2i/F2u | Ratio of second formants of /i/ and /u/; falls with undershoot |
| CPPS | Smoothed cepstral peak prominence (voice quality) |
| HNR | Harmonics-to-noise ratio |
| LR | Likelihood ratio impaired:control for one marker (never combined) |
| WER / CER | Word / character error rate |
| %CON | Percentage pupil constriction |
| LAT | Constriction latency (ms) |
| ACV / MCV | Average / maximum constriction velocity (mm/s) |
| Anisocoria | Difference in resting pupil size between the eyes |
| RAPD | Relative afferent pupillary defect (swinging-flashlight test; not performed here) |
| Pronator drift | Downward drift and inward rotation of an outstretched arm |
| SGT | Singapore time (UTC+8) |
| Complete case | Same match key, same SGT day, all four tests present |
