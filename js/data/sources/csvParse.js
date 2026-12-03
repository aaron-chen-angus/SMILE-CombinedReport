/** Shared CSV parsing (PapaParse global from /vendor). Output: {header, rows} with string cell values. */

/**
 * Parse CSV text into a table. Header names are trimmed. Every cell is a string ('' when empty).
 * @param {string} text
 * @returns {{header:string[], rows:Record<string,string>[]}}
 */
export function parseCsv(text) {
  const P = globalThis.Papa;
  if (!P) throw new Error('PapaParse is not loaded');
  const p = P.parse(String(text).replace(/^\uFEFF/, ''), {
    header: true, skipEmptyLines: 'greedy', transformHeader: h => String(h).trim()
  });
  const header = p.meta.fields || [];
  const rows = p.data.map(r => {
    const o = {};
    for (const k of header) o[k] = r[k] === undefined || r[k] === null ? '' : String(r[k]);
    return o;
  });
  return { header, rows };
}

/**
 * Convert an array-of-arrays table (Apps Script JSON) to {header, rows}. Dates arrive as ISO strings.
 * @param {{header:string[], rows:any[][]}} t
 * @returns {{header:string[], rows:Record<string,string>[]}}
 */
export function arraysToTable(t) {
  const header = (t.header || []).map(h => String(h).trim());
  const rows = (t.rows || []).map(arr => {
    const o = {};
    header.forEach((k, i) => { const v = arr[i]; o[k] = v === undefined || v === null ? '' : String(v); });
    return o;
  });
  return { header, rows };
}
