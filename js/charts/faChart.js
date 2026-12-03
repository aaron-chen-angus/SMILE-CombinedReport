/** FA "Movement symmetry by procedure + expression" chart (spec 7.3). Uses the source app's own flags. */
import { baseOptions, axis, ChartLib, hatch } from './theme.js';

/**
 * Pure: per-procedure L/R "% of stronger side" rows.
 * @param {object} fa FAData @param {object} faRef fa-metrics.json
 * @returns {{id:string,label:string,L:number|null,R:number|null,pctL:number|null,pctR:number|null,ratio:number|null,flag:string,border:number|null,sig:number|null,unit:string,weak:'L'|'R'|null,metric:string,ratioMetric:string}[]}
 */
export function faProcedureRows(fa, faRef) {
  const procs = [...faRef.procedures];
  if (fa.phaseEmotion && fa.phaseEmotion.P8) procs.push({ id: 'P8', label: 'P8 Natural smile', metric: null, ratioMetric: null, unit: '', border: null, sig: null });
  return procs.map(p => {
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

/**
 * Create the FA chart.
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
  const missing = rows.map(r => (r.pctL === null && r.id !== 'P8' ? 8 : null));
  const emo = !!fa.phaseEmotion;
  const datasets = [
    { label: "Patient's LEFT", data: rows.map(r => r.pctL), backgroundColor: t.leftFill, borderColor: outline('L'), borderWidth: width('L'), yAxisID: 'y', stack: 'L', order: 1 },
    { label: "Patient's RIGHT", data: rows.map(r => r.pctR), backgroundColor: t.rightFill, borderColor: outline('R'), borderWidth: width('R'), yAxisID: 'y', stack: 'R', order: 1 },
    { label: 'Not performed / below floor', data: missing, backgroundColor: hatch(t), borderColor: t.grey, borderWidth: 1, yAxisID: 'y', stack: 'M', grouped: false, order: 2 }
  ];
  if (emo) {
    for (const ec of C.faRef.emotionClasses) {
      datasets.push({
        label: ec.label, data: rows.map(r => { const e = fa.phaseEmotion[r.id]; return e && e[ec.key] !== null && e[ec.key] !== undefined ? e[ec.key] * 100 : null; }),
        backgroundColor: t.emotion[ec.key], yAxisID: 'y2', stack: 'emo', grouped: false, barPercentage: 0.55, order: 3
      });
    }
  }
  const ann = {};
  rows.forEach((r, i) => {
    if (r.border) ann[`b${i}`] = { type: 'line', xMin: i - 0.45, xMax: i + 0.45, yMin: r.border, yMax: r.border, yScaleID: 'y', borderColor: t.yellow, borderWidth: 1.5, borderDash: [5, 4] };
    if (r.sig) ann[`s${i}`] = { type: 'line', xMin: i - 0.45, xMax: i + 0.45, yMin: r.sig, yMax: r.sig, yScaleID: 'y', borderColor: t.red, borderWidth: 1.5, borderDash: [5, 4] };
    if (r.weak && r.flag !== 'none') ann[`m${i}`] = { type: 'label', xValue: i + (r.weak === 'L' ? -0.2 : 0.2), yValue: 109, yScaleID: 'y', content: '\u25B2', color: flagCol(r.flag), font: { size: 13 } };
  });
  const o = baseOptions(t, opt.static);
  o.plugins.annotation = { annotations: ann, clip: false };
  o.plugins.legend.labels.filter = (item) => emo || item.datasetIndex < 3;
  o.plugins.tooltip.callbacks = {
    title: items => labels[items[0].dataIndex],
    label: item => {
      const r = rows[item.dataIndex];
      if (item.dataset.yAxisID === 'y2') return `${item.dataset.label}: ${Math.round(item.raw)}%`;
      if (item.datasetIndex === 2) return 'Not performed / below movement floor' + (r.ratio !== null ? ` (ratio ${r.ratio.toFixed(2)})` : '');
      const side = item.datasetIndex === 0 ? 'L' : 'R';
      const raw = side === 'L' ? r.L : r.R;
      return `${item.dataset.label}: ${Math.round(item.raw)}% of stronger side (raw ${raw === null ? '\u2014' : raw.toFixed(1)} ${r.unit})`;
    },
    afterBody: items => {
      const r = rows[items[0].dataIndex];
      if (items[0].dataset.yAxisID === 'y2' || !r.ratioMetric) return [];
      const meta = C.faRef.metrics.find(m => m.id === r.ratioMetric);
      return [`${r.ratioMetric} ratio ${r.ratio === null ? '\u2014' : r.ratio.toFixed(2)} \u00b7 app flag: ${r.flag}`, meta ? meta.meaning : ''];
    }
  };
  // Chart.js lays stacked axes out bottom-up in definition order, so y2 (expression) is defined first to sit below.
  o.scales = {};
  if (emo) o.scales.y2 = axis(t, { stack: 'fa', stackWeight: 1, stacked: true, min: 0, max: 100, offset: true, title: { text: 'Expression %' }, ticks: { color: t.muted, stepSize: 50 } });
  Object.assign(o.scales, {
    x: axis(t, { stacked: false, ticks: { color: t.text, font: { family: t.font, size: 10 }, maxRotation: 0, autoSkip: false, callback: (v, i) => labels[i].split(' ').length > 2 ? [labels[i].split(' ').slice(0, 2).join(' '), labels[i].split(' ').slice(2).join(' ')] : labels[i] } }),
    y: axis(t, { stack: 'fa', stackWeight: emo ? 3 : 1, min: 0, max: 115, offset: true, title: { text: '% of stronger side' }, ticks: { color: t.muted, stepSize: 25, callback: v => (v <= 100 ? v : '') } })
  });
  return new Chart(canvas, { type: 'bar', data: { labels, datasets }, options: o });
}
