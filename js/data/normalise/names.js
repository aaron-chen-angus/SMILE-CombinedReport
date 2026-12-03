/** Name normalisation (spec 5.1, 5.3). Pure functions, no DOM. */

const ZERO_WIDTH = /[\u200B-\u200D\uFEFF]/g;
// Letters, digits and combining marks are kept. Marks are needed for Tamil, Thai, Devanagari etc.,
// where vowel signs are category M; dropping them would corrupt the name (spec 5.1 says "letters + digits").
const NON_KEY = /[^\p{L}\p{N}\p{M}]/gu;

function upper(s) {
  try { return s.toLocaleUpperCase('en-SG'); } catch { return s.toUpperCase(); }
}

/**
 * Clean a raw name: NFKC, strip zero-width, trim, collapse whitespace, UPPERCASE.
 * @param {unknown} raw
 * @returns {string}
 */
export function cleanName(raw) {
  if (raw === null || raw === undefined) return '';
  return upper(String(raw).normalize('NFKC').replace(ZERO_WIDTH, '').trim().replace(/\s+/g, ' '));
}

/**
 * Match key: every non-letter/non-digit removed (all Unicode scripts kept).
 * @param {string} name already cleaned or raw
 * @returns {string}
 */
export function matchKeyOf(name) { return cleanName(name).replace(NON_KEY, ''); }

/**
 * Normalise the alias table so lookups use cleaned names.
 * @param {Record<string,string>} aliases
 * @returns {Map<string,string>}
 */
export function buildAliasMap(aliases) {
  const m = new Map();
  for (const [k, v] of Object.entries(aliases || {})) {
    if (k.startsWith('_')) continue;
    const ck = cleanName(k), cv = cleanName(v);
    if (ck && cv) m.set(ck, cv);
  }
  return m;
}

/**
 * Apply one level of exact-match aliasing.
 * @param {string} clean @param {Map<string,string>} aliasMap
 * @returns {string}
 */
export function applyAlias(clean, aliasMap) { return aliasMap && aliasMap.has(clean) ? aliasMap.get(clean) : clean; }

/**
 * Classify a raw name for inclusion.
 * @param {unknown} raw
 * @param {{placeholderNames?:string[], excludeNames?:string[]}} cfg
 * @param {Map<string,string>} aliasMap
 * @returns {{ok:boolean, reason?:string, rawName:string, cleanName:string, aliasedName:string, matchKey:string}}
 */
export function classifyName(raw, cfg, aliasMap) {
  const rawName = raw === null || raw === undefined ? '' : String(raw);
  const clean = cleanName(rawName);
  const aliased = applyAlias(clean, aliasMap);
  const key = aliased.replace(NON_KEY, '');
  const base = { rawName, cleanName: clean, aliasedName: aliased, matchKey: key };
  if (!key) return { ok: false, reason: 'NAME_BLANK', ...base };
  const ph = new Set((cfg.placeholderNames || []).map(matchKeyOf));
  if (ph.has(key)) return { ok: false, reason: 'NAME_BLANK', ...base };
  for (const pat of cfg.excludeNames || []) {
    let re; try { re = new RegExp(pat, 'iu'); } catch { continue; }
    if (re.test(clean) || re.test(aliased)) return { ok: false, reason: 'NAME_EXCLUDED', ...base };
  }
  return { ok: true, ...base };
}

/**
 * Choose a display name per match key: highest count, then spaced variant, then most recently seen.
 * @param {{matchKey:string, aliasedName:string, tsMs:number}[]} items
 * @returns {Map<string,string>}
 */
export function buildDisplayMap(items) {
  const by = new Map();
  for (const it of items) {
    if (!by.has(it.matchKey)) by.set(it.matchKey, new Map());
    const vm = by.get(it.matchKey);
    const e = vm.get(it.aliasedName) || { count: 0, last: -Infinity };
    e.count++; e.last = Math.max(e.last, it.tsMs || 0);
    vm.set(it.aliasedName, e);
  }
  const out = new Map();
  for (const [key, vm] of by) {
    const list = [...vm.entries()].map(([name, e]) => ({ name, ...e, spaced: /\s/.test(name) }));
    list.sort((a, b) => b.count - a.count || Number(b.spaced) - Number(a.spaced) || b.last - a.last || a.name.localeCompare(b.name));
    out.set(key, list[0].name);
  }
  return out;
}

/**
 * Variants table for the Integrity view: matchKey -> [{name,count}] and the chosen display name.
 * @param {{matchKey:string, aliasedName:string}[]} items @param {Map<string,string>} displayMap
 * @returns {{matchKey:string, display:string, variants:{name:string,count:number}[]}[]}
 */
export function variantsReport(items, displayMap) {
  const by = new Map();
  for (const it of items) {
    if (!by.has(it.matchKey)) by.set(it.matchKey, new Map());
    const vm = by.get(it.matchKey);
    vm.set(it.aliasedName, (vm.get(it.aliasedName) || 0) + 1);
  }
  return [...by.entries()].map(([matchKey, vm]) => ({
    matchKey, display: displayMap.get(matchKey) || '',
    variants: [...vm.entries()].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count)
  })).sort((a, b) => a.matchKey.localeCompare(b.matchKey));
}
