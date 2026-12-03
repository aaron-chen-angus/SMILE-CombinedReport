# Phase 0: send the detail data to new sheet tabs (FA, then PLR, then Pronator Drift)

## Why the apps need a small change, not only the Apps Script

An Apps Script can only save what the app sends it. Today each app sends only its one-row summary. The emotion stream, the pupil samples and the arm time series stay in the browser and are discarded when the tab closes. So each app gets one small, invisible addition that also sends the detail. The Apps Script writes it to a **new tab**.

- **Existing tabs are untouched.** `Results` (FA, PD) and the first tab (PLR) keep exactly the same columns. Your R Shiny dashboards keep working.
- **Screens and calculations are not changed.** Only the file that talks to Google Sheets changes.
- **Order does not matter, and nothing breaks in between.** If the new app goes live before the new script, the old script ignores the extra data. If the new script goes live first, it just writes no detail rows.
- **The new tab is created automatically** on the first test after both parts are updated. You don't create it yourself.
- **Only tests done after the update have detail.** Older tests were never saved with it.

| App | New tab | One row per | Linked to the main row by |
|---|---|---|---|
| SMILE-FA | `Emotions` | test × procedure (P1 Rest … P9) | `submitted_at` |
| PLR Screener | `Traces` | test × eye × 50 ms | `createdAt` |
| Pronator Drift | `TimeSeries` | test × arm × 0.2 s | `Assessment ID` |

Do one app at a time. Finish its **check** before moving to the next.

---

## A. How to replace a file on GitHub (used in every step)

1. Open the repository on github.com and click through the folders to the file.
2. Click the **pencil icon** ("Edit this file"), top right of the file view.
3. Click inside the editor, press **Ctrl+A** (select all), then **Delete**.
4. Open the replacement file from this folder in Kiro or Notepad, press **Ctrl+A**, **Ctrl+C**, and paste into GitHub with **Ctrl+V**.
5. Click **Commit changes…** → keep **Commit directly to the main branch** → **Commit changes**.
6. Wait 1–3 minutes for GitHub Pages to republish.

## B. How to update an Apps Script (used in every step)

1. Open the Google Sheet → **Extensions → Apps Script**.
2. In the editor, click the script file (usually `Code.gs`), press **Ctrl+A**, **Delete**, and paste the new `Code.gs` from this folder.
3. Click **Save** (disk icon).
4. **Deploy → Manage deployments** → click the **pencil (Edit)** next to your existing Web app deployment → **Version: New version** → **Deploy**.
   - Do **not** choose "New deployment": that creates a new URL and the app would keep posting to the old one.
   - The `/exec` URL stays the same, so nothing in the app needs changing.
5. If Google asks for authorisation, click **Authorise access** and allow it.

---

## Step 1 — SMILE-FA (emotions per procedure)

Repository: `aaron-chen-angus/smile-fa`

1. **Apps Script.** In the FA sheet (`…/d/1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M`), replace the script with **`1-FA/Code.gs`** and deploy a **New version** (section B).
2. **App file 1 of 2.** Replace `js/data/sheets.js` with **`1-FA/js/data/sheets.js`** (section A).
3. **App file 2 of 2.** Replace `js/app.js` with **`1-FA/js/app.js`** (section A). It is your current file with one line changed: `sendToGoogleSheet(result, ctx.cfg);` became `sendToGoogleSheet({ ...result, emotion: emotionSummary }, ctx.cfg);`. This passes the emotion summary, which the app already computes for its own charts, to the sender.
4. **Check.** Wait 2–3 minutes, open the FA app, press **Ctrl+F5** to clear the cache, and run one test with data-sharing consent ticked. In the sheet:
   - `Results` gets its usual new row.
   - A new tab **`Emotions`** appears with about 7–9 rows for that test (one per procedure), with columns `neutral_pct … surprised_pct`, `dominant`.
   - If `Emotions` does not appear, the face-expression model may not have loaded in that browser. The FA test still works; try Chrome or Edge.

## Step 2 — PLR Screener (left and right pupil traces)

Repository: `aaron-chen-angus/pupil-plr-screener`

1. **Apps Script.** In the PLR sheet (`…/d/10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo`), replace the script with **`2-PLR/Code.gs`** and deploy a **New version**.
2. **App file (this is the one the live site uses).** Replace `app/sheets.js` with **`2-PLR/app/sheets.js`**.
3. **Keep the TypeScript source in step** (recommended, not used by the live site). Replace `src/sheets.ts` with **`2-PLR/src/sheets.ts`**.
4. **Check.** Run one PLR test and let the results screen say "Saved to Google Sheets". In the sheet:
   - The first tab gets its usual row.
   - A new tab **`Traces`** appears with roughly 100–150 rows per eye (`eye` = right/left, `t_ms` from about −1000 to 4500, `diameter_mm`). Blank `diameter_mm` cells are blinks or dropped frames; the gaps are intentional.
   - The new tab is added at the end, so the first tab stays first.

## Step 3 — Pronator Drift (all arm measures over time)

Repository: `aaron-chen-angus/pronator-drift-app`

This app is TypeScript, but you still don't need Node. The repository already has a GitHub workflow (`.github/workflows/deploy.yml`) that rebuilds the app **on GitHub's servers** every time you commit.

1. **Confirm the workflow is in use** (one time). Repository → **Settings → Pages → Build and deployment → Source** should say **GitHub Actions**.
2. **Apps Script.** In the PD sheet (`…/d/1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ`), replace the script with **`3-PD/Code.gs`** and deploy a **New version**.
3. **App file.** Replace `src/integrations/sheetsExport.ts` with **`3-PD/src/integrations/sheetsExport.ts`**. It contains your existing Web App URL unchanged.
4. **Watch the rebuild.** Repository → **Actions** tab → the newest "Deploy to GitHub Pages" run. Wait for a **green tick** (about 2–4 minutes).
   - If it shows a **red cross**, click it, open the failed step, and send me the red error lines. The live site keeps running the previous version until a build succeeds, so nothing is broken in the meantime.
5. **Check.** Run one 30-second test. In the sheet:
   - `Results` gets its usual row.
   - A new tab **`TimeSeries`** appears with about 150 rows for **Left** and 150 for **Right** (`Time (s)` 0 → 30): wrist drift, palm rotation, elbow flexion, arm-to-torso, finger curl, finger spread, wrist tremor, elbow drift, stability.
   - A blank cell means that measure had no valid frame in that 0.2 s window (for example, hand landmarks lost).
   - The standalone Windows launcher (`standalone/app`) is a separate copy and is **not** updated by this; only the GitHub Pages site is.

---

## Step 4 — The combined dashboard

The SMILE Combined Report already reads the three new tabs. Upload its updated files once (see its `README.md`). People tested after the steps above then show:
- FA: the **Expression profile by procedure** chart under the symmetry chart.
- PLR: the left/right **pupil diameter traces** with the LIGHT ON band, MAX/MIN markers and latency lines.
- Pronator Drift: the **arm hold over time** chart (drift, pronation, elbow flexion, arm-to-torso, finger curl, finger spread) with patient LEFT blue and RIGHT orange.

The Integrity view → Summary has a **Detail tabs** card showing how many detail rows were found and how many tests they linked to.

## Undo

- **App:** on GitHub, open the file → **History** → open the previous version → copy its contents back with section A.
- **Apps Script:** Deploy → Manage deployments → Edit → choose the previous **Version** → Deploy.
- **Sheet:** the new tab can stay or be deleted; the main tabs were never changed.
