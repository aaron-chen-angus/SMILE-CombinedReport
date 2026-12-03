/** Optional robust reader: SMILE Read API Apps Script (spec 12.1 mode 2, Appendix B). Returns raw values, no type inference. */
import { arraysToTable } from './csvParse.js';
import { emptyOptional } from './tables.js';

/** Read API table name → dashboard table key. The last three are optional detail tabs. */
const MAP = { fa: 'FA', spSessions: 'SPS', spParams: 'SPP', plr: 'PLR', pd: 'PD', faEmotions: 'FAE', plrTraces: 'PLRT', pdSeries: 'PDT' };
const OPTIONAL = new Set(['FAE', 'PLRT', 'PDT']);

/**
 * @param {object} appCfg app.config.json (uses dataSource.appsScriptUrl)
 * @returns {{mode:string, fetchAll:(onProgress?:Function)=>Promise<object>}}
 */
export function createAppsScriptSource(appCfg) {
  return {
    mode: 'appsScript',
    async fetchAll(onProgress = () => {}) {
      const url = appCfg.dataSource.appsScriptUrl;
      const tables = {}, status = {};
      Object.values(MAP).forEach(k => onProgress(k, { status: 'loading' }));
      try {
        if (!url) throw new Error('dataSource.appsScriptUrl is empty in config/app.config.json');
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const j = await r.json();
        if (!j.ok) throw new Error('Read API returned ok=false');
        for (const [k, key] of Object.entries(MAP)) {
          const src = j.tables && j.tables[k];
          if (!src || src.error) {
            tables[key] = { header: [], rows: [] };
            const err = (src && src.error) || 'missing table';
            status[key] = OPTIONAL.has(key) ? emptyOptional(err) : { ok: false, rows: 0, error: err };
            onProgress(key, status[key].ok ? { status: 'ok', rows: 0, note: status[key].note } : { status: 'error', error: err });
          } else {
            const t = arraysToTable(src); tables[key] = t; status[key] = { ok: true, rows: t.rows.length };
            onProgress(key, { status: 'ok', rows: t.rows.length });
          }
        }
      } catch (e) {
        for (const key of Object.values(MAP)) {
          tables[key] = { header: [], rows: [] };
          status[key] = OPTIONAL.has(key) ? emptyOptional(e.message) : { ok: false, rows: 0, error: e.message };
          onProgress(key, status[key].ok ? { status: 'ok', rows: 0, note: status[key].note } : { status: 'error', error: e.message });
        }
      }
      return { tables, status, fetchedAt: new Date().toISOString() };
    }
  };
}
