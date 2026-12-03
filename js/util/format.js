/** Number/text formatting. Pure. */

/**
 * Format a number with fixed decimals; null/NaN gives the placeholder.
 * @param {number|null|undefined} v @param {number} [dp] @param {string} [ph]
 * @returns {string}
 */
export function fx(v, dp = 1, ph = '\u2014') {
  return v === null || v === undefined || !Number.isFinite(v) ? ph : v.toFixed(dp);
}

/**
 * Format value with unit.
 * @param {number|null} v @param {number} dp @param {string} unit
 * @returns {string}
 */
export function fu(v, dp, unit) {
  const s = fx(v, dp);
  return s === '\u2014' ? s : (unit ? `${s} ${unit}` : s);
}

/**
 * Fill {placeholders} in a template string.
 * @param {string} tpl @param {Record<string, any>} vars
 * @returns {string}
 */
export function fill(tpl, vars) {
  return String(tpl).replace(/\{(\w+)\}/g, (_, k) => (vars[k] === undefined || vars[k] === null ? '\u2014' : String(vars[k])));
}

/**
 * Replace spaces with underscores and strip filename-unsafe characters, keeping Unicode letters.
 * @param {string} s
 * @returns {string}
 */
export function fileSafe(s) {
  return String(s).trim().replace(/\s+/g, '_').replace(/[\\/:*?"<>|]+/g, '');
}

/**
 * Timestamp for filenames, e.g. 20261203-1542 (in the configured zone via parts()).
 * @param {{y:string,m:string,d:string,hh:string,mm:string}} p
 * @returns {string}
 */
export function stamp(p) { return `${p.y}${p.m}${p.d}-${p.hh}${p.mm}`; }

/**
 * Title-case a snake_case enum for display.
 * @param {string} s
 * @returns {string}
 */
export function humanise(s) { return String(s || '').replace(/_/g, ' ').replace(/^\w/, c => c.toUpperCase()); }
