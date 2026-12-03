/** Off-screen print-theme chart rendering for the PDF (spec 9.1): the same chart factories, light palette, 2x DPR. */
import { printTheme } from '../../charts/theme.js';
import { createFAChart } from '../../charts/faChart.js';
import { createFAEmotionChart } from '../../charts/faEmotionChart.js';
import { createSpeechRadar } from '../../charts/speechRadar.js';
import { createPLRChart } from '../../charts/plrChart.js';
import { createPDChart } from '../../charts/pdChart.js';
import { drawSlur, slurBadgeText } from '../../charts/slurPlots.js';

const FACTORY = { FA: createFAChart, FAE: createFAEmotionChart, SPR: createSpeechRadar, PLR: createPLRChart, PD: createPDChart };

function host() {
  let el = document.getElementById('pdf-offscreen');
  if (!el) { el = document.createElement('div'); el.id = 'pdf-offscreen'; el.setAttribute('aria-hidden', 'true'); Object.assign(el.style, { position: 'fixed', left: '-10000px', top: '0', width: '1200px', background: '#fff' }); document.body.appendChild(el); }
  return el;
}

/**
 * Render one chart to PNG.
 * @param {'FA'|'SPR'|'PLR'|'PD'} kind @param {object} rec record @param {object} C bundle @param {number} wPx css px @param {number} hPx css px
 * @returns {Promise<string>} data URL
 */
export async function chartPng(kind, rec, C, wPx, hPx) {
  const wrap = document.createElement('div');
  Object.assign(wrap.style, { width: `${wPx}px`, height: `${hPx}px`, background: '#fff' });
  const cv = document.createElement('canvas');
  cv.style.width = `${wPx}px`; cv.style.height = `${hPx}px`; cv.width = wPx; cv.height = hPx;
  wrap.appendChild(cv); host().appendChild(wrap);
  try {
    const ch = FACTORY[kind](cv, rec, printTheme, C, { static: true });
    ch.resize(wPx, hPx);
    ch.update('none');
    const g = cv.getContext('2d');
    g.save(); g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#ffffff'; g.fillRect(0, 0, cv.width, cv.height); g.restore();
    const url = cv.toDataURL('image/png');
    ch.destroy();
    return url;
  } finally { wrap.remove(); }
}

/**
 * Compose the six slur-marker plots into one 3x2 print image with titles and badges.
 * @param {object[]} rows evaluateSlur rows @param {object} slurCfg
 * @returns {string} data URL
 */
export function slurGridPng(rows, slurCfg) {
  const cw = 300, ch = 150, dpr = 2, cols = 3;
  const out = document.createElement('canvas');
  out.width = cw * cols * dpr; out.height = ch * Math.ceil(rows.length / cols) * dpr;
  const g = out.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
  rows.forEach((r, i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * ch;
    const c = document.createElement('canvas');
    drawSlur(c, r, printTheme, { width: cw - 16, height: 92, dpr });
    g.save(); g.scale(dpr, dpr);
    g.strokeStyle = '#d1d5db'; g.strokeRect(x + 4, y + 4, cw - 8, ch - 8);
    g.fillStyle = '#0b2545'; g.font = 'bold 12px Helvetica, Arial'; g.fillText(r.label, x + 10, y + 20);
    g.restore();
    g.drawImage(c, (x + 8) * dpr, (y + 26) * dpr);
    g.save(); g.scale(dpr, dpr);
    g.fillStyle = r.gated ? '#6b7280' : r.badge === 'impaired' ? '#c0392b' : r.badge === 'overlap' ? '#b7791f' : '#1b873f';
    g.font = 'bold 11px Helvetica, Arial'; g.fillText(slurBadgeText(r, slurCfg).replace('\u00b7', '|'), x + 10, y + ch - 14);
    g.restore();
  });
  return out.toDataURL('image/png');
}
