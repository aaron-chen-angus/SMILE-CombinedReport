/** URL hash routing (spec R3.4). The hash only ever holds the combined ID or the view name. */

/**
 * Parse the current hash.
 * @param {string} hash
 * @returns {{view:'dashboard'|'integrity', caseId:string|null}}
 */
export function parseHash(hash) {
  const h = String(hash || '').replace(/^#\/?/, '');
  if (h.startsWith('case/')) {
    const raw = decodeURIComponent(h.slice(5));
    // Bookmark form "YU XI-04112026" or "YU XI - 04112026" both resolve to the canonical ID.
    const m = /^(.*?)\s*-\s*(\d{8})$/.exec(raw);
    return { view: 'dashboard', caseId: m ? `${m[1].trim()} - ${m[2]}` : raw };
  }
  if (h === 'integrity') return { view: 'integrity', caseId: null };
  return { view: 'dashboard', caseId: null };
}

/**
 * Hash for a case (spec example: #/case/YU%20XI-04112026).
 * @param {string} combinedId
 * @returns {string}
 */
export function caseHash(combinedId) {
  return '#/case/' + encodeURIComponent(combinedId.replace(/ - (\d{8})$/, '-$1'));
}

/**
 * Listen for hash changes.
 * @param {(r:ReturnType<typeof parseHash>)=>void} fn
 */
export function onRoute(fn) {
  window.addEventListener('hashchange', () => fn(parseHash(location.hash)));
}

/** Set the hash without duplicating history entries for the same value. @param {string} h */
export function go(h) { if (location.hash !== h) location.hash = h; }
