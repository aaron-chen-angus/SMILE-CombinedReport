/** Shared adapter logic: name + timestamp validation and the CanonicalRecord skeleton. Pure. */
import { classifyName } from '../normalise/names.js';
import { normaliseTimestamp } from '../normalise/time.js';
import { formatDateTime } from '../../util/time.js';

/**
 * Parse JSON from a sheet cell; '' or invalid gives null.
 * @param {unknown} s
 * @returns {any}
 */
export function parseJSON(s) {
  if (s === null || s === undefined) return null;
  const t = String(s).trim();
  if (!t) return null;
  try { return JSON.parse(t); } catch { return null; }
}

/**
 * Normalise gender strings to female|male|other|unspecified.
 * @param {unknown} v
 * @returns {'female'|'male'|'other'|'unspecified'}
 */
export function normGender(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (!s) return 'unspecified';
  if (s === 'm' || s === 'male' || s === 'man') return 'male';
  if (s === 'f' || s === 'female' || s === 'woman') return 'female';
  return 'other';
}

/**
 * Get a cell by exact header name (columns are bound by header, never position).
 * @param {Record<string,string>} row @param {string} name
 * @returns {string}
 */
export function cell(row, name) { const v = row[name]; return v === undefined || v === null ? '' : String(v); }

/**
 * Validate one source row and build the common part of a CanonicalRecord, or an exclusion.
 * @param {{test:string,row:Record<string,string>,index:number,nameCol:string,tsCols:string[],ctx:{cfg:object,aliasMap:Map,now:number}}} a
 * @returns {{record?:object, exclusion?:object}}
 */
export function prepare({ test, row, index, nameCol, tsCols, ctx }) {
  const sourceRowIndex = index + 2;
  const rawName = cell(row, nameCol);
  const tsCands = tsCols.map(f => ({ field: f, value: cell(row, f) }));
  const firstTs = (tsCands.find(c => c.value) || {}).value || '';
  const ex = reason => ({ exclusion: { test, sourceRowIndex, reason, rawName, rawTs: firstTs } });

  const synth = ctx.cfg.syntheticMarkers || [];
  const ver = ['appVersion', 'fa_app_version'].map(c => cell(row, c).toLowerCase()).join(' ');
  if (synth.some(m => ver.includes(m.toLowerCase()))) return ex('SYNTHETIC');

  const nm = classifyName(rawName, ctx.cfg, ctx.aliasMap);
  if (!nm.ok) return ex(nm.reason);
  const ts = normaliseTimestamp(tsCands, ctx.cfg, ctx.now);
  if (!ts.ok) return ex(ts.reason);

  return {
    record: {
      test, sourceRowIndex,
      rawName, cleanName: nm.cleanName, aliasedName: nm.aliasedName, matchKey: nm.matchKey,
      tsISO: ts.tsISO, tsMs: ts.date.getTime(), tsSGT: formatDateTime(ts.date, true), testDay: ts.testDay, tsField: ts.tsField,
      demographics: {}, status: 'unable', quality: { label: '' }, data: {}, raw: row
    }
  };
}

/**
 * Run an adapter's row mapper over a table.
 * @param {{header:string[],rows:Record<string,string>[]}} table
 * @param {(row:Record<string,string>, index:number)=>{record?:object,exclusion?:object}} mapRow
 * @returns {{records:object[], exclusions:object[]}}
 */
export function mapTable(table, mapRow) {
  const records = [], exclusions = [];
  (table.rows || []).forEach((row, i) => {
    let r;
    try { r = mapRow(row, i); } catch (e) {
      r = { exclusion: { test: '?', sourceRowIndex: i + 2, reason: 'ROW_ERROR', rawName: '', rawTs: '', error: e.message } };
    }
    if (r.record) records.push(r.record); else if (r.exclusion) exclusions.push(r.exclusion);
  });
  return { records, exclusions };
}
