/**
 * Pronator Drift — Google Apps Script (results sink).
 * Writes participant intake details + every data-dictionary metric.
 * Deploy as Web App: Execute as "Me", Access "Anyone".
 *
 * v2 (SMILE-CombinedReport PD-1): ALSO writes both arms' time series to a separate
 * tab "TimeSeries" (one row per arm per 0.2 s). The "Results" tab and its columns
 * are unchanged.
 */
const SPREADSHEET_ID = "1OOmyyNWHg40keKS8rl8SQt7aQxwX14MdXsYQGiEVStQ";
const SHEET_NAME = "Results";
const SERIES_SHEET = "TimeSeries";

// "TimeSeries" tab. Linked to Results by Assessment ID.
const SERIES_HEADERS = [
  "Assessment ID", "Participant Name", "Test Date/Time", "Arm", "Time (s)",
  "Wrist Drift (norm)", "Palm Rotation (deg)", "Elbow Flexion (deg)", "Arm-to-Torso (deg)",
  "Finger Curl", "Finger Spread", "Wrist Tremor Amp", "Elbow Drift (norm)", "Stability"
];
// Payload column name → position in SERIES_HEADERS (after the 5 identity columns).
const SERIES_KEYS = [
  "wrist_drift", "palm_rotation_deg", "elbow_flexion_deg", "arm_to_torso_deg",
  "finger_curl", "finger_spread", "wrist_tremor_amp", "elbow_drift", "stability"
];

function doPost(e) {
  try {
    var data = (e && e.postData && e.postData.contents)
      ? JSON.parse(e.postData.contents)
      : (e && e.parameter && e.parameter.data ? JSON.parse(e.parameter.data) : {});
    var sheet = getOrCreateSheet_();
    ensureHeaders_(sheet);
    sheet.appendRow(buildRow_(data));
    // Detail tab. Never allowed to break the main row above.
    try { writeSeries_(data); } catch (detailErr) { console.warn("TimeSeries tab: " + detailErr); }
    return json_({ success: true });
  } catch (err) {
    return json_({ success: false, error: String(err) });
  }
}

function doGet() { return json_({ status: "Pronator Drift API running" }); }

