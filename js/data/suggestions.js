/** Suggested name merges for partial groups (spec 5.5). Never merges automatically. Pure. */
import { levenshtein } from '../util/lev.js';
import { matchKeyOf } from './normalise/names.js';

function stripHonorific(name, honorifics) {
  const t = name.split(' ');
  return t.length > 1 && honorifics.includes(t[0]) ? t.slice(1).join(' ') : name;
}

function tokenSubset(a, b) {
  const A = new Set(a.split(' ').filter(Boolean)), B = new Set(b.split(' ').filter(Boolean));
  if (!A.size || !B.size) return false;
  const [s, l] = A.size <= B.size ? [A, B] : [B, A];
  if (s.size === l.size) return false;
  return [...s].every(t => l.has(t)) && [...s].join('').length >= 3;
}

/**
 * Score one candidate name against a group's name.
 * @param {{displayName:string, matchKey:string}} group
 * @param {{aliasedName:string, matchKey:string}} cand
 * @param {boolean} nearInTime
 * @param {{levenshteinMax:number, minLength:number}} sc @param {string[]} honorifics
 * @returns {{score:number, reasons:string[]}}
 */
export function scoreCandidate(group, cand, nearInTime, sc, honorifics) {
  const reasons = []; let score = 0;
  const gKey = group.matchKey, cKey = cand.matchKey;
  const d = levenshtein(gKey, cKey);
  if (d <= sc.levenshteinMax && Math.min(gKey.length, cKey.length) >= sc.minLength) { score += 4 - d; reasons.push(`spelling differs by ${d} character${d === 1 ? '' : 's'}`); }
  const gs = matchKeyOf(stripHonorific(group.displayName, honorifics)), cs = matchKeyOf(stripHonorific(cand.aliasedName, honorifics));
  if (gKey !== cKey && gs === cs) { score += 5; reasons.push('same name apart from an honorific'); }
  if (tokenSubset(group.displayName, cand.aliasedName)) { score += 3; reasons.push('one name contains the other'); }
  if (nearInTime) { score += reasons.length ? 2 : 1; reasons.push('recorded within the time window'); }
  return { score, reasons };
}

/**
 * Compute merge suggestions for every partial group.
 * @param {object[]} partials from matching.buildCases
 * @param {object} cfg app.config.json
 * @returns {{key:string, matchKey:string, displayName:string, testDay:string, test:string, candidates:object[]}[]}
 */
export function computeSuggestions(partials, cfg) {
  const sc = cfg.suggestions, win = sc.timeWindowMinutes * 60000;
  const byDay = new Map();
  for (const p of partials) {
    if (!byDay.has(p.testDay)) byDay.set(p.testDay, []);
    byDay.get(p.testDay).push(p);
  }
  const out = [];
  for (const p of partials) {
    const peers = byDay.get(p.testDay).filter(q => q !== p);
    const times = p.records.map(r => r.tsMs);
    for (const t of p.missing) {
      const cands = [];
      for (const q of peers) for (const r of q.by[t]) {
        if (r.matchKey === p.matchKey) continue;
        const near = times.some(x => Math.abs(x - r.tsMs) <= win);
        const { score, reasons } = scoreCandidate(p, r, near, sc, cfg.honorifics);
        if (score > 0) cands.push({ name: r.aliasedName, matchKey: r.matchKey, score, reasons, tsISO: r.tsISO, sourceRowIndex: r.sourceRowIndex, alias: { from: r.aliasedName, to: p.displayName } });
      }
      cands.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
      const seen = new Set(), top = [];
      for (const c of cands) { if (seen.has(c.matchKey)) continue; seen.add(c.matchKey); top.push(c); if (top.length >= sc.top) break; }
      if (top.length) out.push({ key: p.key, matchKey: p.matchKey, displayName: p.displayName, testDay: p.testDay, test: t, candidates: top });
    }
  }
  return out;
}

/**
 * JSON line for config/aliases.json.
 * @param {{from:string,to:string}} alias
 * @returns {string}
 */
export function aliasJsonLine(alias) { return `${JSON.stringify(alias.from)}: ${JSON.stringify(alias.to)}`; }
