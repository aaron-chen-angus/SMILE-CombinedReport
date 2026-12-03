/** PDF section 7: Pronator Drift. */
import { P, statusCell } from '../doc.js';
import { chartPng } from '../charts.js';
import { fx } from '../../../util/format.js';
import { PD_ARM_FIELDS } from '../../../data/adapters/pd.js';
import { talkingPoints } from '../../../interpret/talkingPoints.js';

const yn = v => (v === true ? 'yes' : v === false ? 'no' : '\u2014');

/** 7. Pronator drift. */
export async function pdSection(doc, { cs, C }) {
  const r = cs.selected.PD, d = r.data, N = C.pdNorms;
  doc.h1('6. Pronator Drift');
  doc.h2('6.1 Method');
  doc.para('The person holds both arms extended forward, palms up, with eyes closed, for about 30 seconds while pose and hand landmarks are tracked by the camera. Downward wrist drift (normalised to arm length), palm rotation toward pronation, elbow flexion, arm-to-torso angle, finger curl and tremor are measured per arm and compared with prototype reference ranges.');
  doc.h2('6.2 Results');
  doc.figure(await chartPng('PD', r, C, 900, d.series ? 470 : 330), doc.CW, doc.CW * (d.series ? 470 : 330) / 900,
    d.series ? 'Arm hold over time (patient\u2019s LEFT arm cyan, RIGHT arm orange). Top: wrist drift (% arm length; green band = prototype context 0-3%). Middle: palm rotation change (+ = toward pronation; band 0-15 degrees). Bottom: elbow flexion change (negative = bending). Dashed lines mark drift onset.'
      : 'Time-series not captured for this record (pre-v-next app version). Maximum values per arm; green boxes show prototype context ranges where defined.');
  doc.table('Per-arm fields (all 20)', ['Field', 'Patient L', 'Patient R'], Object.entries(PD_ARM_FIELDS).map(([k, [lab, type]]) => [lab, type === 'b' ? yn(d.arms.left[k]) : fx(d.arms.left[k], 3), type === 'b' ? yn(d.arms.right[k]) : fx(d.arms.right[k], 3)]),
    { fontSize: 7.8, columnStyles: { 1: { textColor: P.cyan }, 2: { textColor: P.orange } } });
  const nl = v => N.normLabels[v] || v || '\u2014';
  doc.table('Reference comparisons (prototype seed, pending clinical validation)', ['Indicator', 'Reference', 'Result'], [
    ['Wrist drift', `${N.wristDrift.lo}-${N.wristDrift.hi} (normalised)`, nl(d.norms.wristDrift)],
    ['Palm rotation', `${N.palmRotation.lo}-${N.palmRotation.hi} degrees`, nl(d.norms.palmRotation)],
    ['Wrist tremor frequency', `${N.tremorHz.lo}-${N.tremorHz.hi} Hz`, nl(d.norms.tremorFreq)],
    ['Any indicator outside range', '', yn(d.norms.anyOutside)]]);
  const q = d.qualityMetrics, a = d.analysis;
  doc.table('Quality and analysis metadata', ['Item', 'Value', 'Item', 'Value'], [
    ['Quality', d.quality || '\u2014', 'Valid frame %', fx(q.validFramePct, 0)],
    ['Avg pose confidence', fx(q.poseConf, 2), 'Camera stability', fx(q.cameraStability, 2)],
    ['Left / right hand conf.', `${fx(q.leftHandConf, 2)} / ${fx(q.rightHandConf, 2)}`, 'Failure reason', q.failureReason || 'none'],
    ['Effective FPS', fx(a.fps, 1), 'Below minimum FPS', yn(a.belowMin)],
    ['Delivered / dropped frames', `${a.delivered ?? '\u2014'} / ${a.dropped ?? '\u2014'}`, 'Pose-only path', yn(a.poseOnly)],
    ['Recording status', a.recordingStatus || '\u2014', 'Tremor bandwidth limited', yn(a.bwLimited)],
    ['Duration (s)', fx(d.durationS, 1), 'Device', d.device || '\u2014']
  ], { fontSize: 7.8, columnStyles: { 0: { fontStyle: 'bold' }, 2: { fontStyle: 'bold' } } });
  doc.h2('6.3 Classification rationale');
  doc.table('', ['Source app classification', 'Assessed arm', 'Status'], [[N.classificationLabels[d.classification] || d.classification || '\u2014', d.assessedArm || '\u2014', statusCell(r.status, C.rules)]]);
  doc.para(N.precedenceNote, { pt: 8.5 });
  doc.h2('6.4 Interpretation');
  doc.bullets(talkingPoints(r, C));
}
