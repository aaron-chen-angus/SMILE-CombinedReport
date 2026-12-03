/** Complete-case matching (spec 5.4). Pure: no DOM, reusable server-side. */
import { ddmmyyyy } from '../util/time.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];

function latest(list, preferValid) {
  const sorted = [...list].sort((a, b) => b.tsMs - a.tsMs || b.sourceRowIndex - a.sourceRowIndex);
  if (preferValid) { const v = sorted.find(r => r.status !== 'unable'); if (v) return { chosen: v, rest: sorted.filter(r => r !== v) }; }
  return { chosen: sorted[0], rest: sorted.slice(1) };
}

function mode(vals) {
  const c = new Map();
  for (const v of vals) c.set(v, (c.get(v) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

/**
 * Consensus demographics and conflict notes for a set of records.
 * @param {object[]} recs
 * @param {number} ageTol
 * @returns {{age?:number, gender?:string, conflicts:string[]}}
 */
export function consensusDemographics(recs, ageTol) {
  const ages = recs.map(r => r.demographics.age).filter(a => Number.isFinite(a));
  const genders = recs.map(r => r.demographics.gender).filter(g => g && g !== 'unspecified');
  const conflicts = [];
  if (ages.length && Math.max(...ages) - Math.min(...ages) > ageTol) conflicts.push(`age differs across tests (${[...new Set(ages)].join(', ')})`);
  if (new Set(genders).size > 1) conflicts.push(`gender differs across tests (${[...new Set(genders)].join(', ')})`);
  return { age: ages.length ? mode(ages) : undefined, gender: genders.length ? mode(genders) : undefined, conflicts };
}

/**
 * Possible same-name different-people collision inside one test of one group (spec 5.4).
 * @param {object[]} recs same test, same group
 * @param {{collisionGapMinutes:number, collisionAgeYears:number}} cfg
 * @returns {boolean}
 */
export function hasCollision(recs, cfg) {
  for (let i = 0; i < recs.length; i++) for (let j = i + 1; j < recs.length; j++) {
    const a = recs[i], b = recs[j];
    if (Math.abs(a.tsMs - b.tsMs) <= cfg.collisionGapMinutes * 60000) continue;
    const ageDiff = Number.isFinite(a.demographics.age) && Number.isFinite(b.demographics.age) && Math.abs(a.demographics.age - b.demographics.age) > cfg.collisionAgeYears;
    const ga = a.demographics.gender, gb = b.demographics.gender;
    const genderDiff = ga && gb && ga !== 'unspecified' && gb !== 'unspecified' && ga !== gb;
    if (ageDiff || genderDiff) return true;
  }
  return false;
}

/**
 * Group records and split into complete cases and partial groups.
 * @param {object[]} records canonical records with status already set
 * @param {object} cfg app.config.json
 * @param {Map<string,string>} displayMap matchKey -> display name
 * @returns {{cases:object[], partials:object[], duplicates:object[], conflicts:object[]}}
 */
export function buildCases(records, cfg, displayMap) {
  const groups = new Map();
  for (const r of records) {
    const k = cfg.groupBy === 'visit' && r.visitId ? `V|${r.visitId}` : `${r.matchKey}|${r.testDay}`;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  const cases = [], partials = [], duplicates = [], conflicts = [];
  for (const [key, recs] of groups) {
    const by = Object.fromEntries(TESTS.map(t => [t, recs.filter(r => r.test === t)]));
    const { matchKey, testDay } = recs[0];
    const displayName = displayMap.get(matchKey) || recs[0].aliasedName;
    const warnings = [];
    for (const t of TESTS) {
      if (by[t].length > 1) duplicates.push({ matchKey, displayName, testDay, test: t, count: by[t].length, records: [...by[t]].sort((a, b) => b.tsMs - a.tsMs) });
      if (by[t].length > 1 && hasCollision(by[t], cfg)) {
        warnings.push('POSSIBLE_DIFFERENT_PEOPLE');
        conflicts.push({ kind: 'POSSIBLE_DIFFERENT_PEOPLE', matchKey, displayName, testDay, test: t, detail: 'Same name, attempts far apart with conflicting age or gender' });
      }
    }
    const present = TESTS.filter(t => by[t].length);
    if (present.length < TESTS.length) {
      partials.push({ key, matchKey, displayName, testDay, present, missing: TESTS.filter(t => !present.includes(t)), records: recs, by });
      continue;
    }
    const selected = {}, superseded = {};
    for (const t of TESTS) { const { chosen, rest } = latest(by[t], cfg.preferLatestValid); selected[t] = chosen; superseded[t] = rest; }
    const times = TESTS.map(t => selected[t].tsMs);
    const spanMinutes = Math.round((Math.max(...times) - Math.min(...times)) / 60000);
    if (spanMinutes > cfg.spanWarnMinutes) warnings.push('SPAN_LONG');
    const demo = consensusDemographics(TESTS.map(t => selected[t]), cfg.collisionAgeYears);
    for (const c of demo.conflicts) conflicts.push({ kind: 'DEMOGRAPHIC_CONFLICT', matchKey, displayName, testDay, test: '', detail: c });
    cases.push({
      combinedId: `${displayName} - ${ddmmyyyy(testDay)}`, displayName, matchKey, testDay, selected, superseded,
      spanMinutes, warnings: [...new Set(warnings)], demographics: demo,
      startMs: Math.min(...times), endMs: Math.max(...times)
    });
  }
  cases.sort((a, b) => b.testDay.localeCompare(a.testDay) || b.endMs - a.endMs || a.displayName.localeCompare(b.displayName));
  return { cases, partials, duplicates, conflicts };
}
