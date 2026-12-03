/** Default data source: Google gviz CSV from public sheets (spec 12.1 mode 1). */
import { parseCsv } from './csvParse.js';
import { tableKeys, checkSignature, emptyOptional } from './tables.js';

/**
 * Build the gviz CSV URL for a source definition.
 * @param {{sheetId:string, tab:string|null, gid:number|null}} s
 * @returns {string}
 */
export function gvizUrl(s) {
  const base = `https://docs.google.com/spreadsheets/d/${s.sheetId}/gviz/tq?tqx=out:csv`;
  return s.tab ? `${base}&sheet=${encodeURIComponent(s.tab)}` : `${base}&gid=${s.gid ?? 0}`;
}

async function fetchText(url, timeoutMs) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.text();
  } finally { clearTimeout(timer); }
}

/**
 * Create the gviz data source.
 * @param {object} appCfg app.config.json
 * @param {object} sources sources.json
 * @returns {{mode:string, fetchAll:(onProgress?:Function)=>Promise<object>}}
 */
export function createGvizSource(appCfg, sources) {
  return {
    mode: 'gviz',
    /** @param {(key:string, state:{status:string, rows?:number, error?:string})=>void} [onProgress] */
    async fetchAll(onProgress = () => {}) {
      const tables = {}, status = {};
      await Promise.all(tableKeys(sources).map(async key => {
        const def = sources[key];
        onProgress(key, { status: 'loading' });
        try {
          const text = await fetchText(gvizUrl(def), appCfg.dataSource.fetchTimeoutMs);
          if (/^\s*<(!doctype|html)/i.test(text)) throw new Error('Sheet is not public or the tab was not found');
          const t = parseCsv(text);
          // gviz silently returns the FIRST tab when a tab name does not exist, so check the header.
          checkSignature(t, def);
          tables[key] = t; status[key] = { ok: true, rows: t.rows.length };
          onProgress(key, { status: 'ok', rows: t.rows.length });
        } catch (e) {
          const msg = e.name === 'AbortError' ? 'Timed out' : e.message;
          if (def.optional) {
            tables[key] = { header: [], rows: [] }; status[key] = emptyOptional(msg);
            onProgress(key, { status: 'ok', rows: 0, note: status[key].note });
          } else {
            tables[key] = { header: [], rows: [] }; status[key] = { ok: false, rows: 0, error: msg };
            onProgress(key, { status: 'error', error: msg });
          }
        }
      }));
      return { tables, status, fetchedAt: new Date().toISOString() };
    }
  };
}
