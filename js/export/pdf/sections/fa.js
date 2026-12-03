/** PDF section 4: Facial Asymmetry. */
import { P, statusCell } from '../doc.js';
import { chartPng } from '../charts.js';
import { fx } from '../../../util/format.js';
import { talkingPoints } from '../../../interpret/talkingPoints.js';
import { faThresholdText } from '../../../ui/panelFA.js';

const flagStatus = f => (f === 'sig' ? 'flagged' : f === 'border' ? 'borderline' : 'within');

/** 4. Facial Asymmetry. */
export async function faSection(doc, { cs, C }) {
  const r = cs.selected.FA, d = r.data, c = d.composites;
  doc.h1('3. Facial Asymmetry');
  doc.h2('3.1 Method');
  doc.para('The SMILE-FA app guides the person through a fixed protocol (P1 rest, P2 brow raise, P3 gentle and P4 tight eye closure, P5 smile showing teeth, P6 pucker, P7 snarl, P8 natural smile, P9 rest) while MediaPipe face landmarks are tracked. Each movement is compared between the patient\u2019s left and right side as a symmetry ratio (weaker over stronger). Composite indices map to FAST and CPSS facial droop, and analogues of NIHSS item 4 and the Sunnybrook grading are reported. Thresholds are provisional (' + (r.thresholdsVersion || 'thr-prov-0.1') + ').');
  doc.h2('3.2 Results');
  doc.table('FA composites (C01-C12, Q17)', ['Item', 'Value', 'Item', 'Value'], [
    ['C01 Upper face index (UFAI)', fx(c.UFAI, 0), 'C02 Lower face index (LFAI)', fx(c.LFAI, 0)],
    ['C03 SMILE-FAI', fx(c.FAI, 0) + ` (bands ${C.faRef.bands.border}/${C.faRef.bands.sig})`, 'C04 Lower/upper ratio', fx(c.lowerUpperRatio, 2)],
    ['C05 Pattern', (c.pattern || '\u2014').replace(/_/g, ' '), 'C06 Affected side (patient)', c.affectedSide || '\u2014'],
    ['C08 NIHSS-4 analogue', c.nihss4 === null ? '\u2014' : `${c.nihss4} / 3`, 'C09 CPSS face', c.cpss ? (c.cpss === 'abnormal' ? 'Asymmetry indicated' : 'No asymmetry indicated') : '\u2014'],
    ['C10 Baseline z', fx(c.baselineZ, 1), 'C11 Indicator', statusCell(r.status, C.rules)],
    ['C12 Flags', c.flags.join(', ') || 'none', 'Q17 Quality', d.q17 === null ? '\u2014' : `${Math.round(d.q17)}/100`],
    ['C07 Sunnybrook analogue', d.sunnybrook === null ? 'not captured' : fx(d.sunnybrook, 0), 'App version', r.appVersion || 'not recorded']
  ], { columnStyles: { 0: { fontStyle: 'bold', cellWidth: 46 }, 2: { fontStyle: 'bold', cellWidth: 46 } } });
  const img = await chartPng('FA', r, C, 900, 360);
  doc.figure(img, doc.CW, doc.CW * 360 / 900,
    'Movement symmetry by procedure. Bars show each side as % of the stronger side (patient\u2019s LEFT cyan, RIGHT orange). Dashed lines are the provisional borderline (amber) and significant (red) thresholds; outlined bars and triangles mark the source app\u2019s own flag on the weaker side.');
  if (d.phaseEmotion) {
    doc.figure(await chartPng('FAE', r, C, 900, 330), doc.CW, doc.CW * 330 / 900,
      'Expression profile by procedure: mean probability of each of seven expression categories during each procedure (100% stacked). Expression categories are not felt emotion, and facial weakness can bias them; they are shown for context and compliance and never feed the asymmetry score.');
  } else doc.para('Expression data not captured for this record (tests before the SMILE-FA Emotions update).', { pt: 8.5, color: P.grey });
  doc.table('All FA metrics', ['ID', 'Metric', 'L', 'R', 'Value', 'Unit', 'Border', 'Sig', 'App flag'], C.faRef.metrics.map(m => {
    const v = d.metrics[m.id] || {}; const t = faThresholdText(m.id, C.faThr);
    return [m.id, m.name, fx(v.L, m.dp), fx(v.R, m.dp), fx(v.value, m.dp), m.unit, t.border || '\u2014', t.sig || '\u2014', { content: v.flag || '\u2014', styles: { textColor: flagStatus(v.flag) === 'within' ? P.text : flagStatus(v.flag) === 'flagged' ? P.red : P.amber, fontStyle: v.flag && v.flag !== 'none' ? 'bold' : 'normal' } }];
  }), { fontSize: 7.6, columnStyles: { 1: { cellWidth: 52 }, 2: { textColor: P.cyan }, 3: { textColor: P.orange } } });
  if (d.phaseEmotion) {
    doc.h2('3.3 Expression profile per phase');
    const keys = C.faRef.emotionOrder;
    doc.table('Mean expression probability per phase (%)', ['Phase', ...keys], Object.entries(d.phaseEmotion).map(([ph, e]) => [ph, ...keys.map(k => (e[k] === null || e[k] === undefined ? '\u2014' : Math.round(e[k] * 100)))]), { fontSize: 7.8 });
    if (d.phaseCompliance) doc.para('Phase compliance: ' + Object.entries(d.phaseCompliance).map(([k, v]) => `${k} ${v === true ? 'yes' : v === false ? 'no' : String(v).replace(/_/g, ' ')}`).join(', '));
  }
  doc.h2('3.4 Interpretation notes');
  doc.bullets(talkingPoints(r, C));
  doc.para('Pattern guide: a central (upper motor neuron) pattern typically shows lower-face weakness with relative forehead sparing (lower/upper ratio above 2.0 and a symmetric brow raise). A peripheral pattern affects upper and lower face on the same side. These are screening patterns, not a diagnosis.', { pt: 8.5, color: P.grey });
  doc.h2('3.5 Confounders and symptom onset');
  doc.para(`Confounders (M11): ${d.confounders.length ? d.confounders.join(', ') : 'none recorded'}. Symptom onset (M10): ${d.symptomOnset || 'not recorded'}.`);
  if (d.symptomOnset === 'sudden_now') doc.box('Symptom onset recorded as sudden / now. If symptoms are sudden, call 995.');
}
