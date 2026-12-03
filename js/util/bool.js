/**
 * Parse sheet booleans: TRUE/FALSE/true/"TRUE"/1/0/yes/no. Anything else (including empty) is null.
 * @param {unknown} v
 * @returns {boolean|null}
 */
export function toBool(v) {
  if (typeof v === 'boolean') return v;
  if (v === null || v === undefined) return null;
  if (typeof v === 'number') return v === 1 ? true : v === 0 ? false : null;
  const s = String(v).trim().toLowerCase();
  if (s === 'true' || s === '1' || s === 'yes' || s === 'y') return true;
  if (s === 'false' || s === '0' || s === 'no' || s === 'n') return false;
  return null;
}
