/**
 * Text encoding support for the PDF.
 * jsPDF's built-in Helvetica only covers WinAnsi (cp1252), and jsPDF has no OpenType shaping, so Tamil and other
 * complex scripts would render incorrectly even with an embedded TTF. Text outside WinAnsi (CJK, Tamil, Thai...) is
 * therefore rendered by the browser's own text engine (system or Noto fonts) onto a 4x canvas and placed as an image.
 * Common symbols are mapped to WinAnsi equivalents.
 */

const SYMBOLS = {
  '\u2192': '->', '\u2190': '<-', '\u2265': '>=', '\u2264': '<=', '\u0394': 'delta ', '\u2248': '~', '\u2212': '-',
  '\u25B2': '', '\u25CF': '', '\u25A0': '', '\u25CB': '', '\u25C6': '', '\u25BC': '', '\u25E6': 'prov.', '\u2713': 'yes', '\u2717': 'no',
  '\u2009': ' ', '\u200B': '', '\u00A0': ' ', '\u2003': '  ', '\u2B73': '', '\u25BE': '', '\u21BB': ''
};
const CP1252_EXTRA = new Set('\u20AC\u201A\u0192\u201E\u2026\u2020\u2021\u02C6\u2030\u0160\u2039\u0152\u017D\u2018\u2019\u201C\u201D\u2022\u2013\u2014\u02DC\u2122\u0161\u203A\u0153\u017E\u0178');

/**
 * Map symbols to WinAnsi-safe text.
 * @param {unknown} s
 * @returns {string}
 */
export function pdfSafe(s) {
  let t = s === null || s === undefined ? '' : String(s);
  for (const [k, v] of Object.entries(SYMBOLS)) if (t.includes(k)) t = t.split(k).join(v);
  return t.replace(/^\s+(?=\S)/, '');
}

/**
 * True when text (after symbol mapping) contains characters Helvetica cannot encode.
 * @param {string} s
 * @returns {boolean}
 */
export function needsImage(s) {
  for (const ch of String(s)) { const c = ch.codePointAt(0); if (c > 0xFF && !CP1252_EXTRA.has(ch)) return true; }
  return false;
}

const cache = new Map();
const FONT_STACK = "'Noto Sans', 'Noto Sans SC', 'Noto Sans Tamil', 'Microsoft YaHei', 'PingFang SC', 'Nirmala UI', 'Latha', 'Segoe UI', Arial, sans-serif";

/**
 * Render a text line to a PNG with the browser's shaping engine.
 * @param {string} text @param {number} pt font size in points @param {string} color css colour @param {boolean} [bold]
 * @returns {{dataUrl:string, wMm:number, hMm:number}}
 */
export function textImage(text, pt, color = '#111827', bold = false) {
  const key = `${text}|${pt}|${color}|${bold}`;
  if (cache.has(key)) return cache.get(key);
  const scale = 4, px = pt * 1.3333 * scale;
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  const font = `${bold ? 'bold ' : ''}${px}px ${FONT_STACK}`;
  g.font = font;
  const w = Math.ceil(g.measureText(text).width) + 4 * scale;
  const hgt = Math.ceil(px * 1.45);
  c.width = w; c.height = hgt;
  g.font = font; g.fillStyle = color; g.textBaseline = 'middle';
  g.fillText(text, 2 * scale, hgt / 2);
  const mmPerPx = 25.4 / (96 * scale);
  const out = { dataUrl: c.toDataURL('image/png'), wMm: w * mmPerPx, hMm: hgt * mmPerPx };
  cache.set(key, out);
  return out;
}

/** Wait for web fonts used by the canvas renderer (best effort). */
export async function fontsReady() { try { await document.fonts.ready; } catch { /* ignore */ } }
