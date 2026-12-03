/** Picker search and filters (spec R3.2, R3.5). Pure. */
import { ddmmyyyy } from '../util/time.js';

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const norm = s => String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, '');

/**
 * Searchable strings for a case: name key, date forms and name+date.
 * @param {{matchKey:string, displayName:string, testDay:string}} c
 * @returns {string[]}
 */
export function haystack(c) {
  const [y, m, d] = c.testDay.split('-');
  const key = norm(c.matchKey);
  const dates = [ddmmyyyy(c.testDay), `${d}${MON[+m - 1]}${y}`, `${y}${m}${d}`];
  return [key, ...dates, ...dates.map(x => key + x)];
}

/**
 * Case-insensitive, whitespace-insensitive match on name and date fragments ("yuxi", "Yu Xi", "0411", "27/11", "27 Nov").
 * @param {object} c CombinedCase @param {string} query
 * @returns {boolean}
 */
export function matchesQuery(c, query) {
  const q = norm(query);
  if (!q) return true;
  return haystack(c).some(h => h.includes(q));
}

/**
 * Apply picker filters.
 * @param {object[]} cases
 * @param {{query?:string, from?:string, to?:string, flaggedOnly?:boolean, qualityOnly?:boolean}} f
 * @returns {object[]}
 */
export function filterCases(cases, f = {}) {
  return cases.filter(c => {
    if (f.from && c.testDay < f.from) return false;
    if (f.to && c.testDay > f.to) return false;
    const recs = Object.values(c.selected);
    if (f.flaggedOnly && !recs.some(r => r.status === 'flagged')) return false;
    if (f.qualityOnly && !recs.some(r => r.status === 'unable' || r.quality.reliable === false) && !c.warnings.length) return false;
    return matchesQuery(c, f.query || '');
  });
}
