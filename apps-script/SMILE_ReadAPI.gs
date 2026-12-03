/**
 * SMILE Read API - optional, READ-ONLY aggregator for SMILE-CombinedReport (spec Appendix B).
 * Only needed if the default gviz reader blanks cells (gviz infers one type per column).
 *
 * Deploy (sheet owner's Google account):
 *   1. script.google.com -> New project -> paste this file -> Save.
 *   2. Deploy -> New deployment -> type "Web app".
 *      Execute as: Me.  Who has access: Anyone.
 *   3. Authorise when prompted (read access to the four spreadsheets).
 *   4. Copy the /exec URL into config/app.config.json -> dataSource.appsScriptUrl and set dataSource.mode = "appsScript".
 *   After editing this script: Deploy -> Manage deployments -> Edit -> Version: New version -> Deploy (the URL stays the same).
 *
 * This script never writes. It returns every row of the five tables with raw values (dates as ISO strings).
 */
const SOURCES = {
  fa:         { id: '1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M', tab: 'Results' },
  spSessions: { id: '1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw', tab: 'sessions' },
  spParams:   { id: '1JVTT4_wByF--IdQxlPJt-akq82RAgJ61w9A021IJzLw', tab: 'parameters' },
  plr:        { id: '10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo', tab: null }, // first sheet
  pd:         { id: '1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ', tab: 'Results' },
  // Detail tabs written by the Phase 0 patches (optional; TAB_NOT_FOUND until the first patched test).
  faEmotions: { id: '1vKsR84I_hgEIY4fAL7YSY7LCcc9QwVaAj_y4M7XeD7M', tab: 'Emotions' },
  plrTraces:  { id: '10gcGeJ8XRWaDYqvwquj0uh13LYmArTBcVFUNhDJVFZo', tab: 'Traces' },
  pdSeries:   { id: '1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ', tab: 'TimeSeries' }
};

function doGet() {
  const res = { ok: true, generatedAt: new Date().toISOString(), tables: {} };
  Object.keys(SOURCES).forEach(function (k) {
    try { res.tables[k] = readTable_(SOURCES[k]); }
    catch (e) { res.tables[k] = { header: [], rows: [], error: String(e) }; }
  });
  return ContentService.createTextOutput(JSON.stringify(res)).setMimeType(ContentService.MimeType.JSON);
}

function readTable_(src) {
  const ss = SpreadsheetApp.openById(src.id);
  const sh = src.tab ? ss.getSheetByName(src.tab) : ss.getSheets()[0];
  if (!sh) return { header: [], rows: [], error: 'TAB_NOT_FOUND' };
  const values = sh.getDataRange().getValues();
  const header = (values.shift() || []).map(String);
  return { header: header, rows: values.map(function (r) { return r.map(function (v) { return v instanceof Date ? v.toISOString() : v; }); }) };
}
