/** Integrity scan (spec 7.8, R7). Pure. */
import { variantsReport } from './normalise/names.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];

/**
 * Per-column blank statistics; columns that are partly blank may indicate gviz type coercion (spec 12.1 caveat).
 * @param {{header:string[],rows:Record<string,string>[]}} table
 * @returns {{column:string, blank:number, pct:number}[]}
 */
export function blankStats(table) {
  const n = table.rows.length;
  if (!n) return [];
  return table.header.map(column => {
    const blank = table.rows.reduce((a, r) => a + (String(r[column] ?? '').trim() === '' ? 1 : 0), 0);
    return { column, blank, pct: Math.round((blank / n) * 100) };
  }).filter(c => c.blank > 0 && c.blank < n).sort((a, b) => b.pct - a.pct);
}

/**
 * Build the integrity report.
 * @param {object} p {tables, status, records, exclusions, matching, suggestions, displayMap, orphanParams}
 * @returns {object}
 */
export function buildIntegrity(p) {
  const { tables, status, records, exclusions, matching, suggestions, displayMap, orphanParams } = p;
  const perSource = {};
  const rowsFor = { FA: tables.FA, SP: tables.SPS, PLR: tables.PLR, PD: tables.PD };
  for (const t of TESTS) {
    const recs = records.filter(r => r.test === t);
    const exs = exclusions.filter(e => e.test === t);
    const byReason = {};
    for (const e of exs) byReason[e.reason] = (byReason[e.reason] || 0) + 1;
    const rows = rowsFor[t].rows.length;
    perSource[t] = {
      rows, valid: recs.length, excluded: exs.length, byReason,
      reconciles: recs.length + exs.length === rows,
      uniquePeople: new Set(recs.map(r => r.matchKey)).size,
      loadOk: t === 'SP' ? (status.SPS?.ok && status.SPP?.ok) : !!status[t]?.ok,
      error: t === 'SP' ? (status.SPS?.error || status.SPP?.error) : status[t]?.error,
      blanks: blankStats(rowsFor[t]).slice(0, 12)
    };
  }
  perSource.SP.paramsRows = tables.SPP.rows.length;
  perSource.SP.orphanParams = orphanParams || 0;
  perSource.SP.paramsMissing = records.filter(r => r.test === 'SP' && r.data.paramsMissing).length;
  const allLoaded = TESTS.every(t => perSource[t].loadOk);
  const earlierValid = [];
  for (const c of matching.cases) for (const t of TESTS) {
    const sel = c.selected[t];
    if (sel.status === 'unable') {
      const alt = c.superseded[t].find(r => r.status !== 'unable');
      if (alt) earlierValid.push({ combinedId: c.combinedId, test: t, selectedTs: sel.tsSGT, earlierTs: alt.tsSGT, earlierStatus: alt.status });
    }
  }
  return {
    perSource, allLoaded,
    reconcile: TESTS.every(t => perSource[t].reconciles),
    completeCount: matching.cases.length, partialCount: matching.partials.length,
    partials: matching.partials, duplicates: matching.duplicates, conflicts: matching.conflicts,
    excluded: exclusions, suggestions, earlierValid,
    variants: variantsReport(records, displayMap)
  };
}
