/** PLR pupil diameter traces (patch PLR-1) or a labelled dumbbell fallback (spec 7.5). Never fabricates curves. */
import { baseOptions, axis, ChartLib } from './theme.js';

/**
 * Whether trace data exists for at least one eye.
 * @param {object} plr PLRData
 * @returns {boolean}
 */
export function hasTraces(plr) { return !!((plr.eyes.left.trace && plr.eyes.left.trace.length) || (plr.eyes.right.trace && plr.eyes.right.trace.length)); }

function points(trace) { return (trace || []).map(([x, y]) => ({ x, y: y === null || y === undefined ? null : y })); }

/**
 * Create the PLR chart (traces or fallback).
 * @param {HTMLCanvasElement} canvas @param {object} rec PLR record @param {object} t theme @param {object} C bundle @param {{static?:boolean}} [opt]
 * @returns {any}
 */
export function createPLRChart(canvas, rec, t, C, opt = {}) {
  const Chart = ChartLib();
  const d = rec.data, o = baseOptions(t, opt.static);
  if (!hasTraces(d)) {
    const eyes = [['L', "Patient's LEFT eye", d.eyes.left], ['R', "Patient's RIGHT eye", d.eyes.right]];
    o.indexAxis = 'y';
    o.plugins.legend.display = false;
    o.plugins.tooltip.callbacks = { label: i => { const e = eyes[i.dataIndex][2]; return `MAX ${e.baselineMm ?? '\u2014'} mm \u2192 MIN ${e.minMm ?? '\u2014'} mm \u00b7 %CON ${e.percentConstriction === null ? '\u2014' : Math.round(e.percentConstriction)}%`; } };
    const ann = {};
    eyes.forEach(([, , e], i) => {
      if (e.baselineMm !== null) ann[`mx${i}`] = { type: 'label', xValue: e.baselineMm, yValue: i, content: `\u25C6 ${e.baselineMm.toFixed(1)}`, color: t.text, xAdjust: 26, font: { size: 11 } };
      if (e.minMm !== null) ann[`mn${i}`] = { type: 'label', xValue: e.minMm, yValue: i, content: `\u25BC ${e.minMm.toFixed(1)}`, color: t.text, xAdjust: -26, font: { size: 11 } };
      if (e.percentConstriction !== null && e.baselineMm !== null && e.minMm !== null) ann[`pc${i}`] = { type: 'label', xValue: (e.baselineMm + e.minMm) / 2, yValue: i, yAdjust: -18, content: `%CON ${Math.round(e.percentConstriction)}%`, color: t.muted, font: { size: 10 } };
    });
    o.plugins.annotation = { annotations: ann, clip: false };
    const all = eyes.flatMap(([, , e]) => [e.baselineMm, e.minMm]).filter(v => v !== null);
    o.scales = {
      x: axis(t, { min: all.length ? Math.max(0, Math.floor(Math.min(...all) - 1)) : 0, max: all.length ? Math.ceil(Math.max(...all) + 1) : 10, title: { text: 'Pupil diameter (mm), MIN \u2192 MAX' } }),
      y: axis(t, { ticks: { color: t.text, font: { family: t.font, size: 11 } } })
    };
    return new Chart(canvas, {
      type: 'bar',
      data: { labels: eyes.map(e => e[1]), datasets: [{ data: eyes.map(([, , e]) => (e.minMm !== null && e.baselineMm !== null ? [e.minMm, e.baselineMm] : null)), backgroundColor: [t.leftFill, t.rightFill], borderRadius: 8, barPercentage: 0.35 }] },
      options: o
    });
  }
  const p = d.protocol || {};
  const ann = {};
  if (p.stimulusMs) ann.stim = { type: 'box', xMin: 0, xMax: p.stimulusMs, backgroundColor: t.stim, borderWidth: 0, label: { display: true, content: 'LIGHT ON', position: { x: 'center', y: 'start' }, color: t.yellow, font: { size: 10, family: t.head } } };
  const datasets = [];
  for (const [side, name, col, e] of [['L', "Patient's LEFT eye", t.left, d.eyes.left], ['R', "Patient's RIGHT eye", t.right, d.eyes.right]]) {
    if (!e.trace) continue;
    const pts = points(e.trace);
    datasets.push({ label: name, data: pts, borderColor: col, backgroundColor: col, borderWidth: 2, pointRadius: 0, spanGaps: false, tension: 0.2, showLine: true });
    const valid = pts.filter(q => q.y !== null);
    const min = valid.length ? valid.reduce((a, b) => (b.y < a.y ? b : a)) : null;
    const marks = [];
    if (e.baselineMm !== null) marks.push({ x: 0, y: e.baselineMm, k: 'MAX' });
    if (min) marks.push({ x: min.x, y: min.y, k: 'MIN' });
    datasets.push({ label: `${side} markers`, data: marks, type: 'scatter', pointStyle: marks.map(m => (m.k === 'MAX' ? 'rectRot' : 'triangle')), rotation: marks.map(m => (m.k === 'MIN' ? 180 : 0)), pointRadius: 6, backgroundColor: col, borderColor: t.print ? '#fff' : '#050810', borderWidth: 1 });
    if (e.latencyMs !== null) {
      const ys = valid.map(q => q.y);
      ann[`lat${side}`] = { type: 'line', xMin: e.latencyMs, xMax: e.latencyMs, yMin: Math.min(...ys) - 0.1, yMax: Math.max(...ys) + 0.1, borderColor: col, borderWidth: 1.5, label: { display: true, content: `LAT ${side}`, position: side === 'L' ? 'start' : 'end', color: col, backgroundColor: 'transparent', font: { size: 9 } } };
    }
  }
  o.plugins.annotation = { annotations: ann };
  o.plugins.legend.labels.filter = item => !/markers$/.test(item.text);
  o.plugins.tooltip.callbacks = { label: i => (i.dataset.type === 'scatter' ? `${i.raw.k} ${i.raw.y.toFixed(1)} mm` : `${i.dataset.label}: ${i.raw.y === null ? 'dropped' : i.raw.y.toFixed(1) + ' mm'} at ${i.raw.x} ms`) };
  o.scales = {
    x: axis(t, { type: 'linear', min: p.baselineMs ? -p.baselineMs : undefined, max: p.stimulusMs ? p.stimulusMs + (p.redilationMs || 0) : undefined, title: { text: 'Time from light onset (ms)' } }),
    y: axis(t, { title: { text: 'Pupil diameter (mm)' } })
  };
  return new Chart(canvas, { type: 'line', data: { datasets }, options: o });
}
