/** Source-table helpers shared by every data source. Pure. */

const DEFAULT_KEYS = ['FA', 'SPS', 'SPP', 'PLR', 'PD'];

/**
 * All table keys to load (required first, then optional detail tabs).
 * @param {object} sources sources.json
 * @returns {string[]}
 */
export function tableKeys(sources) {
  return (sources.tableKeys || DEFAULT_KEYS).filter(k => sources[k]);
}

/**
 * Throw when a parsed table does not carry its signature columns (wrong tab, or a missing tab
 * that gviz answered with the first sheet).
 * @param {{header:string[]}} t @param {{signature?:string[], tab?:string|null}} def
 */
export function checkSignature(t, def) {
  const sig = def.signature || [];
  const set = new Set(t.header);
  const missing = sig.filter(c => !set.has(c));
  if (missing.length) throw new Error(def.optional ? 'TAB_NOT_CREATED' : `Unexpected columns (missing ${missing.join(', ')}). Check the tab name "${def.tab ?? 'first tab'}".`);
}

/**
 * Status for an optional detail tab that is absent or empty. Not an error.
 * @param {string} msg
 * @returns {{ok:true, rows:0, optional:true, note:string}}
 */
export function emptyOptional(msg) {
  const note = msg === 'TAB_NOT_CREATED' || /not found|TAB_NOT_FOUND/i.test(msg)
    ? 'tab not created yet (appears after the first test with the updated app)'
    : `not loaded: ${msg}`;
  return { ok: true, rows: 0, optional: true, note };
}
