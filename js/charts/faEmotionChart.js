/** FA "Expression profile by procedure" — 100% stacked bars of the 7 expressions per procedure (spec 7.3 lower panel, drawn on its own). */
import { baseOptions, axis, ChartLib } from './theme.js';
import { wrapLabel } from './faChart.js';

const PHASE_LABELS = { P1: 'P1 Rest', P2: 'P2 Brow raise', P3: 'P3 Gentle eye closure', P4: 'P4 Tight eye closure', P5: 'P5 Smile (teeth)', P6: 'P6 Pucker', P7: 'P7 Snarl', P8: 'P8 Natural smile', P9: 'P9 Rest (end)' };

/**
 * Pure: per-procedure expression percentages in protocol order, normalised to 100%.
 * @param {object} fa FAData (phaseEmotion: {Pn:{neutral:0..1,...}})
 * @param {object} faRef fa-metrics.json
 * @returns {{id:string, label:string, pct:Record<string,number|null>, dominant:string|null, dominantPct:number|null, n:number|null}[]}
 */
export function emotionRows(fa, faRef) {
  const pe = fa.phaseEmotion || {};
  const ids = Object.keys(PHASE_LABELS).filter(id => pe[id]);
  return ids.map(id => {
    const e = pe[id];
    const keys = faRef.emotionOrder;
    const total = keys.reduce((a, k) => a + (e[k] || 0), 0);
    const pct = Object.fromEntries(keys.map(k => [k, e[k] === null || e[k] === undefined ? null : total > 0 ? (e[k] / total) * 100 : 0]));
    const d = fa.phaseDominant && fa.phaseDominant[id];
    let dominant = null, dominantPct = null;
    if (d && typeof d === 'object') {
      const [k, v] = Object.entries(d).sort((a, b) => (b[1] ?? 0) - (a[1] ?? 0))[0] || [];
      dominant = k || null; dominantPct = v ?? null;
    }
    if (!dominant) {
      const best = keys.reduce((a, k) => ((pct[k] ?? -1) > (pct[a] ?? -1) ? k : a), keys[0]);
      dominant = best; dominantPct = null;
    }
    return { id, label: PHASE_LABELS[id], pct, dominant, dominantPct, n: fa.phaseSamples ? fa.phaseSamples[id] ?? null : null };
  });
}

/**
 * Create the expression chart.
 * @param {HTMLCanvasElement} canvas @param {object} rec FA record @param {object} t theme @param {object} C config bundle @param {{static?:boolean}} [opt]
 * @returns {any}
 */
export function createFAEmotionChart(canvas, rec, t, C, opt = {}) {
  const Chart = ChartLib();
  const rows = emotionRows(rec.data, C.faRef);
  const labels = rows.map(r => r.label);
  const datasets = C.faRef.emotionClasses.map(ec => ({
    label: ec.label, data: rows.map(r => r.pct[ec.key]), backgroundColor: t.emotion[ec.key],
    borderColor: t.print ? '#ffffff' : '#050810', borderWidth: 0.5, stack: 'emo', barPercentage: 0.7
  }));
  const o = baseOptions(t, opt.static);
  o.plugins.legend.position = 'right';
  o.plugins.legend.labels.boxWidth = 10;
  o.plugins.tooltip.mode = 'index';
  o.plugins.tooltip.callbacks = {
    title: items => labels[items[0].dataIndex],
    label: item => (item.raw === null ? null : `${item.dataset.label}: ${Math.round(item.raw)}%`),
    footer: items => {
      const r = rows[items[0].dataIndex];
      return [`Dominant: ${r.dominant}${r.dominantPct !== null ? ` (${Math.round(r.dominantPct)}% of samples)` : ''}`, r.n ? `${r.n} samples` : ''];
    }
  };
  o.scales = {
    x: axis(t, { stacked: true, ticks: { color: t.text, font: { family: t.font, size: 10 }, maxRotation: 0, autoSkip: false, callback: (v, i) => wrapLabel(labels[i]) } }),
    y: axis(t, { stacked: true, min: 0, max: 100, title: { text: 'Expression % (mean probability)' }, ticks: { color: t.muted, stepSize: 25 } })
  };
  return new Chart(canvas, { type: 'bar', data: { labels, datasets }, options: o });
}