/** Run this once from the editor to write/refresh the bold header row. */
function setupHeaders() {
  var sheet = getOrCreateSheet_();
  var h = HEADERS_();
  sheet.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight("bold");
  sheet.setFrozenRows(1);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function getOrCreateSheet_() {
  var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  return ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
}

/**
 * The complete header row. Order MUST match buildRow_() below and the payload
 * emitted by src/integrations/sheetsExport.ts.
 */
function HEADERS_() {
  return [
    // Participant intake
    "Participant Name", "Gender", "Age", "Declaration Accepted", "Test Date/Time",
    // Session metadata
    "Exported At", "Assessment ID", "Started At", "Completed At", "Duration (s)",
    "Device", "Overall Classification", "Assessed Arm",
    // Quality metrics
    "Quality", "Valid Frame %", "Avg Pose Confidence",
    "Avg Left Hand Confidence", "Avg Right Hand Confidence", "Camera Stability",
    "Primary Failure Reason",
    // Analysis / reliability metadata
    "Delivered Frames", "Dropped Frames", "Effective FPS", "Frame Rate Below Min",
    "Recording Status", "Tremor Freq Bandwidth Limited", "Used Pose-Only Path",
    // LEFT arm metrics
    "Left Max Drift (norm)", "Left Drift Onset (s)", "Left Drift Duration (ms)",
    "Left Sustained Drift", "Left Elbow Drift (norm)", "Left Baseline Wrist Height",
    "Left Pronation (deg)", "Left Possible Pronation", "Left Supination→Pronation Trend",
    "Left Elbow Flexion Change (deg)", "Left Arm-to-Torso Change (deg)",
    "Left Wrist Tremor Amp", "Left Fingertip Tremor Amp", "Left Tremor Freq (Hz)",
    "Left Stability", "Left Finger Curl Change", "Left Finger Spread Change",
    "Left Wrist Tremor SD", "Left Stability Mean", "Left Confidence",
    // RIGHT arm metrics
    "Right Max Drift (norm)", "Right Drift Onset (s)", "Right Drift Duration (ms)",
    "Right Sustained Drift", "Right Elbow Drift (norm)", "Right Baseline Wrist Height",
    "Right Pronation (deg)", "Right Possible Pronation", "Right Supination→Pronation Trend",
    "Right Elbow Flexion Change (deg)", "Right Arm-to-Torso Change (deg)",
    "Right Wrist Tremor Amp", "Right Fingertip Tremor Amp", "Right Tremor Freq (Hz)",
    "Right Stability", "Right Finger Curl Change", "Right Finger Spread Change",
    "Right Wrist Tremor SD", "Right Stability Mean", "Right Confidence",
    // Reference-range comparison outcomes
    "Norm: Wrist Drift", "Norm: Palm Rotation", "Norm: Wrist Tremor Freq",
    "Any Indicator Outside Range"
  ];
}

function ensureHeaders_(sheet) {
  if (sheet.getRange(1, 1).getValue() === "") {
    var h = HEADERS_();
    sheet.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight("bold");
    sheet.setFrozenRows(1);
  }
}

/** Safe getter: returns "" for null/undefined so blanks stay blank. */
function v_(x) { return (x === null || x === undefined) ? "" : x; }

function buildRow_(d) {
  var L = d.left || {}, R = d.right || {};
  function armCols(A) {
    return [
      v_(A.maxDrift), v_(A.driftOnsetSeconds), v_(A.driftDurationMs),
      !!A.sustainedDrift, v_(A.elbowDriftMax), v_(A.baselineWristHeight),
      v_(A.pronationDegrees), !!A.possiblePronation, !!A.supinationToPronationTrend,
      v_(A.elbowFlexionChange), v_(A.armToTorsoChange),
      v_(A.wristTremorAmplitude), v_(A.fingertipTremorAmplitude), v_(A.tremorFrequency),
      v_(A.stability), v_(A.fingerCurlChange), v_(A.fingerSpreadChange),
      v_(A.wristTremorSd), v_(A.stabilityMean), v_(A.confidence)
    ];
  }
  return [
    // Participant intake
    v_(d.participantName), v_(d.participantGender), v_(d.participantAge),
    !!d.declarationAccepted, v_(d.testDateTime),
    // Session metadata
    v_(d.exportedAt) || new Date().toISOString(), v_(d.assessmentId),
    v_(d.startedAt), v_(d.completedAt), v_(d.durationSeconds),
    v_(d.deviceType), v_(d.overallClassification), v_(d.assessedArm),
    // Quality metrics
    v_(d.quality), v_(d.validFramePercentage), v_(d.avgPoseConfidence),
    v_(d.avgLeftHandConfidence), v_(d.avgRightHandConfidence), v_(d.cameraStability),
    v_(d.primaryFailureReason),
    // Analysis metadata
    v_(d.deliveredFrameCount), v_(d.droppedFrameCount), v_(d.effectiveFrameRate),
    !!d.frameRateBelowMinimum, v_(d.recordingStatus),
    !!d.dominantFrequencyBandwidthLimited, !!d.usedPoseOnlyPath
  ]
    .concat(armCols(L))
    .concat(armCols(R))
    .concat([
      // Reference-range comparison outcomes
      v_(d.normWristDrift), v_(d.normPalmRotation), v_(d.normWristTremorFreq),
      !!d.anyIndicatorOutsideRange
    ]);
}

/** PD-1: write both arms' time series to the "TimeSeries" tab. */
function writeSeries_(d) {
  var ts = d.timeSeries;
  if (!ts || !Array.isArray(ts.columns)) return;
  var idx = {};
  ts.columns.forEach(function (name, i) { idx[name] = i; });
  var rows = [];
  [["Left", ts.left], ["Right", ts.right]].forEach(function (pair) {
    var arm = pair[0], list = Array.isArray(pair[1]) ? pair[1] : [];
    list.forEach(function (r) {
      var out = [v_(d.assessmentId), v_(d.participantName), v_(d.testDateTime), arm, v_(r[idx["t_s"]])];
      SERIES_KEYS.forEach(function (k) { out.push(idx[k] === undefined ? "" : v_(r[idx[k]])); });
      rows.push(out);
    });
  });
  if (!rows.length) return;
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sh = ss.getSheetByName(SERIES_SHEET) || ss.insertSheet(SERIES_SHEET, ss.getNumSheets());
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, SERIES_HEADERS.length).setValues([SERIES_HEADERS]).setFontWeight("bold");
      sh.setFrozenRows(1);
    }
    var start = sh.getLastRow() + 1;
    sh.getRange(start, 1, rows.length, 3).setNumberFormat("@"); // keep ID, name, timestamp as text
    sh.getRange(start, 1, rows.length, SERIES_HEADERS.length).setValues(rows);
  } finally {
    lock.releaseLock();
  }
}
