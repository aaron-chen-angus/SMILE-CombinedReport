/** Pronator drift "Arm hold over time" (patch PD-1) or grouped-bar fallback (spec 7.6). */
import { baseOptions, axis, ChartLib } from './theme.js';

/**
 * Fallback rows: max values per arm.
 * @param {object} pd PDData @param {object} norms pd-norms.json
 * @returns {{label:string, L:number|null, R:number|null, lo?:number, hi?:number}[]}
 */
export function pdFallbackRows(pd, norms) {
  const a = pd.arms, pct = v => (v === null ? null : v * 100);
  return [
    { label: 'Max wrist drift (% arm length)', L: pct(a.left.maxDrift), R: pct(a.right.maxDrift), lo: norms.wristDrift.lo * 100, hi: norms.wristDrift.hi * 100 },
    { label: 'Pronation (\u00b0)', L: a.left.pronationDeg, R: a.right.pronationDeg, lo: norms.palmRotation.lo, hi: norms.palmRotation.hi },
    { label: 'Elbow flexion change (\u00b0)', L: a.left.elbowFlexChange, R: a.right.elbowFlexChange },
    { label: 'Arm-to-torso change (\u00b0)', L: a.left.armTorsoChange, R: a.right.armTorsoChange },
    { label: 'Finger curl change', L: a.left.fingerCurl, R: a.right.fingerCurl }
  ];
}

/**
 * Create the PD chart.
 * @param {HTMLCanvasElement} canvas @param {object} rec PD record @param {object} t theme @param {object} C bundle @param {{static?:boolean}} [opt]
 * @returns {any}
 */
export function createPDChart(canvas, rec, t, C, opt = {}) {
  const Chart = ChartLib();
  const d = rec.data, o = baseOptions(t, opt.static), N = C.pdNorms;
  if (!d.series) {
    const rows = pdFallbackRows(d, N);
    const ann = {};
    rows.forEach((r, i) => { if (r.hi !== undefined) ann[`b${i}`] = { type: 'box', yMin: i - 0.42, yMax: i + 0.42, xMin: r.lo, xMax: r.hi, backgroundColor: t.band, borderColor: t.green, borderWidth: 1, borderDash: [3, 3] }; });
    o.indexAxis = 'y';
    o.plugins.annotation = { annotations: ann };
    o.scales = { x: axis(t, { title: { text: 'Value (units per row)' } }), y: axis(t, { ticks: { color: t.text, font: { family: t.font, size: 10 } } }) };
    return new Chart(canvas, {
      type: 'bar',
      data: { labels: rows.map(r => r.label), datasets: [
        { label: "Patient's LEFT arm", data: rows.map(r => r.L), backgroundColor: t.leftFill },
        { label: "Patient's RIGHT arm", data: rows.map(r => r.R), backgroundColor: t.rightFill }] },
      options: o
    });
  }
  const s = d.series, T = s.t;
  const panels = pdSeriesPanels(s, N);
  const series = (side, key, scale = 1) => T.map((x, i) => { const v = s[side] && s[side][key] ? s[side][key][i] : null; return { x, y: v === null || v === undefined ? null : v * scale }; });
  const ds = [], ann = {};
  panels.forEach((p, i) => {
    const axisId = `p${i}`;
    ds.push({ label: `LEFT ${p.label}`, data: series('L', p.key, p.scale), yAxisID: axisId, borderColor: t.left, backgroundColor: t.left, pointRadius: 0, borderWidth: 2, spanGaps: false, unit: p.unit, dp: p.dp });
    ds.push({ label: `RIGHT ${p.label}`, data: series('R', p.key, p.scale), yAxisID: axisId, borderColor: t.right, backgroundColor: t.right, pointRadius: 0, borderWidth: 2, spanGaps: false, unit: p.unit, dp: p.dp });
    if (p.band) ann[`band${i}`] = { type: 'box', yScaleID: axisId, yMin: p.band[0], yMax: p.band[1], backgroundColor: t.band, borderWidth: 0 };
  });
  const tMin = T[0], tMax = T[T.length - 1];
  for (const [side, col] of [['L', t.left], ['R', t.right]]) {
    const on = s.onset ? s.onset[side] : null;
    // Only draw onset when it lies on this time axis (guards against unit mismatches in older rows).
    if (on !== null && on !== undefined && on >= tMin && on <= tMax) ann[`on${side}`] = { type: 'line', xMin: on, xMax: on, borderColor: col, borderDash: [6, 4], borderWidth: 1.5, label: { display: true, content: `drift onset ${side}`, position: 'start', color: col, backgroundColor: 'transparent', font: { size: 9 } } };
  }
  o.plugins.tooltip.mode = 'nearest';
  o.plugins.tooltip.intersect = false;
  o.plugins.tooltip.callbacks = { label: item => (item.raw.y === null ? null : `${item.dataset.label}: ${item.raw.y.toFixed(item.dataset.dp)} ${item.dataset.unit} at ${item.raw.x.toFixed(1)} s`) };
  o.plugins.annotation = { annotations: ann };
  o.plugins.legend.labels.filter = item => item.datasetIndex < 2;
  o.plugins.legend.labels.generateLabels = () => [
    { text: "Patient's LEFT arm", fillStyle: t.left, strokeStyle: t.left, fontColor: t.text, datasetIndex: 0 },
    { text: "Patient's RIGHT arm", fillStyle: t.right, strokeStyle: t.right, fontColor: t.text, datasetIndex: 1 }];
  o.plugins.legend.onClick = () => {};
  // Stacked axes are laid out bottom-up in definition order, so define them in reverse: the first panel (drift) sits on top.
  o.scales = { x: axis(t, { type: 'linear', min: tMin, max: tMax, title: { text: 'Time (s)' } }) };
  for (let i = panels.length - 1; i >= 0; i--) {
    o.scales[`p${i}`] = axis(t, { stack: 'pd', stackWeight: 1, offset: true, title: { text: panels[i].axis }, ticks: { color: t.muted, font: { family: t.font, size: 9 }, maxTicksLimit: 4 } });
  }
  return new Chart(canvas, { type: 'line', data: { datasets: ds }, options: o });
}

/**
 * Pure: the configured time-series panels that have at least one value in either arm.
 * @param {object} series PD series {t, L{...}, R{...}} @param {object} N pd-norms.json
 * @returns {object[]}
 */
export function pdSeriesPanels(series, N) {
  const has = key => ['L', 'R'].some(a => series[a] && Array.isArray(series[a][key]) && series[a][key].some(v => v !== null && v !== undefined));
  return (N.seriesPanels || []).filter(p => has(p.key));
}
