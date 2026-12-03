/** The only mutable app state (spec N9). Simple observable store. */

const state = {
  config: null,       // config bundle
  dataset: null,      // pipeline output
  caseId: null,       // selected combined ID
  view: 'dashboard',  // 'dashboard' | 'integrity'
  filters: { query: '', from: '', to: '', flaggedOnly: false, qualityOnly: false },
  loading: false,
  expanded: null,     // panel test code expanded full width
  uploadFiles: []
};
const subs = new Set();

/** @returns {typeof state} read-only view of the state */
export function getState() { return state; }

/**
 * Merge a patch into the state and notify subscribers.
 * @param {Partial<typeof state>} patch
 */
export function setState(patch) {
  Object.assign(state, patch);
  for (const fn of subs) fn(state, patch);
}

/**
 * Subscribe to state changes.
 * @param {(s:typeof state, patch:object)=>void} fn
 * @returns {()=>void} unsubscribe
 */
export function subscribe(fn) { subs.add(fn); return () => subs.delete(fn); }

/** @returns {object|null} the selected CombinedCase */
export function currentCase() {
  if (!state.dataset || !state.caseId) return null;
  return state.dataset.cases.find(c => c.combinedId === state.caseId) || null;
}
