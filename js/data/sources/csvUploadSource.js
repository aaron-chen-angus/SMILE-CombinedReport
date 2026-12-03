/** Offline mode: operator drops the CSV exports; each file is identified by its header signature (spec 12.1 mode 3). */
import { parseCsv } from './csvParse.js';
import { tableKeys, emptyOptional } from './tables.js';

/**
 * Identify which source table a header belongs to (the most specific full signature match wins).
 * @param {string[]} header
 * @param {object} sources sources.json
 * @returns {string|null} FA|SPS|SPP|PLR|PD|FAE|PLRT|PDT
 */
export function detectTable(header, sources) {
  const set = new Set(header);
  let best = null, bestScore = 0;
  for (const key of tableKeys(sources)) {
    const sig = sources[key].signature;
    const hit = sig.filter(c => set.has(c)).length;
    if (hit === sig.length && hit > bestScore) { best = key; bestScore = hit; }
  }
  return best;
}

/**
 * Build a data source from uploaded File objects (or {name,text} pairs).
 * @param {object} sources sources.json
 * @param {(File|{name:string,text:string})[]} files
 * @returns {{mode:string, fetchAll:(onProgress?:Function)=>Promise<object>}}
 */
export function createCsvUploadSource(sources, files) {
  return {
    mode: 'csvUpload',
    async fetchAll(onProgress = () => {}) {
      const tables = {}, status = {};
      for (const key of tableKeys(sources)) {
        tables[key] = { header: [], rows: [] };
        status[key] = sources[key].optional ? emptyOptional('TAB_NOT_CREATED') : { ok: false, rows: 0, error: 'No file matched' };
      }
      for (const f of files) {
        const text = typeof f.text === 'string' ? f.text : await f.text();
        let t; try { t = parseCsv(text); } catch (e) { continue; }
        const key = detectTable(t.header, sources);
        if (!key) continue;
        tables[key] = t; status[key] = { ok: true, rows: t.rows.length, file: f.name };
        onProgress(key, { status: 'ok', rows: t.rows.length });
      }
      for (const key of tableKeys(sources)) if (status[key].optional && !status[key].file) onProgress(key, { status: 'ok', rows: 0, note: status[key].note });
      return { tables, status, fetchedAt: new Date().toISOString() };
    }
  };
}
