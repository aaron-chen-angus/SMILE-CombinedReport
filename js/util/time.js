/** Time helpers. Pure (Intl only), no DOM. All day boundaries are in the configured zone (Asia/Singapore). */

let TZ = 'Asia/Singapore';
let OFFSET_MIN = 480;
const cache = new Map();

/**
 * Configure the display time zone and the offset assumed for zone-less timestamps.
 * @param {string} tz IANA zone @param {number} offsetMinutes minutes east of UTC
 */
export function setTimeZone(tz, offsetMinutes) {
  TZ = tz || TZ;
  if (Number.isFinite(offsetMinutes)) OFFSET_MIN = offsetMinutes;
  cache.clear();
}

/** @returns {string} the active IANA time zone */
export function getTimeZone() { return TZ; }

function fmt() {
  if (!cache.has('p')) {
    cache.set('p', new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit'
    }));
  }
  return cache.get('p');
}

/**
 * Calendar parts of an instant in the configured zone.
 * @param {Date} d
 * @returns {{y:string,m:string,d:string,hh:string,mm:string,ss:string}}
 */
export function parts(d) {
  const o = {};
  for (const p of fmt().formatToParts(d)) o[p.type] = p.value;
  return { y: o.year, m: o.month, d: o.day, hh: o.hour === '24' ? '00' : o.hour, mm: o.minute, ss: o.second };
}

/**
 * Test day (YYYY-MM-DD) of an instant in the configured zone.
 * @param {Date} d
 * @returns {string}
 */
export function dayOf(d) { const p = parts(d); return `${p.y}-${p.m}-${p.d}`; }

/**
 * Convert YYYY-MM-DD to DDMMYYYY.
 * @param {string} day
 * @returns {string}
 */
export function ddmmyyyy(day) { const [y, m, d] = day.split('-'); return `${d}${m}${y}`; }

/**
 * Format an instant as "DD Mon YYYY HH:mm[:ss]" in the configured zone.
 * @param {Date|string|number} v @param {boolean} [seconds]
 * @returns {string}
 */
export function formatDateTime(v, seconds = false) {
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return '';
  const p = parts(d);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(p.m) - 1];
  return `${p.d} ${mon} ${p.y} ${p.hh}:${p.mm}${seconds ? ':' + p.ss : ''}`;
}

/**
 * Format an instant as HH:mm (or HH:mm:ss) in the configured zone.
 * @param {Date|string|number} v @param {boolean} [seconds]
 * @returns {string}
 */
export function formatTime(v, seconds = false) {
  const d = v instanceof Date ? v : new Date(v);
  if (isNaN(d)) return '';
  const p = parts(d);
  return `${p.hh}:${p.mm}${seconds ? ':' + p.ss : ''}`;
}

/**
 * Format YYYY-MM-DD as "DD Mon YYYY".
 * @param {string} day
 * @returns {string}
 */
export function formatDay(day) {
  const [y, m, d] = day.split('-');
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1];
  return `${d} ${mon} ${y}`;
}

/**
 * Build an instant from local wall-clock components using the assumed offset. Returns null for impossible dates.
 * @returns {Date|null}
 */
export function fromLocal(y, mo, d, h = 0, mi = 0, s = 0, ms = 0, offsetMin = OFFSET_MIN) {
  const t = Date.UTC(y, mo - 1, d, h, mi, s, ms);
  const chk = new Date(t);
  if (chk.getUTCFullYear() !== y || chk.getUTCMonth() !== mo - 1 || chk.getUTCDate() !== d || h > 23 || mi > 59 || s > 59) return null;
  return new Date(t - offsetMin * 60000);
}

const RE_GVIZ = /^Date\((\d+),\s*(\d+),\s*(\d+)(?:,\s*(\d+),\s*(\d+),\s*(\d+))?(?:,\s*(\d+))?\)$/;
const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;
const RE_SLASH = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ T,]+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i;

/**
 * Parse many timestamp shapes into an instant. Zone-less values are read as the configured zone (SGT).
 * Accepts: Date, ISO 8601 (Z, offset, none), gviz Date(y,m,d,h,mi,s) (month 0-based), dd/mm/yyyy and m/d/yyyy.
 * @param {unknown} raw
 * @param {{dateOrder?: 'DMY'|'MDY'}} [opts]
 * @returns {Date|null}
 */
export function parseInstant(raw, opts = {}) {
  if (raw instanceof Date) return isNaN(raw) ? null : raw;
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (!s) return null;
  let m = RE_GVIZ.exec(s);
  if (m) return fromLocal(+m[1], +m[2] + 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), +(m[7] || 0));
  m = RE_ISO.exec(s);
  if (m) {
    const ms = m[7] ? Math.round(Number('0.' + m[7]) * 1000) : 0;
    if (m[8]) {
      const z = m[8].toUpperCase();
      const off = z === 'Z' ? 0 : (z[0] === '-' ? -1 : 1) * (Number(z.slice(1, 3)) * 60 + Number(z.slice(-2)));
      return fromLocal(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), ms, off);
    }
    return fromLocal(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), ms);
  }
  m = RE_SLASH.exec(s);
  if (m) {
    let a = +m[1], b = +m[2];
    let order = opts.dateOrder === 'MDY' ? 'MDY' : 'DMY';
    if (a > 12) order = 'DMY'; else if (b > 12) order = 'MDY';
    const day = order === 'DMY' ? a : b;
    const mon = order === 'DMY' ? b : a;
    let h = +(m[4] || 0);
    if (m[7]) { const pm = m[7].toUpperCase() === 'PM'; if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12; }
    return fromLocal(+m[3], mon, day, h, +(m[5] || 0), +(m[6] || 0));
  }
  return null;
}
