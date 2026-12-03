/** FA "Movement symmetry by procedure" chart (spec 7.3). Uses the source app's own flags. Expression is drawn by faEmotionChart.js. */
import { baseOptions, axis, ChartLib, hatch } from './theme.js';

/**
 * Pure: per-procedure L/R "% of stronger side" rows.
 * @param {object} fa FAData @param {object} faRef fa-metrics.json
 * @returns {{id:string,label:string,L:number|null,R:number|null,pctL:number|null,pctR:number|null,ratio:number|null,flag:string,border:number|null,sig:number|null,unit:string,weak:'L'|'R'|null,metric:string,ratioMetric:string}[]}
 */
export function faProcedureRows(fa, faRef) {
  return faRef.procedures.map(p => {
    const m = p.metric ? fa.metrics[p.metric] : null;
    const q = p.ratioMetric ? fa.metrics[p.ratioMetric] : null;
    const L = m ? m.L : null, R = m ? m.R : null;
    const mx = L !== null && R !== null ? Math.max(L, R) : null;
    const ok = mx !== null && mx > 0;
    return {
      id: p.id, label: p.label, metric: p.metric, ratioMetric: p.ratioMetric, unit: p.unit,
      L, R, pctL: ok ? (L / mx) * 100 : null, pctR: ok ? (R / mx) * 100 : null,
      ratio: q ? q.value : null, flag: q ? q.flag : 'none', border: p.border, sig: p.sig,
      weak: ok && L !== R ? (L < R ? 'L' : 'R') : null
    };
  });
}

/** Two-line tick labels for procedure names. @param {string} l @returns {string|string[]} */
export function wrapLabel(l) { const w = l.split(' '); return w.length > 2 ? [w.slice(0, 2).join(' '), w.slice(2).join(' ')] : l; }

/**
 * Create the FA symmetry chart.
 * @param {HTMLCanvasElement} canvas @param {object} rec FA record @param {object} t theme @param {object} C config bundle
 * @param {{static?:boolean}} [opt]
 * @returns {any} Chart instance
 */
export function createFAChart(canvas, rec, t, C, opt = {}) {
  const Chart = ChartLib();
  const fa = rec.data, rows = faProcedureRows(fa, C.faRef);
  const labels = rows.map(r => r.label);
  const flagCol = f => (f === 'sig' ? t.red : f === 'border' ? t.yellow : 'transparent');
  const outline = side => rows.map(r => (r.weak === side && r.flag !== 'none' ? flagCol(r.flag) : 'transparent'));
  const width = side => rows.map(r => (r.weak === side && r.flag !== 'none' ? 3 : 0));
  const missing = rows.map(r => (r.pctL === null ? 8 : null));
  const datasets = [
    { label: "Patient's LEFT", data: rows.map(r => r.pctL), backgroundColor: t.leftFill, borderColor: outline('L'), borderWidth: width('L'), stack: 'L' },
    { label: "Patient's RIGHT", data: rows.map(r => r.pctR), backgroundColor: t.rightFill, borderColor: outline('R'), borderWidth: width('R'), stack: 'R' },
    { label: 'Not performed / below floor', data: missing, backgroundColor: hatch(t), borderColor: t.grey, borderWidth: 1, stack: 'M', grouped: false }
  ];
  const ann = {};
  rows.forEach((r, i) => {
    if (r.border) ann[`b${i}`] = { type: 'line', xMin: i - 0.45, xMax: i + 0.45, yMin: r.border, yMax: r.border, borderColor: t.yellow, borderWidth: 1.5, borderDash: [5, 4] };
    if (r.sig) ann[`s${i}`] = { type: 'line', xMin: i - 0.45, xMax: i + 0.45, yMin: r.sig, yMax: r.sig, borderColor: t.red, borderWidth: 1.5, borderDash: [5, 4] };
    if (r.weak && r.flag !== 'none') ann[`m${i}`] = { type: 'label', xValue: i + (r.weak === 'L' ? -0.2 : 0.2), yValue: 109, content: '\u25B2', color: flagCol(r.flag), font: { size: 13 } };
  });
  const o = baseOptions(t, opt.static);
  o.plugins.annotation = { annotations: ann, clip: false };
  o.plugins.tooltip.callbacks = {
    title: items => labels[items[0].dataIndex],
    label: item => {
      const r = rows[item.dataIndex];
      if (item.datasetIndex === 2) return 'Not performed / below movement floor' + (r.ratio !== null ? ` (ratio ${r.ratio.toFixed(2)})` : '');
      const raw = item.datasetIndex === 0 ? r.L : r.R;
      return `${item.dataset.label}: ${Math.round(item.raw)}% of stronger side (raw ${raw === null ? '\u2014' : raw.toFixed(1)} ${r.unit})`;
    },
    afterBody: items => {
      const r = rows[items[0].dataIndex];
      if (!r.ratioMetric) return [];
      const meta = C.faRef.metrics.find(m => m.id === r.ratioMetric);
      return [`${r.ratioMetric} ratio ${r.ratio === null ? '\u2014' : r.ratio.toFixed(2)} \u00b7 app flag: ${r.flag}`, meta ? meta.meaning : ''];
    }
  };
  o.scales = {
    x: axis(t, { ticks: { color: t.text, font: { family: t.font, size: 10 }, maxRotation: 0, autoSkip: false, callback: (v, i) => wrapLabel(labels[i]) } }),
    y: axis(t, { min: 0, max: 115, title: { text: '% of stronger side' }, ticks: { color: t.muted, stepSize: 25, callback: v => (v <= 100 ? v : '') } })
  };
  return new Chart(canvas, { type: 'bar', data: { labels, datasets }, options: o });
}
