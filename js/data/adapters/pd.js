/** Pronator Drift adapter: Results row -> CanonicalRecord (spec 2.4). Headers include the arrow character. */
import { prepare, mapTable, parseJSON, normGender, cell } from './common.js';
import { toNum } from '../../util/num.js';
import { toBool } from '../../util/bool.js';

/** Canonical arm field -> [source suffix after 'Left '/'Right ', type]. Used by the adapter and the technical manual. */
export const PD_ARM_FIELDS = {
  maxDrift: ['Max Drift (norm)', 'n'], onsetS: ['Drift Onset (s)', 'n'], durationMs: ['Drift Duration (ms)', 'n'],
  sustained: ['Sustained Drift', 'b'], elbowDrift: ['Elbow Drift (norm)', 'n'], baselineWristHeight: ['Baseline Wrist Height', 'n'],
  pronationDeg: ['Pronation (deg)', 'n'], possiblePronation: ['Possible Pronation', 'b'],
  supToProTrend: ['Supination\u2192Pronation Trend', 'b'], elbowFlexChange: ['Elbow Flexion Change (deg)', 'n'],
  armTorsoChange: ['Arm-to-Torso Change (deg)', 'n'], wristTremorAmp: ['Wrist Tremor Amp', 'n'],
  fingertipTremorAmp: ['Fingertip Tremor Amp', 'n'], tremorHz: ['Tremor Freq (Hz)', 'n'], stability: ['Stability', 'n'],
  fingerCurl: ['Finger Curl Change', 'n'], fingerSpread: ['Finger Spread Change', 'n'], wristTremorSd: ['Wrist Tremor SD', 'n'],
  stabilityMean: ['Stability Mean', 'n'], confidence: ['Confidence', 'n']
};

function arm(row, side) {
  const a = {};
  for (const [f, [suf, type]] of Object.entries(PD_ARM_FIELDS)) {
    const v = row[`${side} ${suf}`];
    a[f] = type === 'b' ? toBool(v) : toNum(v);
  }
  return a;
}

/**
 * Adapt the Pronator Drift table.
 * @param {{header:string[],rows:Record<string,string>[]}} table
 * @param {{cfg:object, aliasMap:Map, now:number}} ctx
 * @returns {{records:object[], exclusions:object[]}}
 */
export function adaptPD(table, ctx) {
  return mapTable(table, (row, index) => {
    const p = prepare({ test: 'PD', row, index, nameCol: 'Participant Name', tsCols: ['Test Date/Time', 'Started At', 'Exported At'], ctx });
    if (!p.record) return p;
    const r = p.record;
    const q = cell(row, 'Quality').toLowerCase();
    const s = parseJSON(row['Series JSON']);
    r.demographics = { age: toNum(row.Age) ?? undefined, gender: normGender(row.Gender) };
    r.quality = { label: q || 'Not recorded', score: toNum(row['Valid Frame %']) ?? undefined, reliable: q ? (q === 'good' || q === 'acceptable') : undefined };
    r.data = {
      classification: cell(row, 'Overall Classification'), assessedArm: cell(row, 'Assessed Arm').toLowerCase(),
      quality: q,
      qualityMetrics: {
        validFramePct: toNum(row['Valid Frame %']), poseConf: toNum(row['Avg Pose Confidence']),
        leftHandConf: toNum(row['Avg Left Hand Confidence']), rightHandConf: toNum(row['Avg Right Hand Confidence']),
        cameraStability: toNum(row['Camera Stability']), failureReason: cell(row, 'Primary Failure Reason')
      },
      analysis: {
        fps: toNum(row['Effective FPS']), belowMin: toBool(row['Frame Rate Below Min']), delivered: toNum(row['Delivered Frames']),
        dropped: toNum(row['Dropped Frames']), recordingStatus: cell(row, 'Recording Status'),
        poseOnly: toBool(row['Used Pose-Only Path']), bwLimited: toBool(row['Tremor Freq Bandwidth Limited'])
      },
      arms: { left: arm(row, 'Left'), right: arm(row, 'Right') },
      norms: {
        wristDrift: cell(row, 'Norm: Wrist Drift'), palmRotation: cell(row, 'Norm: Palm Rotation'),
        tremorFreq: cell(row, 'Norm: Wrist Tremor Freq'), anyOutside: toBool(row['Any Indicator Outside Range'])
      },
      durationS: toNum(row['Duration (s)']), startedAt: cell(row, 'Started At'), completedAt: cell(row, 'Completed At'),
      assessmentId: cell(row, 'Assessment ID'), device: cell(row, 'Device'),
      series: s && Array.isArray(s.t) ? s : null
    };
    return { record: r };
  });
}
