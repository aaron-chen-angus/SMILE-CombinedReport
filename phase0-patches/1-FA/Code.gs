// SMILE-FA → Google Sheets receiver. Appends one row per assessment.
// v2 (SMILE-CombinedReport FA-1): ALSO writes the per-phase expression summary to a
// separate tab "Emotions". The "Results" tab and its columns are unchanged.
const SHEET_NAME = 'Results';
const EMOTION_SHEET = 'Emotions';

// Header order MUST match js/data/sheets.js buildRow() keys.
const HEADERS = [
  'submitted_at','M03_timestamp','participant_name','gender','year_of_birth',
  'mode','language','M10_symptom_onset','M11_confounders','thresholds_version',
  'C01_UFAI','C02_LFAI','C03_SMILE_FAI','C04_lower_upper_ratio','C05_pattern',
  'C06_affected_side','C08_nihss4_cv','C09_cpss_face_cv','C10_baseline_z',
  'C11_indicator','C12_flags','Q17_quality',
  'R02_value','R02_L','R02_R','R02_flag','R03_value','R03_L','R03_R','R03_flag',
  'R04_value','R04_L','R04_R','R04_flag','R07_value','R07_L','R07_R','R07_flag',
  'R09_value','R09_L','R09_R','R09_flag','R12_value','R12_L','R12_R','R12_flag',
  'B01_value','B01_L','B01_R','B01_flag','B02_value','B02_L','B02_R','B02_flag',
  'B03_value','B03_L','B03_R','B03_flag','E01_value','E01_L','E01_R','E01_flag',
  'E02_value','E02_L','E02_R','E02_flag','E03_value','E03_L','E03_R','E03_flag',
  'E05_value','E05_L','E05_R','E05_flag','S01_value','S01_L','S01_R','S01_flag',
  'S02_value','S02_L','S02_R','S02_flag','S03_value','S03_L','S03_R','S03_flag',
  'S07_value','S07_L','S07_R','S07_flag','S08_value','S08_L','S08_R','S08_flag',
  'S13_value','S13_L','S13_R','S13_flag','S14_value','S14_L','S14_R','S14_flag',
  'P01_value','P01_L','P01_R','P01_flag','P02_value','P02_L','P02_R','P02_flag',
  'N01_value','N01_L','N01_R','N01_flag','N02_value','N02_L','N02_R','N02_flag'
];

// "Emotions" tab: one row per assessment per procedure. Linked to Results by submitted_at.
const EMOTION_HEADERS = [
  'submitted_at','M03_timestamp','participant_name','phase','phase_label','n_samples',
  'neutral_pct','happy_pct','sad_pct','angry_pct','fearful_pct','disgusted_pct','surprised_pct',
  'dominant','dominant_pct'
];
const PHASE_LABELS = {
  P0: 'Before start', P1: 'Rest', P2: 'Brow raise', P3: 'Gentle eye closure', P4: 'Tight eye closure',
  P5: 'Smile (teeth)', P6: 'Pucker', P7: 'Snarl', P8: 'Natural smile', P9: 'Rest (end)'
};

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
    const row = HEADERS.map(function (h) { return data[h] !== undefined ? data[h] : ''; });
    sheet.appendRow(row);
    // Detail tab. Never allowed to break the main row above.
    try { writeEmotions_(ss, data); } catch (detailErr) { console.warn('Emotions tab: ' + detailErr); }
    return ContentService.createTextOutput(JSON.stringify({ ok: true }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function writeEmotions_(ss, data) {
  const phases = Array.isArray(data.emotion_phases) ? data.emotion_phases : [];
  if (!phases.length) return;
  const rows = phases.map(function (p) {
    return EMOTION_HEADERS.map(function (h) {
      if (h === 'submitted_at' || h === 'M03_timestamp' || h === 'participant_name') return v_(data[h]);
      if (h === 'phase_label') return PHASE_LABELS[p.phase] || '';
      return v_(p[h]);
    });
  });
  appendBlock_(ss, EMOTION_SHEET, EMOTION_HEADERS, rows, 3);
}

/** Append many rows at once to a tab (created at the END if missing). First `textCols` columns are stored as plain text. */
function appendBlock_(ss, name, headers, rows, textCols) {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name, ss.getNumSheets());
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
      sh.setFrozenRows(1);
    }
    const start = sh.getLastRow() + 1;
    if (textCols) sh.getRange(start, 1, rows.length, textCols).setNumberFormat('@');
    sh.getRange(start, 1, rows.length, headers.length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
}

function v_(x) { return (x === null || x === undefined) ? '' : x; }
