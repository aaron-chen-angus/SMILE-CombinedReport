/** Shared number helpers. Pure, no DOM. */

/**
 * Convert a sheet cell to a finite number. Empty or non-numeric input returns null, never 0.
 * @param {unknown} v
 * @returns {number|null}
 */
export function toNum(v) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const s = String(v).trim();
  if (s === '' || /^(na|nan|null|n\/a|-|undefined)$/i.test(s)) return null;
  const n = Number(s.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

/**
 * Clamp a number to [lo, hi].
 * @param {number} x @param {number} lo @param {number} hi
 * @returns {number}
 */
export function clamp(x, lo, hi) { return Math.min(hi, Math.max(lo, x)); }

/**
 * Round to a number of decimal places; null stays null.
 * @param {number|null} x @param {number} dp
 * @returns {number|null}
 */
export function round(x, dp = 0) {
  if (x === null || x === undefined || !Number.isFinite(x)) return null;
  const f = Math.pow(10, dp);
  return Math.round((x + Number.EPSILON) * f) / f;
}

/**
 * Median of a numeric array (nulls ignored).
 * @param {(number|null)[]} a
 * @returns {number|null}
 */
export function median(a) {
  const v = a.filter(x => x !== null && Number.isFinite(x)).sort((p, q) => p - q);
  if (!v.length) return null;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
}
