/** Pronator Drift panel (spec 7.6). */
import { h, table } from '../util/dom.js';
import { fx } from '../util/format.js';
import { createPDChart, pdSeriesPanels } from '../charts/pdChart.js';
import { darkTheme } from '../charts/theme.js';
import { PD_ARM_FIELDS } from '../data/adapters/pd.js';
import { panelFrame, kpi, chartBox, track } from './panelCommon.js';

const yn = v => (v === true ? '\u2713' : v === false ? '\u2717' : '\u2014');

/**
 * Key markers list (spec 7.6). Pure.
 * @param {object} d PDData @param {object} N pd-norms.json
 * @returns {{label:string, L?:string, R?:string, text?:string}[]}
 */
export function pdMarkers(d, N) {
  const a = d.arms;
  const nl = v => N.normLabels[v] || v || '\u2014';
  return [
    { label: 'Sustained downward drift', L: yn(a.left.sustained), R: yn(a.right.sustained) },
    { label: 'Possible pronation', L: yn(a.left.possiblePronation), R: yn(a.right.possiblePronation) },
    { label: 'Supination \u2192 pronation trend', L: yn(a.left.supToProTrend), R: yn(a.right.supToProTrend) },
    { label: 'Elbow flexion change (\u00b0)', L: fx(a.left.elbowFlexChange, 1), R: fx(a.right.elbowFlexChange, 1) },
    { label: 'Finger curl change', L: fx(a.left.fingerCurl, 2), R: fx(a.right.fingerCurl, 2) },
    { label: `Wrist tremor amp / freq (${N.tremorHz.lo}\u2013${N.tremorHz.hi} Hz physiological)`, L: `${fx(a.left.wristTremorAmp, 2)} / ${fx(a.left.tremorHz, 1)} Hz`, R: `${fx(a.right.wristTremorAmp, 2)} / ${fx(a.right.tremorHz, 1)} Hz` },
    { label: 'Stability', L: fx(a.left.stability, 2), R: fx(a.right.stability, 2) },
    { label: 'Norm comparisons', text: `wrist drift ${nl(d.norms.wristDrift)} \u00b7 palm rotation ${nl(d.norms.palmRotation)} \u00b7 tremor freq ${nl(d.norms.tremorFreq)}` },
    { label: 'Frame-rate warning', text: d.analysis.belowMin === true ? `\u25B2 below minimum (${fx(d.analysis.fps, 1)} fps)` : d.analysis.belowMin === false ? `\u2713 ${fx(d.analysis.fps, 1)} fps` : '\u2014' },
    { label: 'Pose-only path', text: d.analysis.poseOnly === true ? '\u25B2 hand landmarks not used' : yn(d.analysis.poseOnly) }
  ];
}

/**
 * Render the PD panel.
 * @param {object} cs @param {object} C @param {{expanded:boolean,onExpand:Function}} ui
 * @returns {HTMLElement}
 */
export function renderPD(cs, C, ui) {
  const rec = cs.selected.PD, d = rec.data, N = C.pdNorms, a = d.arms;
  const pct = v => (v === null ? '\u2014' : `${(v * 100).toFixed(1)}%`);
  const kpis = [
    kpi('Classification', N.classificationLabels[d.classification] || d.classification, { status: rec.status }),
    kpi('Assessed arm', d.assessedArm || null),
    kpi('Max drift L / R', `${pct(a.left.maxDrift)} / ${pct(a.right.maxDrift)}`, { note: `context 0\u2013${N.wristDrift.hi * 100}% arm length` }),
    kpi('Pronation L / R', `${fx(a.left.pronationDeg, 1)}\u00b0 / ${fx(a.right.pronationDeg, 1)}\u00b0`, { note: `context 0\u2013${N.palmRotation.hi}\u00b0` }),
    kpi('Sustained drift L / R', `${yn(a.left.sustained)} / ${yn(a.right.sustained)}`),
    kpi('Quality', d.quality ? d.quality.replace(/_/g, ' ') : null, { status: C.rules.PD.unableQualities.includes(d.quality) ? 'unable' : '', note: d.qualityMetrics.validFramePct === null ? '' : `${Math.round(d.qualityMetrics.validFramePct)}% valid frames` })
  ];
  const panels = d.series ? pdSeriesPanels(d.series, N) : [];
  const alt = `Arm hold. Max drift left ${pct(a.left.maxDrift)}, right ${pct(a.right.maxDrift)}; pronation left ${fx(a.left.pronationDeg, 1)} right ${fx(a.right.pronationDeg, 1)} degrees.` +
    (panels.length ? ` Time series shown for: ${panels.map(p => p.label).join(', ')}.` : '');
  const { box, canvas } = chartBox(d.series ? 70 + panels.length * 85 : 250, alt);
  requestAnimationFrame(() => { try { track(createPDChart(canvas, rec, darkTheme, C)); } catch (e) { box.replaceWith(h('div', { class: 'warnbar' }, 'Chart unavailable: ' + e.message)); } });
  const mk = pdMarkers(d, N);
  const body = [
    box,
    h('p', { class: 'caption' }, d.series
      ? `Top to bottom: ${panels.map(p => p.label + (p.unit ? ` (${p.unit})` : '')).join('; ')}. Patient's LEFT arm blue, RIGHT arm orange. Green bands = prototype context ranges (drift 0\u20133%, palm 0\u201315\u00b0). Negative elbow flexion = elbow bending. Dashed lines mark drift onset. Gaps = no valid frames.`
      : 'Time-series not captured for this record (pre-v-next app version). Showing the maximum values per arm; green boxes show prototype context ranges where defined.'),
    h('div', { class: 'tablewrap', style: { maxHeight: 'none' } }, table(['Key marker', h('span', { class: 'L' }, 'Patient L'), h('span', { class: 'R' }, 'Patient R')],
      mk.map(m => (m.text !== undefined ? [m.label, h('span', { style: { gridColumn: 'span 2' } }, m.text), ''] : [m.label, h('span', { class: 'L' }, m.L), h('span', { class: 'R' }, m.R)]))))
  ];
  const detail = () => [h('h3', { style: { fontSize: '12px', color: 'var(--cyan)', margin: '12px 0 6px' } }, 'All per-arm fields'),
    h('div', { class: 'tablewrap' }, table(['Field', 'Patient L', 'Patient R'], Object.entries(PD_ARM_FIELDS).map(([k, [lab, type]]) => [lab, type === 'b' ? yn(a.left[k]) : fx(a.left[k], 3), type === 'b' ? yn(a.right[k]) : fx(a.right[k], 3)]))),
    h('p', { class: 'note' }, N.precedenceNote),
    h('p', null, `Frames delivered ${d.analysis.delivered ?? '\u2014'}, dropped ${d.analysis.dropped ?? '\u2014'} \u00b7 recording ${d.analysis.recordingStatus || '\u2014'} \u00b7 failure reason ${d.qualityMetrics.failureReason || 'none'}`)];
  return panelFrame({ test: 'PD', title: 'Pronator Drift', rec, cs, C, kpis, body, detail, expanded: ui.expanded, onExpand: ui.onExpand });
}
