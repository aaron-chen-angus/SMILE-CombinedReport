/** CSV builders (spec 10). Pure: return strings; the UI triggers downloads. */
import { ddmmyyyy, formatDateTime } from '../util/time.js';
import { synthesise } from '../interpret/synthesis.js';
import { wordMatch } from '../interpret/wordMatch.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];
const NUMERIC = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;

/**
 * Formula-injection guard (spec 10.4): prefix ' when a cell starts with = + - @ TAB CR, except pure numbers.
 * @param {unknown} v
 * @returns {string}
 */
export function guardCell(v) {
  const s = v === null || v === undefined ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s) && !NUMERIC.test(s)) return "'" + s;
  return s;
}

/**
 * RFC 4180 quoting with every field quoted.
 * @param {unknown} v
 * @returns {string}
 */
export function quote(v) { return '"' + guardCell(v).replace(/"/g, '""') + '"'; }

/**
 * Serialise rows to CSV text with BOM and CRLF.
 * @param {string[]} header @param {unknown[][]} rows @param {{bom?:boolean, eol?:string}} [o]
 * @returns {string}
 */
export function toCsv(header, rows, o = {}) {
  const eol = o.eol || '\r\n';
  const body = [header, ...rows].map(r => r.map(quote).join(',')).join(eol) + eol;
  return (o.bom === false ? '' : '\uFEFF') + body;
}

/**
 * Header sanitiser for prefixed source columns: arrow becomes "to", other punctuation and spaces become "_".
 * @param {string} h
 * @returns {string}
 */
export function sanitiseHeader(h) {
  return String(h).replace(/\u2192/g, ' to ').replace(/[^A-Za-z0-9_]+/g, '_').replace(/_+/g, '_').replace(/^_|_$/g, '');
}

/**
 * Union of speech parameter keys across cases, in reference.js order then alphabetical.
 * @param {object[]} cases @param {object} spRef
 * @returns {string[]}
 */
export function speechParamKeys(cases, spRef) {
  const seen = new Set();
  for (const c of cases) for (const p of c.selected.SP.data.params) if (p.parameter) seen.add(p.parameter);
  const order = Object.keys(spRef.ref);
  return [...seen].sort((a, b) => {
    const ia = order.indexOf(a), ib = order.indexOf(b);
    return (ia < 0 ? 1e6 : ia) - (ib < 0 ? 1e6 : ib) || a.localeCompare(b);
  });
}

const PARAM_FIELDS = ['value', 'unit', 'z', 'flag', 'task', 'provisional'];

/**
 * Column layout of the wide CSV.
 * @param {object} ds dataset @param {object[]} cases @param {object} C bundle
 * @returns {{header:string[], parts:{key:number, selection:number, FA:number, SP:number, SPparams:number, PLR:number, PD:number, derived:number}, paramKeys:string[], src:object}}
 */
export function wideLayout(ds, cases, C) {
  const key = ['combined_id', 'display_name', 'match_key', 'test_day_sgt', 'test_day_ddmmyyyy', 'age_consensus', 'gender_consensus', 'demographic_conflicts', 'span_minutes', 'warnings'];
  const sel = TESTS.flatMap(t => ['selected_ts_sgt', 'ts_field', 'source_row', 'raw_name', 'attempts_that_day', 'status'].map(f => `${t}__${f}`));
  const src = { FA: ds.tables.FA.header, SP: ds.tables.SPS.header, PLR: ds.tables.PLR.header, PD: ds.tables.PD.header };
  const paramKeys = speechParamKeys(cases, C.spRef);
  const pcols = paramKeys.flatMap(k => PARAM_FIELDS.map(f => `SP__p__${k}__${f}`));
  const der = ['DER__plr_anisocoria_mm', 'DER__sp_word_match_pct', 'DER__fa_status', 'DER__sp_status', 'DER__plr_status', 'DER__pd_status', 'DER__synthesis'];
  const header = [...key, ...sel,
    ...src.FA.map(h => `FA__${sanitiseHeader(h)}`), ...src.SP.map(h => `SP__${sanitiseHeader(h)}`), ...pcols,
    ...src.PLR.map(h => `PLR__${sanitiseHeader(h)}`), ...src.PD.map(h => `PD__${sanitiseHeader(h)}`), ...der];
  return { header, paramKeys, src, parts: { key: key.length, selection: sel.length, FA: src.FA.length, SP: src.SP.length, SPparams: pcols.length, PLR: src.PLR.length, PD: src.PD.length, derived: der.length } };
}

function sortCases(cases) {
  return [...cases].sort((a, b) => b.testDay.localeCompare(a.testDay) || a.displayName.localeCompare(b.displayName));
}

/**
 * Build the wide CSV (one row per complete case).
 * @param {object} ds dataset @param {object[]} cases @param {object} C bundle
 * @returns {{text:string, header:string[], rows:string[][], layout:object}}
 */
export function buildWideCsv(ds, cases, C) {
  const L = wideLayout(ds, cases, C);
  const rows = sortCases(cases).map(c => {
    const r = [c.combinedId, c.displayName, c.matchKey, c.testDay, ddmmyyyy(c.testDay), c.demographics.age ?? '', c.demographics.gender ?? '', c.demographics.conflicts.join('; '), c.spanMinutes, c.warnings.join('|')];
    for (const t of TESTS) { const s = c.selected[t]; r.push(s.tsSGT, s.tsField, s.sourceRowIndex, s.rawName, 1 + c.superseded[t].length, s.status); }
    for (const h of L.src.FA) r.push(c.selected.FA.raw[h] ?? '');
    for (const h of L.src.SP) r.push(c.selected.SP.raw[h] ?? '');
    const params = c.selected.SP.data.params;
    for (const k of L.paramKeys) {
      const p = params.find(q => q.parameter === k && q.task === 'read') || params.find(q => q.parameter === k);
      for (const f of PARAM_FIELDS) r.push(p ? (f === 'provisional' ? (p.provisional ? '1' : '0') : p[f] ?? '') : '');
    }
    for (const h of L.src.PLR) r.push(c.selected.PLR.raw[h] ?? '');
    for (const h of L.src.PD) r.push(c.selected.PD.raw[h] ?? '');
    const sp = c.selected.SP.data;
    const wm = wordMatch(sp.script, sp.transcripts.read, sp.language, C.app.wordMatch);
    const an = c.selected.PLR.data.anisocoriaMm;
    r.push(an === null ? '' : an.toFixed(2), wm.pct ?? '', ...TESTS.map(t => c.selected[t].status), synthesise(c, C).sentence);
    return r.map(v => (v === null || v === undefined ? '' : String(v)));
  });
  return { text: toCsv(L.header, rows, C.app.csv), header: L.header, rows, layout: L };
}

/**
 * Long format: combined_id, test, field, value, unit, flag.
 * @param {object[]} cases @param {object} C
 * @returns {string}
 */
export function buildLongCsv(cases, C) {
  const rows = [];
  const unitOf = Object.fromEntries(C.faRef.metrics.map(m => [m.id, m.unit]));
  for (const c of sortCases(cases)) {
    for (const t of TESTS) {
      const raw = c.selected[t].raw;
      for (const [k, v] of Object.entries(raw)) {
        if (v === '' || v === null || v === undefined) continue;
        let unit = '', flag = '';
        const m = t === 'FA' && /^([A-Z]\d{2})_(value|L|R)$/.exec(k);
        if (m) { unit = unitOf[m[1]] || ''; flag = raw[`${m[1]}_flag`] || ''; }
        rows.push([c.combinedId, t, k, v, unit, flag]);
      }
      if (t === 'SP') for (const p of c.selected.SP.data.params) rows.push([c.combinedId, 'SP', `p:${p.parameter}:${p.task}`, p.value ?? '', p.unit, p.flag]);
    }
  }
  return toCsv(['combined_id', 'test', 'field', 'value', 'unit', 'flag'], rows, C.app.csv);
}

/**
 * Integrity report CSV: one row per finding.
 * @param {object} integ dataset.integrity @param {object} C
 * @returns {string}
 */
export function buildIntegrityCsv(integ, C) {
  const rows = [];
  for (const [t, s] of Object.entries(integ.perSource)) rows.push(['SOURCE', t, '', '', '', `rows=${s.rows}; valid=${s.valid}; excluded=${s.excluded}; unique_people=${s.uniquePeople}; reconciles=${s.reconciles}`]);
  for (const e of integ.excluded) rows.push(['EXCLUDED', e.test, e.sourceRowIndex, e.rawName, e.rawTs, e.reason]);
  for (const p of integ.partials) rows.push(['PARTIAL', p.present.join('+'), '', p.displayName, p.testDay, `missing ${p.missing.join(', ')}`]);
  for (const d of integ.duplicates) rows.push(['DUPLICATE', d.test, d.records.map(r => r.sourceRowIndex).join('|'), d.displayName, d.testDay, `${d.count} attempts: ${d.records.map(r => formatDateTime(r.tsMs, true)).join(', ')}`]);
  for (const c of integ.conflicts) rows.push([c.kind, c.test, '', c.displayName, c.testDay, c.detail]);
  for (const s of integ.suggestions) for (const k of s.candidates) rows.push(['SUGGESTED_MERGE', s.test, k.sourceRowIndex, k.name, s.testDay, `${k.name} -> ${s.displayName} (${k.reasons.join('; ')})`]);
  return toCsv(['kind', 'test', 'source_row', 'name', 'timestamp_or_day', 'detail'], rows, C.app.csv);
}
