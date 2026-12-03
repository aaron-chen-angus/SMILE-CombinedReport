# SMILE-CombinedReport — Technical Requirements & Specification

**Project:** SMILE (Smart Monitoring for Individualized Living and Engagement), RPO_26GAP103
**Owner:** Aaron Chen Angus, School of Sports & Health, Republic Polytechnic
**Document version:** 1.0 (3 Dec 2026)
**Target:** Static web app on GitHub Pages (`https://aaron-chen-angus.github.io/SMILE-CombinedReport/`) as a prototype. It later moves to an AWS RDS-backed API inside the SMILE Wrapper App.
**Build tool:** Kiro, spec-driven. This document is the main reference for all requirements, design and tasks.

---

## 0. Reading guide

| § | Content | Used by Kiro for |
|---|---|---|
| 1 | Purpose, scope, users | requirements.md intro |
| 2 | Source app inventory: the exact Google Sheet schemas, verified against each repo | adapters |
| 3 | Gap analysis: data the dashboard needs that the sheets don't hold yet | Phase 0 upstream patches |
| 4 | Functional requirements (EARS) | requirements.md |
| 5 | Matching and normalisation algorithm (normative) | `js/data/*` |
| 6 | Canonical data model | adapters, CSV, PDF |
| 7 | Dashboard UX and visual specification per test | `js/ui`, `js/charts` |
| 8 | Status rules, talking points, cross-test synthesis | `js/interpret` |
| 9 | PDF medical-style report specification | `js/export/pdf` |
| 10 | Combined CSV specification | `js/export/csv.js` |
| 11 | Architecture, tech stack, folder layout | design.md |
| 12 | Data access (public sheets) | design.md, data sources |
| 13 | AWS RDS / Wrapper App migration path | design.md, future |
| 14 | Non-functional requirements | requirements.md |
| 15 | Testing and acceptance criteria | tasks.md |
| 16 | Technical manual requirements | `TECHNICAL_MANUAL.md` |
| 17 | Risks and open decisions | — |
| A–D | Appendices: upstream patch specs, Read API script, fixtures, reference values | Phase 0, tests |

---

## 1. Purpose, scope and users

### 1.1 Purpose
SMILE has four separate screening apps. Each one writes one or more rows per completed test to its own Google Sheet. SMILE-CombinedReport:

1. **Scans all four data sources.** It cleans and standardises participant names and timestamps.
2. **Finds complete cases.** A complete case is a person (by standardised name) who completed **all four tests on the same calendar day** (Asia/Singapore time). Where a test was repeated that day, the **latest** attempt is used.
3. **Gives each complete case a unique combined identifier:** `NAME - DDMMYYYY` (e.g. `YU XI - 04112026`).
4. **Presents a clinician/operator dashboard.** It has a searchable person picker and one concise visual panel per test, so results can be explained at the bedside quickly.
5. **Generates a detailed PDF report per person,** formatted like a medical report.
6. **Exports one combined CSV** of all complete cases, with all four tests' columns joined on the combined identifier.
7. **Ships with a detailed technical manual.**

### 1.2 In scope
- Read-only access to the four existing Google Sheets (no writes).
- Client-side matching, visualisation, PDF and CSV generation.
- A data-integrity scan view that shows what was included, what was excluded and why.
- A small, additive **Phase 0 patch** to each of the four source apps so the sheets carry the time-series and per-phase data the requested graphs need (Appendix A).
- A data-access abstraction, so moving to AWS RDS means replacing one adapter.

### 1.3 Out of scope (prototype)
- Diagnosis, risk probabilities or any combined "stroke score". The app reports screening indicators only.
- Editing or deleting source data.
- User accounts or login. The prototype reads public test sheets (§12).

### 1.4 Users
| User | Need |
|---|---|
| Clinician / nurse at nursing home or hospital | Pick a resident and explain the four results in under 2 minutes; print or save a report |
| Trained operator / FYP student | Check that all four tests were captured for a person today; catch name typos |
| Researcher (Aaron, StraitSoft) | Download one combined dataset for analysis in R |

### 1.5 Devices
Mounted iPads (landscape, Safari 16+) and desktop Chrome/Edge. Minimum viewport 1024×768, landscape. Same orientation rules as the source apps.

---

## 2. Source inventory (verified against the repos, 3 Dec 2026)

> All four apps POST to a Google Apps Script Web App (`mode:no-cors`, `text/plain`). The script appends rows. Header names below are **exact** and are the contract the adapters bind to. Bind to columns **by header name, never by position**.

### 2.1 SMILE-FA — Facial Asymmetry Screen
- Repo: `aaron-chen-angus/smile-fa` (vanilla JS). Live: `https://aaron-chen-angus.github.io/smile-fa/`
- Sheet ID: `1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M`, tab **`Results`**, one row per assessment.
- Writer: `js/data/sheets.js → buildRow()`. Header reference: README §4.11.
- `config/integrations.json`: `sendParticipantName: true`. Older rows may still have a blank name.

