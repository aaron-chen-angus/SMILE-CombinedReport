/** Pupillary Light Reflex panel (spec 7.5). Context values are never thresholds and never "abnormal". */
import { h, table } from '../util/dom.js';
import { fx } from '../util/format.js';
import { createPLRChart, hasTraces } from '../charts/plrChart.js';
import { darkTheme } from '../charts/theme.js';
import { panelFrame, kpi, chartBox, track } from './panelCommon.js';

/**
 * Per-eye indicator rows with context marking. Pure.
 * @param {object} plr PLRData @param {object} ctx plr-context.json
 * @returns {{key:string,label:string,unit:string,why:string,context:string,L:any,R:any,delta:number|null,dp:number}[]}
 */
export function plrRows(plr, ctx) {
  return ctx.indicators.map(ind => {
    const L = plr.eyes.left[ind.key], R = plr.eyes.right[ind.key];
    const delta = typeof L === 'number' && typeof R === 'number' ? Math.abs(L - R) : null;
    return { key: ind.key, label: ind.label, unit: ind.unit, why: ind.why, context: ind.contextText, L, R, delta, dp: ind.dp };
  });
}

function cellVal(v, dp) { return typeof v === 'boolean' ? (v ? '\u2713' : '\u2717') : v === null || v === undefined ? '\u2014' : fx(v, dp); }

/**
 * Render the PLR panel.
 * @param {object} cs @param {object} C @param {{expanded:boolean,onExpand:Function}} ui
 * @returns {HTMLElement}
 */
export function renderPLR(cs, C, ui) {
  const rec = cs.selected.PLR, d = rec.data, ctx = C.plrCtx, e = d.eyes;
  const aniso = d.anisocoriaMm;
  const anisoCtx = aniso === null ? '' : aniso <= ctx.anisocoria.commonMm ? 'commonly seen' : aniso <= ctx.anisocoria.mostHealthyMm ? 'seen in most healthy people' : 'outside context range';
  const rel = v => (v === true ? '\u2713' : v === false ? '\u2717' : '\u2014');
  const kpis = [
    kpi('Indicator', d.indicator || null, { status: rec.status }),
    kpi('Asymmetry score', d.asymmetryScore === null ? null : `${d.asymmetryScore.toFixed(1)} / ${d.asymmetryThreshold ?? '\u2014'}`, { note: 'threshold unvalidated' }),
    kpi('Anisocoria', aniso === null ? null : `${aniso.toFixed(1)} mm`, { note: anisoCtx, status: aniso !== null && aniso > ctx.anisocoria.mostHealthyMm ? 'borderline' : '' }),
    kpi('\u0394%CON', d.deltaCon === null ? null : `${Math.round(d.deltaCon)}%`),
    kpi('Stimulus delivered', d.stimulusDelivered === null ? null : d.stimulusDelivered ? '\u2713 Yes' : '\u2717 No', { status: d.stimulusDelivered === false ? 'unable' : '' }),
    kpi('Reliability', d.unreliable === true ? 'Unreliable' : d.unreliable === false ? 'Reliable' : null, { status: d.unreliable ? 'unable' : '', note: `L ${rel(e.left.reliable)} \u00b7 R ${rel(e.right.reliable)}` })
  ];
  const rows = plrRows(d, ctx);
  const traces = hasTraces(d);
  const { box, canvas } = chartBox(traces ? 300 : 220, 'Pupil diameters: ' + rows.slice(0, 3).map(r => `${r.label} left ${cellVal(r.L, r.dp)} right ${cellVal(r.R, r.dp)}`).join('; '));
  requestAnimationFrame(() => { try { track(createPLRChart(canvas, rec, darkTheme, C)); } catch (er) { box.replaceWith(h('div', { class: 'warnbar' }, 'Chart unavailable: ' + er.message)); } });
  const ctxMark = r => {
    const ind = ctx.indicators.find(i => i.key === r.key);
    if (r.key === 'baselineMm' && r.delta !== null && r.delta > ctx.anisocoria.mostHealthyMm) return h('span', { class: 'stat borderline' }, '\u25B2 L/R difference outside context range');
    return r.context || (ind && ind.context.mean ? `~${ind.context.mean}` : '');
  };
  const body = [
    box,
    h('p', { class: 'caption' }, traces ? ctx.traceCaption : 'Time-series not captured for this record (pre-v-next app version). Showing baseline (MAX \u25C6) to minimum (MIN \u25BC) per eye; no curve is drawn. ' + ctx.traceCaption),
    h('div', { class: 'tablewrap', style: { maxHeight: 'none' } }, table(['Indicator', 'Unit', h('span', { class: 'L' }, 'Patient L'), h('span', { class: 'R' }, 'Patient R'), '\u0394', 'Context (not a threshold)'],
      rows.map(r => [h('span', { title: r.why }, r.label), r.unit, h('span', { class: 'L' }, cellVal(r.L, r.dp)), h('span', { class: 'R' }, cellVal(r.R, r.dp)), r.delta === null ? '\u2014' : fx(r.delta, r.dp), ctxMark(r)]))),
    h('details', null, h('summary', null, 'Neurology note'), h('p', { class: 'note' }, ctx.neurologyNote))
  ];
  const detail = () => [h('p', { class: 'note' }, ctx.asymmetryFormula), h('p', { class: 'note' }, ctx.anisocoria.text),
    d.protocol ? h('p', null, `Protocol: baseline ${d.protocol.baselineMs} ms \u00b7 stimulus ${d.protocol.stimulusMs} ms \u00b7 redilation ${d.protocol.redilationMs} ms \u00b7 eye order ${d.protocol.order || '\u2014'}`) : h('p', { class: 'muted' }, 'Protocol timing not captured for this record.')];
  return panelFrame({ test: 'PLR', title: 'Pupillary Light Reflex', rec, cs, C, kpis, body, detail, expanded: ui.expanded, onExpand: ui.onExpand });
}
