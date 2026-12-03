// PLR Screener → Google Sheets receiver.
// Appends one row per posted session. Writes a header row on first use.
// v2 (SMILE-CombinedReport PLR-1): ALSO writes each eye's pupil diameter trace to a
// separate tab "Traces" (one row per 50 ms time point). The first tab and its
// columns are unchanged.
const HEADERS = [
  'name','age','gender','testTakenAt',
  'createdAt','appVersion','stimulusDelivered','indicator',
  'asymmetryScore','asymmetryThreshold','unreliable',
  'right_baselineMm','right_minMm','right_percentConstriction','right_latencyMs',
  'right_meanVelocity','right_maxVelocity','right_reliable',
  'left_baselineMm','left_minMm','left_percentConstriction','left_latencyMs',
  'left_meanVelocity','left_maxVelocity','left_reliable'
];

const TRACE_SHEET = 'Traces';
// Linked to the main tab by createdAt (unique per session).
const TRACE_HEADERS = [
  'createdAt','testTakenAt','name','eye','t_ms','diameter_mm',
  'baselineMs','stimulusMs','redilationMs','eyeOrder'
];

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000); // serialise concurrent posts
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
    const data = JSON.parse(e.postData.contents);
    const row = HEADERS.map(function (key) {
      return data[key] === undefined || data[key] === null ? '' : data[key];
    });
    sheet.appendRow(row);
    // Detail tab. Never allowed to break the main row above.
    try { writeTraces_(ss, data); } catch (detailErr) { console.warn('Traces tab: ' + detailErr); }
    return ContentService
      .createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  } finally {
    lock.releaseLock();
  }
}

function writeTraces_(ss, data) {
  const tr = data.trace;
  if (!tr || !Array.isArray(tr.rows) || !tr.rows.length) return;
  const rows = tr.rows.map(function (p) {
    return [v_(data.createdAt), v_(data.testTakenAt), v_(data.name), v_(p.eye), v_(p.t_ms), v_(p.diameter_mm),
      v_(tr.baselineMs), v_(tr.stimulusMs), v_(tr.redilationMs), v_(tr.eyeOrder)];
  });
  // The detail tab is added at the END, so getSheets()[0] above is still the main tab.
  let sh = ss.getSheetByName(TRACE_SHEET);
  if (!sh) sh = ss.insertSheet(TRACE_SHEET, ss.getNumSheets());
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, TRACE_HEADERS.length).setValues([TRACE_HEADERS]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const start = sh.getLastRow() + 1;
  sh.getRange(start, 1, rows.length, 3).setNumberFormat('@'); // keep timestamps/name as text
  sh.getRange(start, 1, rows.length, TRACE_HEADERS.length).setValues(rows);
}

function v_(x) { return (x === null || x === undefined) ? '' : x; }
