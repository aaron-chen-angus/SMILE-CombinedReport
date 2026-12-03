/** Speech five-domain radar with a shaded "typical" zone (spec 7.4). */
import { baseOptions, ChartLib } from './theme.js';

/**
 * Domain status words for labels.
 * @param {number|null} v @param {number} typical
 * @returns {string}
 */
export function domainStatus(v, typical) { return v === null ? 'n/a' : v >= typical ? 'typical' : 'outside'; }

/**
 * Create the radar.
 * @param {HTMLCanvasElement} canvas @param {object} rec SP record @param {object} t theme @param {object} C bundle @param {{static?:boolean}} [opt]
 * @returns {any}
 */
export function createSpeechRadar(canvas, rec, t, C, opt = {}) {
  const Chart = ChartLib();
  const doms = C.spRef.domains, typ = C.spRef.typicalDomainScore;
  const vals = doms.map(([k]) => rec.data.domains[k]);
  const labels = doms.map(([, l], i) => [l, `${vals[i] === null ? '\u2014' : Math.round(vals[i])} \u00b7 ${domainStatus(vals[i], typ)}`]);
  const o = baseOptions(t, opt.static);
  o.plugins.legend.position = 'bottom';
  o.plugins.legend.labels.filter = item => item.datasetIndex !== 1;
  o.scales = {
    r: {
      min: 0, max: 100, beginAtZero: true,
      grid: { color: t.grid }, angleLines: { color: t.axis },
      ticks: { stepSize: 25, color: t.muted, backdropColor: 'transparent', font: { size: 9 } },
      pointLabels: { color: t.text, font: { family: t.font, size: 11 } }
    }
  };
  return new Chart(canvas, {
    type: 'radar',
    data: {
      labels,
      datasets: [
        { label: `Typical zone (\u2265${typ})`, data: doms.map(() => 100), fill: '+1', backgroundColor: t.band, borderColor: 'transparent', pointRadius: 0 },
        { label: 'zone floor', data: doms.map(() => typ), fill: false, borderColor: t.green, borderDash: [4, 4], borderWidth: 1, pointRadius: 0 },
        { label: 'Patient', data: vals, fill: true, backgroundColor: t.print ? 'rgba(0,150,180,0.18)' : 'rgba(0,229,255,0.18)', borderColor: t.left, borderWidth: 2, pointBackgroundColor: t.left, pointRadius: 3 }
      ]
    },
    options: o
  });
}