| Group | Columns |
|---|---|
| Meta | `submitted_at`, `M03_timestamp` (local ISO with offset, e.g. `2026-09-16T14:03:12+08:00`), `participant_name`, `gender`, `year_of_birth`, `mode`, `language`, `M10_symptom_onset`, `M11_confounders` (pipe-joined), `thresholds_version` |
| Composites | `C01_UFAI`, `C02_LFAI`, `C03_SMILE_FAI`, `C04_lower_upper_ratio`, `C05_pattern` (none/central/peripheral/bilateral_or_indeterminate), `C06_affected_side` (L/R/none/unclear, **patient's anatomical side**), `C08_nihss4_cv` (0–3), `C09_cpss_face_cv` (normal/abnormal), `C10_baseline_z`, `C11_indicator` (green/amber/red/unable), `C12_flags` (pipe-joined metric IDs), `Q17_quality` (0–100) |
| Per metric ×4 (`_value`, `_L`, `_R`, `_flag` ∈ none/border/sig) | R02, R03, R04, R07, R09, R12, B01, B02, B03, E01, E02, E03, E05, S01, S02, S03, S07, S08, S13, S14, P01, P02, N01, N02 |

Metric meanings and thresholds are in the smile-fa data dictionary (README §3) and `config/thresholds.json` (`thr-prov-0.1`). Appendix D lists the values the dashboard uses.

**Not in the sheet today:** per-phase emotion (X12/X13), compliance per phase, Sunnybrook analogue (C07), per-frame series. → Gap G1.

### 2.2 SMILE Speech Signal Lab
- Repo: `aaron-chen-angus/speechsignal` (vanilla JS). Live: `https://aaron-chen-angus.github.io/speechsignal`
- Sheet ID: `1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw`, **two tabs**, joined on `sessionId` (`participant__recordedAt`).
- Writer: `src/app/sheet.js` + `reference/google-apps-script.gs`.

**Tab `sessions`** (one row per session):
`receivedAt, participant, age, sex, language, languageName, timepoint, recordedAt, analysisRate, inputRate, script, tool, version, deviationIndex, domain_pronunciation, domain_intonation, domain_fluency, domain_voice, domain_clarity, transcript_read, transcript_free, sessionId`

**Tab `parameters`** (long format, one row per scored parameter):
`receivedAt, sessionId, participant, timepoint, language, recordedAt, parameter, label, value, unit, task, z, flag, provisional`
- `parameter` values are the `REF` keys in `src/data/reference.js`: `articulationRate, speechRate, pauseRatio, pauseMean, modPeak, hullArea, workingArea, f2Range, f1Range, f2SlopeP80*, fcr, f2Ratio, f0SdSemitones, f0RangeSemitones, intensitySd, cpps, hnrMean, jitterRap*, shimmerApq5*, voicedFraction, phonationRatio, tiltDbPerKhz*, centroid*` (*Kiro: read the exact key strings from `reference.js` and vendor them.)
- `flag` ∈ `ok` / `watch` / `out`. `task` ∈ `read` / `free` / `vowel`.
- `recordedAt` is UTC ISO, stamped when the payload is built (about the end of the session).

Scoring rules (README §6): z is scaled so ±2 = reference edge. Domain score = `clamp(100 − meanBad·22)`. Deviation index bands: `<25` within, `25–49` borderline, `≥50` multiple outside. Gating: tonal languages drop the F0 markers. Rate slur markers are English-only. CPPS stays out of the slur tally until a Praat offset is entered.

**Not in the sheet today:** speaking rate (words/min) for the slur panel, text/acoustic sentiment and emotion, CPPS calibration offset. → Gap G2.

### 2.3 PLR Screener — pupillary light reflex
- Repo: `aaron-chen-angus/pupil-plr-screener` (TS → `app/*.js`). Sheet ID: `10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo`, **first tab (gid 0)**, one row per session.
- Writer: `app/sheets.js → buildSheetRow`. Spec: DOCUMENTATION.md §7.8.

`name, age, gender, testTakenAt, createdAt, appVersion, stimulusDelivered, indicator, asymmetryScore, asymmetryThreshold, unreliable, right_baselineMm, right_minMm, right_percentConstriction, right_latencyMs, right_meanVelocity, right_maxVelocity, right_reliable, left_baselineMm, left_minMm, left_percentConstriction, left_latencyMs, left_meanVelocity, left_maxVelocity, left_reliable`

- `indicator` ∈ symmetric / asymmetric / insufficient. `asymmetryScore = Δ%CON + 10·ΔACV`, default threshold 20 (unvalidated).
- Timestamps are UTC ISO (`2026-11-27T02:30:35.195Z`).
- **Synthetic seed rows** exist (`appVersion = "1.0.0-synthetic"`, from `tools/seed-synthetic-data.ps1`). They **must be excluded**.
- The live sheet held 244 rows when checked. It contains blank names, honorific variants ("Mdm Rabiah" / "Rabiah"), case variants ("yu xi" / "Yu Xi"), test names ("A2", "James2"), and repeated attempts within minutes.

**Not in the sheet today:** per-eye diameter traces (`samples[]`), protocol timing (baselineMs/stimulusMs/redilationMs), ADV/T75. → Gap G3.

### 2.4 Pronator Drift CV Screening
- Repo: `aaron-chen-angus/pronator-drift-app` (React/Vite/TS). Sheet ID: `1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ`, tab **`Results`**.
- Writer: `src/integrations/sheetsExport.ts` + README §14.2 `HEADERS_()`.

| Group | Columns (exact) |
|---|---|
| Intake | `Participant Name`, `Gender`, `Age`, `Declaration Accepted`, `Test Date/Time` (ISO) |
| Session | `Exported At`, `Assessment ID`, `Started At`, `Completed At`, `Duration (s)`, `Device`, `Overall Classification`, `Assessed Arm` |
| Quality | `Quality` (good/acceptable/low/unable_to_assess), `Valid Frame %`, `Avg Pose Confidence`, `Avg Left Hand Confidence`, `Avg Right Hand Confidence`, `Camera Stability`, `Primary Failure Reason` |
| Analysis | `Delivered Frames`, `Dropped Frames`, `Effective FPS`, `Frame Rate Below Min`, `Recording Status`, `Tremor Freq Bandwidth Limited`, `Used Pose-Only Path` |
| Per arm (`Left …` / `Right …`) | `Max Drift (norm)`, `Drift Onset (s)`, `Drift Duration (ms)`, `Sustained Drift`, `Elbow Drift (norm)`, `Baseline Wrist Height`, `Pronation (deg)`, `Possible Pronation`, `Supination→Pronation Trend`, `Elbow Flexion Change (deg)`, `Arm-to-Torso Change (deg)`, `Wrist Tremor Amp`, `Fingertip Tremor Amp`, `Tremor Freq (Hz)`, `Stability`, `Finger Curl Change`, `Finger Spread Change`, `Wrist Tremor SD`, `Stability Mean`, `Confidence` |
| Norms | `Norm: Wrist Drift`, `Norm: Palm Rotation`, `Norm: Wrist Tremor Freq` (within/outside/no_reference/not_measured), `Any Indicator Outside Range` |

`Overall Classification` ∈ `unable_to_assess`, `possible_left_pronator_drift`, `possible_right_pronator_drift`, `possible_bilateral_drift`, `drift_without_clear_pronation`, `possible_pronation_without_drift`, `no_significant_drift`. Prototype reference ranges: wrist drift 0–0.03 (normalised to arm length), palm rotation 0–15°, tremor frequency 8–12 Hz.

**Not in the sheet today:** time series for wrist drift, palm rotation and elbow flexion per arm. → Gap G4.

### 2.5 Summary of identity and time fields

| Test | Name column | Primary timestamp | Fallback timestamp | Demographics |
|---|---|---|---|---|
| FA | `participant_name` | `M03_timestamp` (local ISO, has offset) | `submitted_at` | `gender`, `year_of_birth` |
| Speech | `sessions.participant` | `sessions.recordedAt` (UTC) | `sessions.receivedAt` | `age`, `sex` |
| PLR | `name` | `testTakenAt` (UTC) | `createdAt` | `age`, `gender` |
| Pronator | `Participant Name` | `Test Date/Time` (UTC) | `Started At` → `Exported At` | `Age`, `Gender` |

---

## 3. Gap analysis — what the requested visuals need versus what is stored

**Why the individual app reports can show these graphs but the combined app cannot (yet).** Each app draws its end-of-test report from the full session object held **in the browser's memory** at that moment: the FA emotion stream, the PLR per-frame `samples[]`, and the Pronator `TimeSeriesIndicator` arrays. When the test ends, each app sends only a **summary row** to Google Sheets (`buildRow` / `buildSheetRow` / `exportToSheets`). The time-series and per-phase arrays are discarded when the tab closes. The combined app can only read what is in the sheets. This was verified against the code and the live sheet headers on 3 Dec 2026:
- FA has 118 summary columns, with no emotion or phase data;
- PLR has 25 columns, and its DOCUMENTATION §7.8 states that raw samples are not sent;
- Pronator has 71 scalar columns, with no series.

**Fix:** each app needs to also write a compact version of those arrays to its sheet (Phase 0, Appendix A). The data already exists inside each app, so this is a few lines in each export function, not new analysis. Tests run **after** the patch get the full graphs. Tests run before it keep only their summary values.

| ID | Requested visual | Status today | Resolution |
|---|---|---|---|
| G1 | FA: emotions for each procedure, shown in the same graph as L/R | Not stored (FA README §4.12 notes the emotion stream is not transmitted) | **Phase 0 patch FA-1:** append `X12_phase_json`, `X13_phase_json`, `phase_compliance_json`, `C07_sunnybrook` to the end of the header (Appendix A.1) |
| G1b | FA: L/R across items, with thresholds | Available (`_L`, `_R`, `_flag` for 24 metrics) | No change |
| G2 | Speech: spider chart, out-of-norm indicators, both transcripts, dysarthria markers | Domains, parameters, transcripts and script are available. **Words/min is missing.** | **Phase 0 patch SP-1:** append `wpm`, `cppsOffset`, `slur_json`, `affect_json` to `sessions` (A.2). Until then, the speaking-rate slur plot shows "not captured". |
| G3 | PLR: left and right eye graph | **Traces not stored** | **Phase 0 patch PLR-1:** append `right_trace`, `left_trace` (downsampled JSON), `baselineMs`, `stimulusMs`, `redilationMs`, `eyeOrder` (A.3) |
| G4 | Pronator: graph over time, L/R pronation, elbow flexion, drift | **Series not stored** | **Phase 0 patch PD-1:** append `Series JSON` (5 Hz, per arm) (A.4) |

**Rules for all Phase 0 patches**
1. Purely additive. New columns go at the **end** of each header, so the existing R Shiny dashboards and the existing column positions keep working.
2. No change to any computation, UI or consent logic.
3. Every cell stays under 50,000 characters (the Google Sheets cell limit). Target: under 8 kB.
4. The combined dashboard **must work without these columns.** For older rows it shows the scalar-only fallback visual and a muted note: "Time-series not captured for this record (pre-v-next app version)". **It never draws fabricated or modelled curves.**

---

## 4. Functional requirements (EARS notation)

### R1 Data acquisition
- **R1.1** When the app loads, the system shall fetch all rows from the five source tables (FA `Results`, Speech `sessions`, Speech `parameters`, PLR tab 0, Pronator `Results`) through the configured data source (§12.1).
- **R1.2** The system shall support these data-source modes, selected in `config/app.config.json`: `gviz` (default, public sheets), `appsScript` (optional robust reader), `csvUpload` (offline: the operator drops CSV exports), and `rdsApi` (stub for AWS, §13).
- **R1.3** While data is loading, the system shall show per-source progress and row counts.
- **R1.4** If a source fails, the system shall show which source failed and why, and shall still run the integrity scan on the sources that succeeded. With any source missing, no complete case can form, and the UI shall say so explicitly.
- **R1.5** The system shall provide a **Refresh** button. It shall also offer optional auto-refresh (default off; interval configurable, minimum 60 s).

### R2 Normalisation and matching (normative detail in §5)
- **R2.1** The system shall normalise every name to UPPERCASE, NFKC-normalised, with whitespace trimmed and collapsed.
- **R2.2** The system shall derive a **match key** by removing every character that is not a letter or digit (all Unicode scripts kept). This makes `Yu Xi`, `yu xi`, `YUXI` and `Yu  Xi` match.
- **R2.3** The system shall set the **display name** for each match key to the most frequent spaced variant across all four sources (§5.3).
- **R2.4** The system shall convert every timestamp to **Asia/Singapore** local time and derive the **test day** (`YYYY-MM-DD`) from it. Day boundaries are SGT midnight, not UTC.
- **R2.5** The system shall group records by `(matchKey, testDay)`. A group is a **complete case** only if it holds at least one valid record from **each** of FA, Speech, PLR and Pronator.
- **R2.6** Where a test has more than one record in a complete case, the system shall select the one with the **latest** primary timestamp. It shall keep the count and timestamps of the superseded attempts for the integrity report and the PDF provenance appendix.
- **R2.7** The system shall form the combined identifier `"{DISPLAY NAME} - {DDMMYYYY}"`.
- **R2.8** The system shall exclude, and list in the integrity scan with a reason code: blank or placeholder names, unparseable timestamps, synthetic rows, and rows matched by the configured `excludeNames` patterns.
- **R2.9** The system shall apply `config/aliases.json` (manual merges, e.g. `"MDM RABIAH" → "RABIAH"`) **before** building the match key. It shall never auto-merge names that differ beyond the rules in R2.1–R2.2.
- **R2.10** The system shall compute **suggested merges** (§5.5) and show them in the integrity view with a "copy alias JSON" action. The operator then commits the alias to `config/aliases.json` in the repo.
- **R2.11** For each complete case, the system shall compute the **test span** (latest selected timestamp − earliest). If the span exceeds `spanWarnMinutes` (default 240), it shall show a warning badge, while still including the case.

### R3 Person picker
- **R3.1** The system shall provide a searchable combobox listing every complete case as `DISPLAY NAME - DDMMYYYY`, newest first.
- **R3.2** Typing shall filter by case-insensitive, whitespace-insensitive substring on the name **and** by date fragments (`2711`, `27/11`, `27 Nov`).
- **R3.3** The combobox shall be keyboard accessible (↑/↓/Enter/Esc, ARIA combobox pattern) and touch friendly (44 px targets).
- **R3.4** The selected case shall be reflected in the URL hash (`#/case/YU%20XI-04112026`) so a view can be bookmarked. The hash holds the combined ID only, no other data.
- **R3.5** Filters: date range, any-test-flagged only, quality issues only.

### R4 Dashboard
- **R4.1** The dashboard shall show, for the selected case: an identity header, a four-tile status overview, the cross-test synthesis strip, and four test panels (§7).
- **R4.2** Each panel shall show one primary visual, at most 6 key indicators, and an expandable "Talking points" list (§8.2).
- **R4.3** Every flag colour shall carry a text label (Within / Borderline / Flagged / Unable to assess). Colour never carries meaning on its own.
- **R4.4** Each panel shall show the source app version, the thresholds version (FA), the quality badge, and the exact test time.
- **R4.5** Each panel shall show "n earlier attempts today" when superseded attempts exist.
- **R4.6** Every screen shall show the standing disclaimer: "Research prototype — screening indicators only, not a diagnosis. If symptoms are sudden, call 995."

### R5 PDF report
- **R5.1** The system shall generate a one-click, multi-page A4 PDF report for the selected case (§9), client-side.
- **R5.2** Filename: `SMILE_Report_{DISPLAY_NAME_underscored}_{DDMMYYYY}.pdf`.
- **R5.3** Generation shall complete in under 8 s on an iPad (2021+) and shall not freeze the UI. Show a progress indicator.

### R6 Combined CSV
- **R6.1** The system shall export one wide CSV of all complete cases (one row per combined ID), with all four tests' fields prefixed by test (§10).
- **R6.2** It shall also offer: (a) a long-format CSV, (b) the integrity report CSV, (c) a CSV of the currently filtered cases only.
- **R6.3** CSVs shall be UTF-8 with BOM (so Excel shows Chinese/Tamil names correctly), RFC 4180 quoted, and protected against CSV formula injection (§10.4).

### R7 Data integrity scan
- **R7.1** The system shall provide an Integrity view with: rows per source, valid/excluded counts by reason, unique people per source, partial cases (3 of 4 or fewer tests, with the missing tests named), complete cases, duplicate attempts, demographic conflicts, and suggested merges.
- **R7.2** Each partial case shall show the closest candidate name for the missing test on the same day, if any (§5.5).

### R8 Technical manual
- **R8.1** The repo shall include `TECHNICAL_MANUAL.md` per §16.

---

## 5. Normalisation and matching algorithm (normative)

### 5.1 Name pipeline
```
raw → toString → NFKC → replace(/[​-‍﻿]/g,'') → trim → collapse /\s+/ to ' '
    → toUpperCase('en-SG')                          = cleanName
cleanName → apply aliases.json (exact cleanName match) = aliasedName
aliasedName → remove /[^\p{L}\p{N}]/gu               = matchKey
```
- Excluded as **blank/placeholder** (reason `NAME_BLANK`): empty matchKey, or a matchKey in `config.placeholderNames` (default: `TEST`, `NA`, `NIL`, `ANON`, `ANONYMOUS`, `UNKNOWN`, `XXX`, `ASD`, `QWE`).
- `excludeNames` (regex list, default `[]`) → reason `NAME_EXCLUDED`. Aaron can add test handles such as `^A2$` or `^JAMES2$`.
- Honorifics (MDM, MR, MRS, MS, DR, MADAM, ENCIK, CIK, PUAN) are **not** stripped automatically, because "MDM LEE" and "MR LEE" are different people. They are handled by the suggested merges in §5.5 plus `aliases.json`.

### 5.2 Timestamp pipeline
- Accepted inputs: ISO 8601 with Z or offset; ISO without offset (interpret as SGT); Google gviz `Date(y,m,d,h,mi,s)` (m is 0-based); `dd/mm/yyyy hh:mm:ss` and `m/d/yyyy h:mm:ss` (resolved by `config.sheetLocaleDateOrder`, default `DMY`); and JavaScript Date objects (from the Apps Script source).
- Convert to an absolute instant, then render in `Asia/Singapore` with `Intl.DateTimeFormat`. `testDay` = SGT calendar date.
- Unparseable → reason `TIME_INVALID`. A timestamp in the future by more than 1 day, or before 2026-01-01 (configurable) → reason `TIME_OUT_OF_RANGE`.

### 5.3 Display name selection
For each matchKey, collect every `aliasedName` occurrence across all four sources and all dates. Choose:
1. the variant with the highest count;
2. on a tie, the variant containing spaces (more readable: `YU XI` beats `YUXI`);
3. on a further tie, the most recently seen variant.

The display name is **global per matchKey** (stable across days). It is recomputed on every load.

### 5.4 Grouping and selection
```
records = adapters.flatMap(validRecords)        // {test, matchKey, cleanName, ts, testDay, row, quality}
groups  = groupBy(records, r => r.matchKey + '|' + r.testDay)
for g in groups:
  present = set(g.map(r => r.test))
  if present ⊇ {FA, SP, PLR, PD}:
     selected[t] = argmax_ts(g.filter(test == t))        // latest within the day
     superseded[t] = the rest, sorted desc
     case = { combinedId: display(matchKey) + ' - ' + DDMMYYYY(testDay), ... }
  else partial.push(g)
```
- **Speech join:** a Speech record = one `sessions` row plus all `parameters` rows with the same `sessionId`. If the parameters are missing, set the record's `paramsMissing = true` and still allow the match.
- **Same-name collision guard:** if, within one test and one group, two records are more than `collisionGapMinutes` apart (default 90) **and** their demographics conflict (age differs by more than 2 years, or gender differs), flag `POSSIBLE_DIFFERENT_PEOPLE` in integrity. Still select the latest, as the user specified.
- **Quality does not drive selection.** The latest attempt is used even if it is "unable to assess". The panel shows that status, and the integrity view lists any earlier valid attempt. (Optional config `preferLatestValid` defaults to `false`.)

### 5.5 Suggested merges (never automatic)
For each partial group missing test T on day D, search the same day's records of test T (not already in a complete case) for candidates where any of these holds:
- Levenshtein(matchKey, candidateKey) ≤ 2 and min length ≥ 4;
- one key equals the other after removing a leading honorific token;
- the token set of one name is a subset of the other's (`LI JIN` ⊂ `LI JIN TAN`);
- the candidate's timestamp is within ±60 min of the group's records.

Rank by a combined score. Show the top 3 with an "Add alias" button that copies a JSON line to the clipboard. **No candidate is merged until it is in `aliases.json`.**

### 5.6 Worked examples (these must be unit tests)
| Input names (same SGT day) | Result |
|---|---|
| FA `Yu Xi`, SP `yu xi`, PLR `YU XI`, PD `Yu  Xi` | One case `YU XI - DDMMYYYY` |
| FA `YuXi` ×1, others `Yu Xi` ×3 | Display `YU XI` (count) |
| PLR `Mdm Rabiah`, others `Rabiah` | Partial (missing PLR); suggestion `MDM RABIAH → RABIAH` |
| PLR `2026-11-27T16:30:00Z` (= 28 Nov 00:30 SGT), others on 27 Nov SGT | Partial: the PLR belongs to 28 Nov |
| PLR `Shivani` ×4 between 04:52Z and 04:55Z | Latest (04:55:02Z) selected; 3 superseded |
| PLR `appVersion = 1.0.0-synthetic` | Excluded `SYNTHETIC` |
| Name blank | Excluded `NAME_BLANK` |

---

## 6. Canonical data model

Each adapter maps a source row to a canonical record. Unknown extra columns are kept in `raw` so new columns reach the CSV automatically.

```ts
type TestCode = 'FA' | 'SP' | 'PLR' | 'PD';
interface CanonicalRecord {
  test: TestCode;
  sourceRowIndex: number;          // 1-based sheet row for provenance
  rawName: string; cleanName: string; matchKey: string;
  tsISO: string; tsSGT: string; testDay: string;   // 'YYYY-MM-DD'
  tsField: string;                  // which column supplied the timestamp
  appVersion?: string; thresholdsVersion?: string;
  demographics: { age?: number; gender?: 'female'|'male'|'other'|'unspecified'; yob?: number };
  status: 'within'|'borderline'|'flagged'|'unable';   // §8.1
  quality: { label: string; score?: number; reliable?: boolean; notes?: string[] };
  data: FAData | SPData | PLRData | PDData;           // typed per test, below
  raw: Record<string, unknown>;     // every original column, verbatim
}
interface CombinedCase {
  combinedId: string; displayName: string; matchKey: string; testDay: string;
  selected: Record<TestCode, CanonicalRecord>;
  superseded: Record<TestCode, CanonicalRecord[]>;
  spanMinutes: number; warnings: string[];
  demographics: { age?: number; gender?: string; conflicts: string[] };
}
```

Per-test `data` (abridged; adapters must fill all fields from §2):
- **FAData:** `composites{UFAI, LFAI, FAI, lowerUpperRatio, pattern, affectedSide, nihss4, cpss, baselineZ, indicator, flags[]}`, `q17`, `metrics{[id]: {value, L, R, flag}}`, `phaseEmotion? {P1..P9: {neutral,happy,sad,angry,fearful,disgusted,surprised}}`, `phaseDominant?`, `phaseCompliance?`, `sunnybrook?`, `confounders[]`, `symptomOnset`, `mode`, `language`.
- **SPData:** `sessionId`, `language`, `languageName`, `script`, `deviationIndex`, `domains{pronunciation,intonation,fluency,voice,clarity}`, `transcripts{read,free}`, `params[{parameter,label,value,unit,task,z,flag,provisional}]`, `wpm?`, `cppsOffset?`, `slur?`, `affect?`, `paramsMissing`.
- **PLRData:** `indicator`, `asymmetryScore`, `asymmetryThreshold`, `unreliable`, `stimulusDelivered`, `eyes{right,left: {baselineMm,minMm,percentConstriction,latencyMs,meanVelocity,maxVelocity,reliable, trace?: [tMs, mm|null][]}}`, `protocol?{baselineMs,stimulusMs,redilationMs,order}`, derived `anisocoriaMm = |baselineL − baselineR|`, `deltaCon`, `deltaACV`.
- **PDData:** `classification`, `assessedArm`, `quality`, `qualityMetrics{validFramePct, poseConf, leftHandConf, rightHandConf, cameraStability, failureReason}`, `analysis{fps, belowMin, delivered, dropped, recordingStatus, poseOnly, bwLimited}`, `arms{left,right: {maxDrift, onsetS, durationMs, sustained, elbowDrift, pronationDeg, possiblePronation, supToProTrend, elbowFlexChange, armTorsoChange, wristTremorAmp, fingertipTremorAmp, tremorHz, stability, fingerCurl, fingerSpread, wristTremorSd, stabilityMean, confidence}}`, `norms{wristDrift, palmRotation, tremorFreq, anyOutside}`, `series?{t[], L{drift[],palm[],elbow[]}, R{…}}`.

Booleans arrive as `TRUE`/`FALSE`/`true`/`"TRUE"`. Numbers may arrive as `""`. Use one shared `toBool`/`toNum` helper (empty → `null`, never `0`).

---

## 7. Dashboard UX and visual specification

### 7.1 Visual language
- **Screen theme: SMILE TRON** (from `Instructions_for_Kiro_TRON_Design_for_all_SMILE_Apps.txt`). Use these tokens exactly: bg `#050810`, bg2 `#0a0f1e`, surface `#0d1526`, surface2 `#111d35`, orange `#ff6b00` (primary), cyan `#00e5ff` (secondary/headings), green `#00e676`, yellow `#ffcc00`, red `#ff3333`, text `#e8eaf0`, muted `#6b7a99`, hairline `rgba(0,229,255,0.18)`, grid `rgba(0,229,255,0.07)`. Fonts: Orbitron (headings, KPI numbers, buttons, uppercase, letter-spacing 0.08em) and Exo 2 (body). Faint 40 px cyan grid background.
- **Laterality colours (all charts):** patient **LEFT = cyan `#00e5ff`**, patient **RIGHT = orange `#ff6b00`**. Keep these consistent everywhere, including the PDF. Every legend says "Patient's LEFT/RIGHT".
- **Status colours:** within = green, borderline = yellow, flagged = red, unable = muted grey. Always paired with a text label and an icon (●/▲/■/○).
- Dark chart backgrounds (transparent on the card), cyan-tinted grid, muted axis text.
- Restraint: one primary chart per panel, a maximum of 6 KPIs, no 3D, no gradients on data marks.

### 7.2 Layout (landscape, ≥1024 px wide)
```
┌ Top bar: SMILE • COMBINED REPORT | [🔍 Search person…  ▾] | Data: 4/4 ● 10:42 [↻] | [PDF] [CSV ▾] [Integrity] ┐
├ Identity card: DISPLAY NAME · Combined ID · Age · Gender · Test day · Tests 09:12→09:47 (35 min) · warnings ┤
├ Status strip: [FACE ●] [SPEECH ▲] [PUPILS ●] [ARM ■]   +  Synthesis: "Face and arm findings both on patient's RIGHT" ┤
├──────────── FACIAL ASYMMETRY ────────────┬──────────── SPEECH SIGNAL ─────────────┤
│ combined L/R + emotion chart              │ radar + slur markers + transcripts     │
├──────── PUPILLARY LIGHT REFLEX ──────────┼──────────── PRONATOR DRIFT ────────────┤
│ L/R traces + indicator table              │ L/R time-series + markers              │
└───────────────────────────────────────────┴────────────────────────────────────────┘
```
- Each panel has an "Expand" control that opens it full width with all its metrics (a detail table).
- Below 1024 px, stack the panels in one column (desktop windows only; tablets stay landscape).
- Empty state: before a case is chosen, show the integrity summary ("38 complete cases · 112 partial") and the picker.

### 7.3 Panel — FACIAL ASYMMETRY

**KPI row (6):** SMILE-FAI (C03, with band 35/60) · Pattern (C05) · Affected side (C06, "patient's L/R") · NIHSS-4 analogue (C08, 0–3) · CPSS face (C09) · Quality (Q17).

**Primary chart: "Movement symmetry by procedure + expression".** One canvas, Chart.js with **two stacked y-axes sharing the x-axis** (`scales.y.stack='fa'`, `stackWeight` 3:1).
- **X-axis (procedures, in protocol order):** P1 Rest · P2 Brow raise · P3 Gentle eye closure · P4 Tight eye closure · P5 Smile (teeth) · P6 Pucker · P7 Snarl. P8 Natural smile is added only if the patched emotion data exists.
- **Upper axis: L vs R paired bars, as "% of stronger side"** (0–100). For each procedure, the source metric is:

| Procedure | Metric (L/R columns) | Ratio metric for the flag | Threshold lines (as %) |
|---|---|---|---|
| P1 Rest | R07 palpebral fissure (`R07_L/_R`, mm) | R07 | border 85, sig 75 |
| P2 Brow | B01 brow excursion (mm) | B02 | 80 / 60 |
| P3 Gentle eye | E02 closure completeness (%) | E03 | 90 / — |
| P4 Tight eye | E05 squeeze (`E05_L/_R`; if blank, show ratio only) | E05 | 80 / — |
| P5 Smile | S01 commissure excursion (mm) | S02 | 80 / 60 |
| P6 Pucker | P01 medial excursion (mm) | P02 | 75 / 55 |
| P7 Snarl | N01 lip elevation (mm) | N02 | 75 / — |

  - Normalise: `pctL = L / max(L,R) × 100`, `pctR = R / max(L,R) × 100`. The stronger side reads 100 and the weaker side shows how much it moves relative to it. This is intuitive for bedside explanation ("the right side moved 54% as much as the left").
  - Horizontal dashed annotation lines at the border (yellow) and sig (red) % for each procedure. Use the per-category box/line annotation (`chartjs-plugin-annotation`) spanning only that category.
  - Bar fill: the side colour (cyan/orange). If the **app's own** `_flag` for the ratio metric is `border`/`sig`, outline the weaker side's bar in yellow/red and add a ▲ marker above it. **Do not recompute flags; use the app's flag.**
  - Tooltip: raw L and R values with units, the ratio value, the flag, and a one-line meaning (from Appendix D).
  - Missing value → hatched grey stub labelled "not performed / below floor".
- **Lower axis: expression profile per procedure** (needs patch FA-1). A 100% stacked bar per procedure of the mean expression probability (X12) for 7 classes: neutral (muted grey), happy (green), surprised (cyan-light), sad (blue `#4d7cff`), angry (red), fearful (purple `#b061ff`), disgusted (olive `#9acd32`). Without FA-1, the lower axis collapses and a note reads "Expression data not captured for this record."
- **Caption under the chart (fixed text):** "Expression categories are not felt emotion, and facial weakness can bias them. They are shown for context and compliance (e.g. 'happy' during smile) and never feed the asymmetry score."

**Secondary (in Expand):** the full metric table (24 metrics: value, L, R, unit, flag, border/sig); the flags list C12; confounders M11; symptom onset M10 (if `sudden_now`, show a red 995 banner).

### 7.4 Panel — SPEECH SIGNAL

**KPI row:** Deviation index (ring, 0–100 with 25/50 bands) · Language · Flagged parameters (count out/watch) · Slur markers resembling impaired (n of eligible) · Word match % (reading task, §7.4.3) · Quality/gating notes.

**Primary visual (left half): five-axis radar** of the domain scores (Pronunciation, Intonation, Fluency, Voice quality, Clarity; 0–100, higher = more typical). Show a shaded reference ring at the "typical" zone (≥ the score equivalent to bad = 2, i.e. `100 − 2×22 = 56`) and the patient polygon in cyan. A label on each axis gives the score and status.

**Primary visual (right half): "Dysarthria markers" — six mini distribution plots** (small multiples, 3×2), one per slur marker in `slur.js` (speaking rate, articulation rate, FCR, F2i/F2u, CPPS, pause burden). Each draws the control Gaussian (green line), the impaired Gaussian (rose line) and the patient's value as a white needle, with a badge (resembles control / overlap / resembles impaired) and the LR value. Gating: rate markers greyed with "English norms only" when the language ≠ en. CPPS shows "needs Praat calibration" unless `cppsOffset` is present. **LRs are never combined.**
- Value sources: `artrate ← param articulationRate`, `fcr ← param fcr`, `f2r ← param f2Ratio`, `cpps ← param cpps (+offset)`, `pause ← param pauseRatio`, `wpm ← sessions.wpm` (patch SP-1, otherwise "not captured").

**7.4.1 Key indicators table** (compact): every parameter with flag `watch` or `out`, sorted by |z|. Columns: Parameter · Value + unit · Typical range · z-bar (−4…+4, ±2 marked) · Flag · Task · ◦ provisional. Shows "All parameters within reference ranges" if none.

**7.4.2 Transcripts:** two side-by-side cards. **Reading task:** the target `script` with the ASR `transcript_read` aligned underneath. **Free speech:** `transcript_free`. Caption: "Browser speech recognition; accuracy varies with accent, noise and language. Transcript content is not part of the motor-speech score."

**7.4.3 Word match % (dashboard-derived, labelled as such):** token-level alignment (Levenshtein on word tokens after lowercasing and stripping punctuation) between `script` and `transcript_read`. `match = 1 − WER`. Highlight omitted words (strikethrough, red) and substituted words (yellow). Enabled for languages with space-separated words (en, ms, ta). For zh/yue/nan/ja/th/my, use character-level CER. Label: "ASR intelligibility proxy — not a clinical intelligibility score."

**7.4.4 Key dysarthria markers explainer (fixed copy, collapsible):** slowed articulation rate and increased pause burden (fluency); vowel centralisation (↑FCR, ↓F2i/F2u) meaning articulatory undershoot; monopitch/monoloudness (↓F0 SD, ↓intensity SD; F0 disabled for tonal languages); voice quality (↓CPPS, ↓HNR); broken voicing (↓voiced fraction). Converging deviation across several markers is the signal; a single marker is not.

### 7.5 Panel — PUPILLARY LIGHT REFLEX

**KPI row:** Indicator (symmetric/asymmetric/insufficient) · Asymmetry score vs threshold (e.g. `12.4 / 20`) · Anisocoria (|baseline L − R| mm) · Δ%CON · Stimulus delivered (✓/✗) · Reliability (session + per eye).

**Primary chart: pupil diameter traces** (needs patch PLR-1). X = time from light onset (ms, −baselineMs … stimulusMs+redilationMs). Y = diameter (mm). Patient's LEFT eye cyan, RIGHT eye orange. Shaded vertical band for the stimulus window (0 → stimulusMs, faint yellow, "LIGHT ON"). Markers on each curve: baseline (MAX, ◆), minimum (MIN, ▼), latency onset (|). Dropped frames are gaps (`spanGaps:false`). Each eye was measured in a separate window, so the traces are aligned on their own light onset. State this in the caption: "Eyes measured sequentially (dwell-and-switch); traces aligned to each eye's own light onset. Not a swinging-flashlight / RAPD test."

**Fallback (no traces):** a dumbbell chart per eye from baseline (MAX) to MIN, with %CON labelled. The caption explains that traces were not captured.

**Key indicators table (per eye, L | R | Δ):**
| Indicator | Unit | Why it matters (tooltip) | Context (not a threshold) |
|---|---|---|---|
| Baseline diameter (MAX) | mm | Resting size; a side difference = anisocoria | Physiological anisocoria ≤0.5 mm common; ≤1.0 mm in most healthy people |
| Minimum diameter (MIN) | mm | How small the pupil gets | — |
| Constriction (%CON) | % | Reflex amplitude; reduced in a sluggish or non-reactive pupil | ~30% in normative pupillometer data |
| Latency (LAT) | ms | Delay to onset; prolonged in afferent/efferent dysfunction | ~230 ms normative |
| Mean constriction velocity (ACV) | mm/s | Reflex speed; a key sluggishness marker | ~3.7 mm/s normative |
| Max constriction velocity (MCV) | mm/s | Peak speed; reduced velocity is used in neuro-critical-care pupillometry as an early warning sign | see Appendix D note |
| Reliable | ✓/✗ | Per-eye reliability gate (≥8 frames, focus ≥0.25, …) | — |

Values within the context bands are shown neutral; outside them, marked "outside context range". The wording never says "abnormal". Configured in `config/reference/plr-context.json`.

**Neurology note (fixed, collapsible):** "Unequal pupils together with a reduced or slowed light reaction on one side warrant clinical pupil examination. Smartphone-camera pupillometry is a screening aid and is affected by lighting, iris colour, medication and camera control."

### 7.6 Panel — PRONATOR DRIFT

**KPI row:** Classification (human label) · Assessed arm · Max drift L/R (% arm length) · Pronation L/R (°) · Sustained drift L/R (✓/✗) · Quality.

**Primary chart: "Arm hold over time"** (needs patch PD-1). One canvas with three stacked y-axes sharing time (s):
1. Wrist drift (% arm length): L cyan, R orange; reference band 0–3% shaded green; drift onset marked with a vertical dashed line per arm.
2. Palm rotation change (°, + = toward pronation): L/R; reference band 0–15°.
3. Elbow flexion change (°): L/R (negative = elbow bending).

**Fallback (no series):** grouped horizontal bars of the max values per arm for drift, pronation, elbow flexion change, arm-to-torso change, finger curl change, with the reference bands where defined.

**Key markers list** (each with ✓/✗ and plain wording): Sustained downward drift (L/R) · Possible pronation (L/R) · Supination→pronation trend (L/R) · Elbow flexion change · Finger curl change · Wrist tremor amplitude and frequency (8–12 Hz physiological band) · Stability · Norm comparisons (within/outside) · Frame-rate warning · Pose-only path.

**Classification label map:** `possible_left_pronator_drift` → "Possible LEFT pronator drift", … `no_significant_drift` → "No significant drift", `unable_to_assess` → "Unable to assess".

### 7.7 Cross-test synthesis strip (deterministic, §8.3)
Four "FAST-style" chips: **F**ace (FA), **A**rm (PD), **S**peech (SP), plus **Pupils** (PLR, labelled as an adjunct; the BE-FAST "Eyes" item is visual loss, not pupils). Below the chips sits a one-line synthesis sentence, e.g. "2 of 4 tests flagged. Face weakness pattern and arm drift both on the patient's RIGHT side (concordant)."

### 7.8 Integrity view
Tabs: **Summary** (cards per source) · **Complete cases** · **Partial cases** (with the missing tests and candidate suggestions) · **Excluded rows** (reason code, source, row #, raw name, raw timestamp) · **Duplicates** · **Demographic conflicts** · **Name variants** (matchKey → all variants with counts → chosen display). Every table can be downloaded as CSV.

---

## 8. Interpretation rules (config-driven: `config/status-rules.json`)

### 8.1 Per-test status (common 4-level scale)
| Test | Unable | Flagged | Borderline | Within |
|---|---|---|---|---|
| FA | `C11 = unable` or Q17 < 60 | `C11 = red` | `C11 = amber` | `C11 = green` |
| SP | deviationIndex null, or `paramsMissing` | deviationIndex ≥ 50 | 25–49 | < 25 |
| PLR | `unreliable = TRUE` or `indicator = insufficient` or `stimulusDelivered = FALSE` | `indicator = asymmetric` | symmetric **and** anisocoria > 1.0 mm (dashboard rule, labelled) | symmetric |
| PD | classification `unable_to_assess` or Quality ∈ {low, unable_to_assess} | `possible_left/right_pronator_drift`, `possible_bilateral_drift` | `drift_without_clear_pronation`, `possible_pronation_without_drift`, or `Any Indicator Outside Range = TRUE` | `no_significant_drift` |

FA, SP and PD use **the source app's own outputs**. Only the PLR anisocoria rule is new, and it is labelled "dashboard rule" wherever shown.

### 8.2 Talking points (template-driven, max 4 per test)
Deterministic sentence templates fill in values, in plain clinical English, ordered by severity. Examples:
- FA: "Smile: the patient's {weakSide} mouth corner moved {pct}% as much as the {strongSide} ({flag})." · "Brow raise was symmetric ({B02}), which is consistent with forehead sparing." (only when C05 = central)
- SP: "Speech sits {DI}/100 from typical ({band}); the most affected domain is {minDomain} ({score})." · "{n} of {m} eligible dysarthria markers resemble the impaired distribution: {list}."
- PLR: "Resting pupils differ by {aniso} mm ({context})." · "Left eye constricted {conL}% vs right {conR}%; max velocity {mcvL} vs {mcvR} mm/s."
- PD: "The {arm} arm drifted to {drift}% of arm length with {sustained/no sustained} drift and {pron}° palm rotation."
- Templates sit in `config/talking-points.json` so wording can be edited without code changes.

### 8.3 Synthesis rules
- `flaggedCount`, `borderlineCount` across the 4 tests.
- **Lateralisation:** `faceSide = C06` (L/R when pattern ≠ none). `armSide = L/R` from the classification (left/right pronator drift) or, for drift without pronation, from `Assessed Arm` when sustained drift is true. If both exist and are equal → "concordant {side}-sided face and arm findings". If they differ → "discordant sides". Speech and pupils are reported as non-lateralising (anisocoria notes which pupil is larger).
- The output is a sentence, never a score or a probability.
- Fixed suffix: "These are screening indicators. Interpret with clinical examination. If onset is sudden, call 995."

---

## 9. PDF report specification (medical-report style)

### 9.1 Technology
- jsPDF + jspdf-autotable, client-side. Charts are re-rendered **off-screen in a light print theme** at 2× device pixel ratio and embedded as PNG. Do not screenshot the dark UI.
- Page: A4 portrait, margins 18 mm, body 9.5–10 pt Helvetica (built-in), headings 12–16 pt bold. Optional embedded TTF (Exo 2/Noto Sans) for CJK/Tamil names: **Noto Sans SC + Noto Sans Tamil subset embedding is required if a name contains non-Latin characters.** Otherwise the name renders as boxes. Load the fonts on demand.
- **Print palette:** white background; navy `#0b2545` headings; cyan `#0096b4` / orange `#e05e00` for patient L/R (darkened for print contrast, same hue family as the screen); status colours green `#1b873f`, amber `#b7791f`, red `#c0392b`, grey `#6b7280`.
- Running header on every page: "SMILE — Combined Neurological Screening Report" · combined ID. Running footer: "Research prototype — not a diagnostic device" · "Page n of N" · generated timestamp (SGT).

### 9.2 Section order
1. **Title block.** SMILE wordmark (text), Republic Polytechnic · School of Sports & Health, report ID (`SMILE-{matchKey}-{YYYYMMDD}-{hash6}`), generated date/time.
2. **Patient identification.** Name (display), combined ID, age, gender (with conflicts noted), test day, start/end times of each test, total span, operator mode (FA `mode`), language(s).
3. **Summary of findings.** A table: Test · Status (label + colour) · Headline result · Key flags. Followed by the synthesis paragraph (§8.3).
4. **Facial Asymmetry.** 4.1 Method (protocol P1–P9, MediaPipe, mapping to FAST/CPSS/NIHSS-4/Sunnybrook; 3–4 sentences). 4.2 Results: the composite table (C01–C12, Q17), the combined chart, and the full metric table (24 rows: L, R, value, unit, border, sig, flag). 4.3 Expression profile per phase (if present). 4.4 Interpretation notes (talking points plus pattern explanation: central vs peripheral, forehead sparing rule). 4.5 Confounders and symptom onset.
5. **Speech Signal.** Method (reading and free-speech tasks, DSP domains), the deviation index and radar, the domain table, the six slur-marker plots with values/LR/badges, the complete parameter table (all parameters with value, range, z, flag, task, provisional mark), the transcripts (target vs read, free) with the word-match %, the gating notes, and interpretation.
6. **Pupillary Light Reflex.** Method (dwell-and-switch, flash stimulus timing), the trace figure (or fallback), the per-eye table with context values, the asymmetry computation (`Δ%CON + 10·ΔACV` vs threshold, stated as unvalidated), the reliability/quality notes, and interpretation.
7. **Pronator Drift.** Method (arm-hold protocol, pose/hand landmarks), the time-series figure (or fallback), the per-arm table (all 20 per-arm fields), the norm comparisons, quality and analysis metadata, the classification rationale (precedence rules), and interpretation.
8. **Integrated interpretation.** FAST mapping, lateralisation concordance, what to check clinically next (generic, non-diagnostic), and the 995 advice.
9. **Data quality & provenance.** For each test: source sheet, row number, app version, thresholds version, selected timestamp, superseded attempts that day (times plus status), quality metrics.
10. **Limitations & disclaimers.** Research use only; thresholds provisional; camera/microphone limitations; ASR limitations; classifiers ≠ emotion; not RAPD; prototype reference ranges; not a substitute for clinical assessment.
11. **References.** Merged from the four apps' reference lists (FAST/CPSS, NIHSS, Sunnybrook, House–Brackmann, Emotrics, MediaPipe, Sapir 2010, de Jong & Wempe 2009, Awan 2010, Boersma 1993, TORGO, pupillometry normative refs, pronator drift refs). Store them in `config/references.json`.
12. **Sign-off block.** "Assessed by", "Reviewed by (clinician)", date, signature lines (blank).

### 9.3 Quality bar
- No table row may split across pages (`rowPageBreak:'avoid'`); section headings keep with the next element.
- Every figure has a numbered caption ("Figure 2. Pupil diameter traces…").
- Numbers use consistent precision (Appendix D: mm 1 dp, ratios 2 dp, % 0 dp, ms 0 dp, z 1 dp).
- Typical length: 8–12 pages.
- Provide a "Print view" (HTML + `@media print` CSS) as a secondary option for when jsPDF fails (e.g. an old iOS).

---

## 10. Combined CSV specification

### 10.1 Wide format (default) — one row per complete case
Column order:
1. **Key block:** `combined_id`, `display_name`, `match_key`, `test_day_sgt` (YYYY-MM-DD), `test_day_ddmmyyyy`, `age_consensus`, `gender_consensus`, `demographic_conflicts`, `span_minutes`, `warnings`.
2. **Per-test selection block,** for each test in the order FA, SP, PLR, PD: `{T}__selected_ts_sgt`, `{T}__ts_field`, `{T}__source_row`, `{T}__raw_name`, `{T}__attempts_that_day`, `{T}__status`.
3. **FA block:** `FA__{original header}` for every column in the FA sheet, in sheet order (including future appended columns).
4. **SP block:** `SP__{sessions header}` for every `sessions` column, then the pivoted parameters `SP__p__{parameter}__value`, `__unit`, `__z`, `__flag`, `__task`, `__provisional`. The parameter list is the union seen across the dataset, sorted in `reference.js` order.
5. **PLR block:** `PLR__{original header}`.
6. **PD block:** `PD__{original header}`. Sanitise headers: `→` → `to`, spaces/punctuation → `_` (e.g. `PD__Left_Supination_to_Pronation_Trend`). Keep a header-mapping sheet in the technical manual.
7. **Derived block:** `DER__plr_anisocoria_mm`, `DER__sp_word_match_pct`, `DER__fa_status`, `DER__sp_status`, `DER__plr_status`, `DER__pd_status`, `DER__synthesis`.
- JSON columns (traces, series, emotion) are exported verbatim as JSON strings.
- Rows are sorted by `test_day_sgt` desc, then `display_name` asc.

### 10.2 Long format (optional)
`combined_id, test, field, value, unit, flag` — one row per field. Convenient for R `tidyr`.

### 10.3 File naming
`SMILE_Combined_wide_{YYYYMMDD-HHmm}.csv`, `SMILE_Combined_long_…csv`, `SMILE_Integrity_…csv`.

### 10.4 Safety and encoding
UTF-8 with BOM, CRLF line endings, every field quoted. Any cell starting with `=`, `+`, `-`, `@`, tab or CR is prefixed with `'` (except pure numbers, which stay numeric). Excel/Sheets formula-injection protection.

---

## 11. Architecture and tech stack

### 11.1 Constraints (from the owner)
- **No installs, no npm, no build step** on the owner's institutional PC. Use plain HTML + CSS + vanilla JavaScript ES modules, the same as SMILE-FA and Speech Signal.
- GitHub Pages hosting (HTTPS). Include `.nojekyll`.
- Libraries via pinned CDN URLs with SRI hashes, mirrored in `/vendor` for resilience. Kiro downloads the files once; the app prefers `/vendor` and falls back to the CDN.

| Library | Use | Pin |
|---|---|---|
| Chart.js 4.5.x | all charts | same major as SMILE-FA (`4.5.0`) |
| chartjs-plugin-annotation 3.x | threshold lines, bands, stimulus window | latest 3.x |
| PapaParse 5.4.x | CSV parse (gviz + upload) | 5.4.1 |
| jsPDF 2.5.x (or 3.x if stable) | PDF | pin exact |
| jspdf-autotable 3.8.x (match jsPDF major) | PDF tables | pin exact |

No frameworks. No Tailwind CDN (an inline CSS token file instead).

### 11.2 Module layout
```
SMILE-CombinedReport/
├─ index.html                 app shell (sections: picker, dashboard, integrity)
├─ print.html                 print-view fallback for the report
├─ tests.html                 in-browser unit test runner (no Node needed)
├─ .nojekyll  README.md  TECHNICAL_MANUAL.md  LICENSE
├─ config/
│  ├─ app.config.json         dataSource mode, timezone, windows, placeholders, excludes
│  ├─ sources.json            sheet IDs, tabs/gids, column maps per test, ts priority
│  ├─ aliases.json            manual name merges { "MDM RABIAH": "RABIAH" }
│  ├─ status-rules.json  talking-points.json  references.json
│  └─ reference/              vendored, versioned copies from the source repos
│     ├─ fa-thresholds.json   (smile-fa config/thresholds.json, thr-prov-0.1)
│     ├─ fa-metrics.json      (id, name, phase, unit, meaning — from the FA data dictionary)
│     ├─ sp-reference.json    (speechsignal src/data/reference.js REF)
│     ├─ sp-slur.json         (speechsignal src/data/slur.js SLUR)
│     ├─ plr-context.json     (normative context values, §7.5)
│     └─ pd-norms.json        (prototype ranges, label map)
├─ css/ tokens.css app.css print.css
├─ js/
│  ├─ main.js  state.js  router.js (hash)  util/{dom,format,num,bool,time,hash}.js
│  ├─ data/
│  │  ├─ sources/{appsScriptSource,gvizSource,csvUploadSource,rdsApiSource}.js
│  │  ├─ adapters/{fa,speech,plr,pd}.js     → CanonicalRecord[]
│  │  ├─ normalise/{names,time}.js
│  │  ├─ matching.js  suggestions.js  integrity.js
│  ├─ interpret/{status,talkingPoints,synthesis,wordMatch,slur}.js
│  ├─ charts/{theme,faChart,speechRadar,slurPlots,plrChart,pdChart,printTheme}.js
│  ├─ ui/{picker,identity,statusStrip,panelFA,panelSP,panelPLR,panelPD,integrity,toast,loader}.js
│  └─ export/{csv.js, pdf/report.js, pdf/sections/*.js, pdf/fonts.js}
├─ apps-script/SMILE_ReadAPI.gs     read-only aggregator (Appendix B)
├─ vendor/…                          pinned libraries
└─ tests/{fixtures/*.csv, *.test.js, harness.js}
```

### 11.3 Data flow
```
DataSource.fetchAll() → {fa[], spSessions[], spParams[], plr[], pd[]}  (raw rows + row index)
  → adapters → CanonicalRecord[] (+ exclusions[])
  → names.buildDisplayMap()  → matching.build() → {cases[], partials[], duplicates[], conflicts[]}
  → suggestions.compute(partials)
  → state (in memory) → UI render / CSV / PDF
```
- Matching is a **pure function** with no DOM access, so it can move unchanged to a Node/Lambda backend later (§13).
- Charts are created by factory functions `(canvas, caseRecord, theme) → Chart`, reused for the screen (dark theme) and the PDF (print theme).

---

## 12. Data access

The four Google Sheets are **public ("Anyone with the link – Viewer") by design**. This is a test prototype with volunteer testers using non-real names. The app reads them directly, with no login and no passcode.

### 12.1 Data-source modes
1. **`gviz` (default).** Reads `https://docs.google.com/spreadsheets/d/{id}/gviz/tq?tqx=out:csv&sheet={tab}` (or `&gid=0` for PLR), the same public endpoint the FA and Pronator Shiny dashboards already use. **Known technical caveat:** gviz infers one type per column and can return blank for cells whose type differs from the column majority (e.g. a text value in a mostly numeric column). The integrity scan counts unexpected blanks per column so this is visible. If it bites, switch to mode 2.
2. **`appsScript` (optional, more robust).** A small read-only **SMILE Read API** Apps Script (Appendix B). It returns all five tables as raw JSON with no type inference. Use this only if gviz blanks cells.
3. **`csvUpload`.** The operator drag-drops the 5 CSV exports (File → Download → CSV). Columns are auto-detected by header signature. Useful offline.
4. **`rdsApi`.** A stub implementing the same interface against `GET /v1/screening/{test}` (§13).

### 12.2 Housekeeping
- The PDF and CSV are generated in the browser.
- Data is held in memory for the session. Caching between visits is not required.

---

## 13. Migration path — AWS RDS and the SMILE Wrapper App

### 13.1 Target
- The four apps become modules of the **SMILE Wrapper App**. The Wrapper creates a **`subject_id`** (from registration) and a **`visit_id`** (one screening visit) and passes both to each module. Each module writes results to an API (API Gateway → Lambda, or a container service) backed by **Amazon RDS** (PostgreSQL recommended for `jsonb` time series).
- Auth: Amazon Cognito (staff users, roles: operator, clinician, researcher). Encryption at rest and in transit. Audit table.

### 13.2 Suggested schema (PostgreSQL)
```sql
create table subject (subject_id uuid primary key, display_name text not null, name_key text not null,
  year_of_birth int, gender text, created_at timestamptz default now());
create table visit (visit_id uuid primary key, subject_id uuid references subject,
  site text, started_at timestamptz, operator text);
create table screening_session (session_id uuid primary key, visit_id uuid references visit,
  subject_id uuid references subject, test text check (test in ('FA','SP','PLR','PD')),
  started_at timestamptz not null, app_version text, thresholds_version text,
  status text, quality jsonb, summary jsonb not null, series jsonb, raw jsonb,
  legacy_source text, legacy_row int);                -- for migrated Google Sheet rows
create index on screening_session (subject_id, test, started_at desc);
create table speech_parameter (session_id uuid references screening_session, parameter text,
  value double precision, unit text, task text, z double precision, flag text, provisional bool);
-- complete-case view: exact matching by visit, with legacy fallback by name_key + SGT day
create view v_complete_visit as
select visit_id, subject_id,
       max(started_at) filter (where test='FA')  as fa_at, …
from screening_session group by visit_id, subject_id
having count(distinct test) = 4;
```

### 13.3 What changes in SMILE-CombinedReport
- Only `js/data/sources/rdsApiSource.js` (fetch with a Cognito JWT) and `config/app.config.json` (`mode: "rdsApi"`).
- Matching: with `visit_id` present, group by `visit_id` (exact). The name + SGT-day matcher stays for **legacy rows migrated from Google Sheets**. Implement this now as `matching.build(records, {groupBy: 'visit' | 'nameDay'})`.
- Migration ETL: a one-off script (Node or Python, run by StraitSoft) reuses `names.js` / `time.js` logic, ported verbatim, so legacy subjects map identically.

### 13.4 Wrapper integration
- The dashboard can open deep-linked from the Wrapper: `…/#/case/{combinedId}` or `#/visit/{visit_id}`.
- Planned embedding as a WebView. Keep everything responsive at 1024×768 landscape, with no hover-only interactions.

---

## 14. Non-functional requirements
| ID | Requirement |
|---|---|
| N1 Performance | Initial load (5 sources, ≤5,000 rows total) parsed and matched in < 1.5 s on an iPad (2021+). Case switch renders in < 300 ms. |
| N2 Scalability | Matching is O(n) via hash grouping. Tested with 20,000 synthetic rows (< 3 s). |
| N3 Accessibility | WCAG 2.1 AA contrast on the dark theme. Keyboard navigation. ARIA on the combobox, tabs and status chips. Charts have a text alternative (a summary table). |
| N4 Robustness | A malformed row never crashes the app; it goes to Excluded with a reason. Unknown extra columns pass through. |
| N5 Determinism | The same data gives the same cases, IDs, display names, statuses and wording. |
| N6 Configurability | All thresholds, wording, time windows, placeholders and aliases live in `/config` JSON. No magic numbers in logic. |
| N7 Browser support | Chrome/Edge current, iPad Safari 16+, Android Chrome (tablet). |
| N8 Offline-ish | After load, PDF/CSV work without network (libraries in `/vendor`). |
| N9 Maintainability | JSDoc on all exported functions. Modules < 400 lines. No global mutable state outside `state.js`. |
| N10 Versioning | `APP_VERSION` shown in the footer and stamped into the PDF/CSV. A semver CHANGELOG. |

---

## 15. Testing and acceptance

### 15.1 Unit tests (in `tests.html`, no Node)
- `names.test.js`: every case in §5.6, Unicode names (陈美玲, முருகன்), zero-width spaces, double spaces, punctuation (`G.Premavas` → key `GPREMAVAS`).
- `time.test.js`: ISO Z, ISO with offset, no offset, gviz `Date()`, DMY/MDY strings, SGT midnight boundary (`15:59:59Z` vs `16:00:00Z`).
- `matching.test.js`: complete vs partial, latest selection, superseded lists, collision flag, alias application, display-name tie-breaks.
- `adapters.test.js`: each adapter against fixture CSVs reproducing the exact headers in §2 (Appendix C), including blank cells, `TRUE`/`FALSE` strings and missing patched columns.
- `wordMatch.test.js`, `slur.test.js` (Gaussian LR vs hand-computed values), `status.test.js` (every row of the §8.1 table).
- `csv.test.js`: BOM, quoting, injection guard, header sanitisation, column order.

### 15.2 Fixtures
`tests/fixtures/` holds synthetic CSVs for all 5 tables covering: 6 complete cases (one per pattern: all normal; FA red right + PD right drift; SP high deviation; PLR asymmetric; unable-to-assess mixes; with and without patched columns), 5 partial cases, 3 duplicates-same-day, 1 SGT midnight edge, 1 alias case, 1 synthetic PLR row, 2 blank names.

### 15.3 Acceptance criteria (owner sign-off)
1. With live data, the Integrity view's counts reconcile: `valid + excluded = rows` for each source.
2. Every complete case appears exactly once in the picker, with ID `NAME - DDMMYYYY`.
3. Searching `yuxi`, `Yu Xi` or `0411` finds `YU XI - 04112026`.
4. Each panel renders its primary visual with real data. Pre-patch rows show the labelled fallback, never a fake curve.
5. The PDF opens in Acrobat, Preview and iPad Files. All sections are present, with no clipped tables, and non-Latin names render correctly.
6. The wide CSV opens in Excel with correct Unicode; the column count = key + selection + all source columns + derived; one row per complete case.
7. The disclaimer and 995 text are visible on the dashboard and on every PDF page.
8. Lighthouse accessibility ≥ 90.

---

## 16. Technical manual (`TECHNICAL_MANUAL.md`) — required contents
1. Overview and intended use (with disclaimers).
2. System context diagram (four apps → sheets → Read API → dashboard; future AWS).
3. Source data contracts: the full tables of §2, plus the Phase 0 patch columns, with types, units and examples.
4. Normalisation and matching: the algorithm, the rationale, the worked examples, the edge cases, and how to add aliases.
5. Canonical model and adapter mapping tables (source column → canonical field), per test.
6. Interpretation rules: status table, talking-point templates, synthesis rules, PLR context values, all with citations.
7. Visualisation catalogue: each chart's data, encodings, colours, thresholds and fallback behaviour.
8. PDF report anatomy: section by section, fonts, how to add a section.
9. CSV dictionaries: the full wide-format column dictionary (generated by a `tools/dictionary.html` page that enumerates the columns from live data) and the long format.
10. Configuration reference: every key in every `/config` JSON file.
11. Deployment: GitHub Pages steps, optional Apps Script Read API deployment, cache-busting (`?v=`).
12. Data flows: where each value comes from and how it moves from sheet → adapter → dashboard/PDF/CSV.
13. Testing: how to run `tests.html`, fixtures, how to add tests.
14. Troubleshooting: CORS, gviz blank cells, Apps Script redeploy (new version), time-zone surprises, font boxes in PDF, iPad download behaviour.
15. AWS migration guide (§13) with the interface contract for `rdsApiSource`.
16. Change log and version history.
17. Glossary (FAST, CPSS, NIHSS-4, Sunnybrook, FCR, CPPS, %CON, MCV, RAPD, …).

---

## 17. Risks and open decisions
| # | Risk / decision | Recommendation |
|---|---|---|
| D1 | Name-only matching can merge two different people with the same name on the same day | Collision flag (§5.4). Long term: the Wrapper's `subject_id` / `visit_id`. |
| D2 | Honorific variants ("Mdm Rabiah") | Suggestions plus `aliases.json`. No auto-strip. |
| D4 | gviz type coercion blanks cells | The integrity scan reports unexpected blanks; switch to the optional Read API if needed. |
| D5 | The latest attempt may be lower quality than an earlier one | Follow the owner's rule (latest). Show earlier valid attempts in Integrity. `preferLatestValid` is available but off. |
| D6 | Phase 0 patches touch 4 production apps | Purely additive end columns. Redeploy each Apps Script as a **new version**. Test with each app's existing self-test. |
| D7 | PLR context values are paediatric/normative, not thresholds | Display as "context", configurable, never "abnormal". |
| D8 | Non-Latin names in the PDF | Embed Noto subsets on demand. |
| D9 | Test span > 4 h within a day | Include with a warning badge (owner rule: same day). |
| D10 | FA `sendParticipantName` was false for some older rows | Those rows cannot match by name. They appear in Integrity as `NAME_BLANK`. |

---

## Appendix A — Phase 0 upstream patch specifications (additive only)

### A.1 SMILE-FA (patch FA-1) — `js/data/sheets.js` + Apps Script header
Append these keys to the **end** of `buildRow()` and to the end of the sheet header:
| Column | Content | Example |
|---|---|---|
| `X12_phase_json` | `{"P1":[n,h,s,a,f,d,su],…}`: mean of each of the 7 expression probabilities per phase (order: neutral, happy, sad, angry, fearful, disgusted, surprised), 3 dp | `{"P1":[0.81,0.05,…],"P5":[0.12,0.79,…]}` |
| `X13_phase_json` | `{"P1":{"neutral":92,"happy":8},…}`: % of samples with each dominant label | |
| `phase_compliance_json` | `{"P1":true,"P2":true,"P7":"not_performed",…}` | |
| `C07_sunnybrook` | number | 78 |
| `fa_app_version` | app version string | `fa-0.1.x` |
Source: `result.emotion.summary.X12/X13` and `result.quality.phases` (already computed, Data Dictionary §3.10/§3.12). No computation changes.

### A.2 Speech Signal (patch SP-1) — `src/app/sheet.js` payload + `reference/google-apps-script.gs` `SESSIONS_HEADERS`
Append to `sessions`: `wpm` (from the same accessor the slur panel uses, `wpmValue`), `cppsOffset` (number or empty), `slur_json` (`[{id,value,lr,badge,gated}]` from `slurRows`), `affect_json` (`{textValence, textArousal, acousticArousal}` if computed), `tool_build`.

### A.3 PLR Screener (patch PLR-1) — `app/sheets.js` + `src/sheets.ts` + Apps Script `HEADERS`
Append: `right_trace`, `left_trace` = JSON array `[[tMs, diameterMm|null], …]`, resampled to **20 Hz** (50 ms bins, median within each bin, `null` for dropped), 1 dp mm, integer ms. Also `baselineMs`, `stimulusMs`, `redilationMs`, `eyeOrder` (`"right,left"`). Size per eye is about 110 points, under 2 kB.

### A.4 Pronator Drift (patch PD-1) — `src/integrations/sheetsExport.ts` + README §14.2 `HEADERS_()`
Append `"Series JSON"` = `{"hz":5,"t":[…s],"L":{"drift":[…],"palm":[…],"elbow":[…]},"R":{…},"onset":{"L":s|null,"R":s|null}}`, resampled to 5 Hz from the existing `TimeSeriesIndicator` arrays (`Wrist_Drift`, `Palm_Rotation_Change`, `Elbow_Flexion_Change`). Drift as a normalised fraction (4 dp), angles 1 dp. Rebuild the Vite single-file build per README §14.5.

**For each patch:** update the app's README data dictionary, bump the version, redeploy the Apps Script **as a new version**, run one test session, and confirm the new columns are populated and the old Shiny dashboard still loads.

---

## Appendix B — SMILE Read API (optional Apps Script, read-only)
Only needed if gviz blanks cells (§12.1). Deploy as a standalone Apps Script project owned by the sheet owner. **Execute as: Me; Who has access: Anyone.** It only reads.

```javascript
const SOURCES = {
  fa:         { id: '1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M', tab: 'Results' },
  spSessions: { id: '1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw', tab: 'sessions' },
  spParams:   { id: '1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw', tab: 'parameters' },
  plr:        { id: '10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo', tab: null }, // first sheet
  pd:         { id: '1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ', tab: 'Results' }
};
function doGet() {
  const res = { ok: true, generatedAt: new Date().toISOString(), tables: {} };
  Object.keys(SOURCES).forEach(k => res.tables[k] = readTable_(SOURCES[k]));
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}
function readTable_(src) {
  const ss = SpreadsheetApp.openById(src.id);
  const sh = src.tab ? ss.getSheetByName(src.tab) : ss.getSheets()[0];
  if (!sh) return { header: [], rows: [], error: 'TAB_NOT_FOUND' };
  const values = sh.getDataRange().getValues();
  const header = (values.shift() || []).map(String);
  return { header, rows: values.map(r => r.map(v => v instanceof Date ? v.toISOString() : v)) };
}
```
- Client: `fetch(execUrl).then(r => r.json())`. Apps Script GET responses are readable cross-origin.
- Row index = array index + 2 (the sheet row number) for provenance.

---

## Appendix C — Fixture header lines (copy exactly)
- FA `Results`: the 22 meta/composite columns from §2.1, then the `{ID}_value,{ID}_L,{ID}_R,{ID}_flag` quartets for R02…N02 in the §2.1 order, then the FA-1 columns.
- SP `sessions` / `parameters`: §2.2 verbatim (+ SP-1 columns at the end of `sessions`).
- PLR: §2.3 verbatim (+ PLR-1).
- PD: §2.4 verbatim, including the `→` character (+ `Series JSON`).

---

## Appendix D — Reference values used by the dashboard (vendored; edit in `/config/reference`)
- **FA** (`thr-prov-0.1`, provisional): R07 ratio border <0.85 / sig <0.75; B02 <0.80 / <0.60; E02 <90% / <80%; E03 <0.90; E05 <0.80; S02 <0.80 / <0.60; S14 <0.80 / <0.60; P02 <0.75 / <0.55; N02 <0.75; R02 2.0 / 3.5 mm; R04 3 / 5°; R09 2.0 / 3.5 mm; S07 4 / 7°; S08 3 / 5 mm; S13 2.5 / 4 mm; composite bands border 35, sig 60; C04 > 2.0 means forehead sparing.
- **Speech:** the REF ranges from `reference.js` (e.g. articulation rate 4.0–6.2 syll/s, pause ratio 0.05–0.32, FCR 0.80–1.02, F2i/F2u 1.9–3.4, CPPS 6–14 dB, HNR 8–20 dB, F0 SD 1.8–5.5 st, voiced fraction 0.42–0.82). Slur distributions are from `slur.js` (e.g. wpm control 170±20 vs impaired 107±34; FCR 0.94±0.07 vs 1.12±0.12; CPPS 11.8±1.9 vs 7.6±2.4, cut-off 9.33 dB after calibration; pause burden 0.18±0.07 vs 0.38±0.13).
- **PLR context (not thresholds):** MAX ≈ 6.6 mm, MIN ≈ 4.7 mm, %CON ≈ 30%, LAT ≈ 230 ms, ACV ≈ 3.70 mm/s, ADV ≈ 0.88 mm/s (paediatric normative pupillometer data cited in PLR DOCUMENTATION §2.2). Anisocoria ≤0.5 mm common, ≤1.0 mm in most healthy people. *Owner to confirm before adding any velocity cut-off from neuro-critical-care literature; keep it as a configurable, cited "context" value.*
- **Pronator:** wrist drift 0–0.03 (normalised), palm rotation 0–15°, tremor 8–12 Hz (all "prototype seed — pending clinical validation").
- **Display precision:** mm 1 dp; ratios 2 dp; % 0 dp; ms 0 dp; mm/s 2 dp; degrees 1 dp; z 1 dp; Hz 1 dp.
