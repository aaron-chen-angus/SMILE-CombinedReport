/** Slur-marker mini distribution plots drawn on plain canvas (control vs impaired Gaussian + patient needle). */
import { gaussPdf } from '../interpret/slur.js';

/**
 * Draw one marker plot.
 * @param {HTMLCanvasElement} canvas @param {object} row evaluateSlur() row @param {object} t theme
 * @param {{width?:number,height?:number,dpr?:number}} [size]
 */
export function drawSlur(canvas, row, t, size = {}) {
  const mk = row.marker;
  const W = size.width || canvas.clientWidth || 220, H = size.height || canvas.clientHeight || 90;
  const dpr = size.dpr || globalThis.devicePixelRatio || 1;
  canvas.width = W * dpr; canvas.height = H * dpr;
  const g = canvas.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  if (t.print) { g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); }
  const lo = Math.min(mk.ctrl.m - 3 * mk.ctrl.sd, mk.dys.m - 3 * mk.dys.sd, row.value ?? Infinity);
  const hi = Math.max(mk.ctrl.m + 3 * mk.ctrl.sd, mk.dys.m + 3 * mk.dys.sd, row.value ?? -Infinity);
  const pad = 6, base = H - 16;
  const X = v => pad + ((v - lo) / (hi - lo)) * (W - 2 * pad);
  const peak = Math.max(gaussPdf(mk.ctrl.m, mk.ctrl.m, mk.ctrl.sd), gaussPdf(mk.dys.m, mk.dys.m, mk.dys.sd));
  const Y = p => base - (p / peak) * (base - 8);
  const curve = (d, col) => {
    g.beginPath();
    for (let i = 0; i <= 80; i++) { const v = lo + ((hi - lo) * i) / 80; const y = Y(gaussPdf(v, d.m, d.sd)); i ? g.lineTo(X(v), y) : g.moveTo(X(v), y); }
    g.strokeStyle = col; g.lineWidth = 1.8; g.stroke();
  };
  g.strokeStyle = t.axis; g.lineWidth = 1; g.beginPath(); g.moveTo(pad, base); g.lineTo(W - pad, base); g.stroke();
  curve(mk.ctrl, t.green);
  curve(mk.dys, t.print ? '#c2185b' : '#ff6b9d');
  if (mk.cut && !row.gated) { g.setLineDash([3, 3]); g.strokeStyle = t.muted; g.beginPath(); g.moveTo(X(mk.cut), 6); g.lineTo(X(mk.cut), base); g.stroke(); g.setLineDash([]); }
  g.font = `10px ${t.font}`; g.fillStyle = t.muted; g.textAlign = 'left';
  g.fillText(String(+lo.toFixed(2)), pad, H - 3); g.textAlign = 'right'; g.fillText(String(+hi.toFixed(2)), W - pad, H - 3);
  if (row.value !== null) {
    const x = X(row.value);
    g.strokeStyle = t.needle; g.lineWidth = 2.2; g.beginPath(); g.moveTo(x, 4); g.lineTo(x, base + 2); g.stroke();
    g.textAlign = 'center'; g.fillStyle = t.needle; g.font = `bold 10px ${t.font}`; g.fillText(String(+row.value.toFixed(2)), Math.min(W - 18, Math.max(18, x)), H - 3);
  }
}

/**
 * Text describing the badge for a marker row.
 * @param {object} row @param {object} slurCfg
 * @returns {string}
 */
export function slurBadgeText(row, slurCfg) {
  if (row.gated) return row.gated;
  if (row.badge === null) return 'not measured';
  const lr = row.lr > 100 ? '>100' : row.lr < 0.01 ? '<0.01' : row.lr.toFixed(2);
  return `${slurCfg.badges.label[row.badge]} \u00b7 LR ${lr}`;
}
