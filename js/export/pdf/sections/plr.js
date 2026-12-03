/** PDF section 6: Pupillary Light Reflex. */
import { P, statusCell } from '../doc.js';
import { chartPng } from '../charts.js';
import { fx } from '../../../util/format.js';
import { hasTraces } from '../../../charts/plrChart.js';
import { plrRows } from '../../../ui/panelPLR.js';
import { talkingPoints } from '../../../interpret/talkingPoints.js';

/** 6. PLR. */
export async function plrSection(doc, { cs, C }) {
  const r = cs.selected.PLR, d = r.data, ctx = C.plrCtx;
  doc.h1('5. Pupillary Light Reflex');
  doc.h2('5.1 Method');
  doc.para('The PLR Screener measures each eye in turn (dwell-and-switch): a baseline period, a light flash from the device, and a redilation period, while the pupil diameter is tracked from the camera. Constriction amplitude, latency and velocities are derived per eye. Eyes are measured sequentially; this is not a swinging-flashlight (RAPD) test.' + (d.protocol ? ` Protocol: baseline ${d.protocol.baselineMs} ms, stimulus ${d.protocol.stimulusMs} ms, redilation ${d.protocol.redilationMs} ms, order ${d.protocol.order || '\u2014'}.` : ''));
  doc.h2('5.2 Results');
  const traces = hasTraces(d);
  doc.figure(await chartPng('PLR', r, C, 900, traces ? 420 : 300), doc.CW, doc.CW * (traces ? 420 : 300) / 900,
    traces ? `Pupil diameter traces (patient\u2019s LEFT eye cyan, RIGHT eye orange). Shaded band: light on. Diamonds mark baseline (MAX), triangles the minimum (MIN), vertical lines the latency onset. Gaps are dropped frames. ${ctx.traceCaption}`
      : `Time-series not captured for this record (pre-v-next app version). Baseline (MAX) to minimum (MIN) diameter per eye; no curve is drawn. ${ctx.traceCaption}`);
  const cell = (v, dp) => (typeof v === 'boolean' ? (v ? 'yes' : 'no') : fx(v, dp));
  doc.table('Per-eye indicators (context values are not thresholds)', ['Indicator', 'Unit', 'Patient L', 'Patient R', 'Delta', 'Context'], plrRows(d, ctx).map(x => [x.label, x.unit, cell(x.L, x.dp), cell(x.R, x.dp), x.delta === null ? '\u2014' : fx(x.delta, x.dp),
    x.key === 'baselineMm' && x.delta !== null && x.delta > ctx.anisocoria.mostHealthyMm ? 'L/R difference outside context range' : x.context]),
  { columnStyles: { 2: { textColor: P.cyan }, 3: { textColor: P.orange }, 0: { cellWidth: 50 } } });
  doc.h2('5.3 Asymmetry computation');
  doc.table('', ['Quantity', 'Value'], [
    ['Delta %CON', fx(d.deltaCon, 1)], ['Delta ACV (mm/s)', fx(d.deltaACV, 2)],
    ['Asymmetry score (source app)', `${fx(d.asymmetryScore, 1)} vs threshold ${d.asymmetryThreshold ?? '\u2014'}`],
    ['Anisocoria |baseline L - R|', d.anisocoriaMm === null ? '\u2014' : `${d.anisocoriaMm.toFixed(1)} mm`],
    ['Indicator (source app)', d.indicator || '\u2014'], ['Status', statusCell(r.status, C.rules)]
  ], { columnStyles: { 0: { fontStyle: 'bold', cellWidth: 70 } } });
  doc.para(ctx.asymmetryFormula + ' ' + ctx.anisocoria.text, { pt: 8.5 });
  if (r.dashboardRule) doc.para(`Dashboard rule applied: ${r.statusReason}.`, { color: P.amber });
  doc.h2('5.4 Reliability and quality');
  doc.para(`Session: ${d.unreliable === true ? 'marked unreliable' : d.unreliable === false ? 'reliable' : 'not recorded'}. Stimulus delivered: ${d.stimulusDelivered === null ? 'not recorded' : d.stimulusDelivered ? 'yes' : 'no'}. Per-eye reliability: left ${cell(d.eyes.left.reliable)}, right ${cell(d.eyes.right.reliable)}.`);
  doc.h2('5.5 Interpretation');
  doc.bullets(talkingPoints(r, C));
  doc.para(ctx.neurologyNote, { pt: 8.5, color: P.grey });
}
