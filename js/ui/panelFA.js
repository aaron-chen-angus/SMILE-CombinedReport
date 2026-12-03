/** Facial Asymmetry panel (spec 7.3). */
import { h, table } from '../util/dom.js';
import { fx } from '../util/format.js';
import { createFAChart, faProcedureRows } from '../charts/faChart.js';
import { createFAEmotionChart, emotionRows } from '../charts/faEmotionChart.js';
import { darkTheme } from '../charts/theme.js';
import { panelFrame, kpi, chartBox, track } from './panelCommon.js';

const EMO_CAPTION = "Expression categories are not felt emotion, and facial weakness can bias them. They are shown for context and compliance (e.g. 'happy' during smile) and never feed the asymmetry score.";

/**
 * Threshold text for a metric from the vendored FA thresholds.
 * @param {string} id @param {object} thr fa-thresholds.json
 * @returns {{border:string, sig:string}}
 */
export function faThresholdText(id, thr) {
  const key = Object.keys(thr.metrics).find(k => k.startsWith(id + '_'));
  const t = key ? thr.metrics[key] : {};
  const one = (v, b) => (v === undefined ? '' : `${b}${v}`);
  return {
    border: one(t.border_below, '<') || one(t.border_above, '>') || one(t.border, '\u2265') || '',
    sig: one(t.sig_below, '<') || one(t.sig_above, '>') || one(t.sig, '\u2265') || ''
  };
}

/**
 * Render the FA panel.
 * @param {object} cs CombinedCase @param {object} C bundle @param {{expanded:boolean,onExpand:Function}} ui
 * @returns {HTMLElement}
 */
export function renderFA(cs, C, ui) {
  const rec = cs.selected.FA, d = rec.data, c = d.composites, b = C.faRef.bands;
  const band = v => (v === null ? 'unable' : v >= b.sig ? 'flagged' : v >= b.border ? 'borderline' : 'within');
  const side = c.affectedSide === 'L' ? "Patient's LEFT" : c.affectedSide === 'R' ? "Patient's RIGHT" : c.affectedSide || '\u2014';
  const kpis = [
    kpi('SMILE-FAI', c.FAI === null ? null : `${Math.round(c.FAI)}/100`, { status: band(c.FAI), note: `bands ${b.border}/${b.sig}` }),
    kpi('Pattern', (c.pattern || '').replace(/_/g, ' ')),
    kpi('Affected side', side, { note: 'patient\u2019s anatomical side' }),
    kpi('NIHSS-4 analogue', c.nihss4 === null ? null : `${c.nihss4} / 3`, { note: 'CV-estimated' }),
    kpi('CPSS face', c.cpss ? (c.cpss === 'abnormal' ? 'Asymmetric' : 'Symmetric') : null, { note: c.cpss ? `app: ${c.cpss === 'abnormal' ? 'flagged' : 'not flagged'}` : '' }),
    kpi('Quality', d.q17 === null ? null : `${Math.round(d.q17)}/100`, { status: d.q17 !== null && d.q17 < C.rules.FA.unableQualityBelow ? 'unable' : '' })
  ];
  const rows = faProcedureRows(d, C.faRef);
  const alt = 'Movement symmetry by procedure. ' + rows.filter(r => r.pctL !== null).map(r => `${r.label}: left ${Math.round(r.pctL)}%, right ${Math.round(r.pctR)}%, flag ${r.flag}`).join('; ');
  const { box, canvas } = chartBox(ui.expanded ? 380 : 300, alt);
  const emo = emotionRows(d, C.faRef);
  const emoAlt = 'Expression profile by procedure: ' + emo.map(r => `${r.label} mostly ${r.dominant}`).join('; ');
  const eb = emo.length ? chartBox(ui.expanded ? 320 : 260, emoAlt) : null;
  const body = [
    d.symptomOnset === 'sudden_now' ? h('div', { class: 'alert995', role: 'alert' }, 'Symptom onset recorded as sudden / now. If symptoms are sudden, call 995.') : null,
    h('div', { class: 'legend' }, h('span', null, h('i', { style: { border: `2px dashed ${darkTheme.yellow}` } }), 'borderline line'), h('span', null, h('i', { style: { border: `2px dashed ${darkTheme.red}` } }), 'significant line'), h('span', null, '\u25B2 app flag on weaker side')),
    box,
    h('h4', { class: 'head', style: { fontSize: '11px', color: 'var(--cyan)', margin: '14px 0 4px' } }, 'Expression profile by procedure'),
    eb ? eb.box : h('div', { class: 'note' }, 'Expression data not captured for this record. It appears for tests done after the SMILE-FA app update (Emotions tab).'),
    eb ? h('p', { class: 'caption' }, 'Dominant: ' + emo.map(r => `${r.id} ${r.dominant}`).join(' \u00b7 ') + '. ' + EMO_CAPTION) : null
  ];
  requestAnimationFrame(() => {
    try { track(createFAChart(canvas, rec, darkTheme, C)); } catch (e) { box.replaceWith(h('div', { class: 'warnbar' }, 'Chart unavailable: ' + e.message)); }
    if (eb) { try { track(createFAEmotionChart(eb.canvas, rec, darkTheme, C)); } catch (e) { eb.box.replaceWith(h('div', { class: 'warnbar' }, 'Chart unavailable: ' + e.message)); } }
  });
  const detail = () => {
    const metaRows = C.faRef.metrics.map(m => {
      const v = d.metrics[m.id] || {}; const t = faThresholdText(m.id, C.faThr);
      return [m.id, m.name, fx(v.L, m.dp), fx(v.R, m.dp), fx(v.value, m.dp), m.unit, t.border || '\u2014', t.sig || '\u2014', h('span', { class: `stat ${v.flag === 'sig' ? 'flagged' : v.flag === 'border' ? 'borderline' : 'within'}` }, v.flag || '\u2014')];
    });
    return [
      h('h3', { style: { fontSize: '12px', color: 'var(--cyan)', margin: '12px 0 6px' } }, 'All metrics'),
      h('div', { class: 'tablewrap' }, table(['ID', 'Metric', 'L', 'R', 'Value', 'Unit', 'Border', 'Sig', 'App flag'], metaRows)),
      h('p', null, h('strong', null, 'Flags (C12): '), c.flags.length ? c.flags.join(', ') : 'none'),
      h('p', null, h('strong', null, 'Confounders (M11): '), d.confounders.length ? d.confounders.join(', ') : 'none recorded'),
      h('p', null, h('strong', null, 'Symptom onset (M10): '), d.symptomOnset || 'not recorded', d.sunnybrook !== null ? ` \u00b7 Sunnybrook analogue (C07): ${d.sunnybrook}` : ''),
      d.phaseCompliance ? h('p', null, h('strong', null, 'Phase compliance: '), Object.entries(d.phaseCompliance).map(([k, v]) => `${k} ${v === true ? '\u2713' : v === false ? '\u2717' : String(v).replace(/_/g, ' ')}`).join(' \u00b7 ')) : null
    ];
  };
  return panelFrame({ test: 'FA', title: 'Facial Asymmetry', rec, cs, C, kpis, body, detail, expanded: ui.expanded, onExpand: ui.onExpand });
}
