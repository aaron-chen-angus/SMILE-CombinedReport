/** Timestamp normalisation with range checks (spec 5.2). Pure functions. */
import { parseInstant, dayOf } from '../../util/time.js';

/**
 * Resolve the first usable timestamp from prioritised candidate columns.
 * @param {{field:string, value:unknown}[]} candidates in priority order
 * @param {{sheetLocaleDateOrder?:string, minValidDate?:string, maxFutureDays?:number}} cfg
 * @param {number} nowMs
 * @returns {{ok:true, date:Date, tsISO:string, testDay:string, tsField:string}|{ok:false, reason:string}}
 */
export function normaliseTimestamp(candidates, cfg, nowMs) {
  const minMs = cfg.minValidDate ? Date.parse(cfg.minValidDate + 'T00:00:00+08:00') : -Infinity;
  const maxMs = nowMs + (cfg.maxFutureDays ?? 1) * 86400000;
  let outOfRange = false;
  for (const c of candidates) {
    const d = parseInstant(c.value, { dateOrder: cfg.sheetLocaleDateOrder });
    if (!d) continue;
    const t = d.getTime();
    if (t < minMs || t > maxMs) { outOfRange = true; continue; }
    return { ok: true, date: d, tsISO: d.toISOString(), testDay: dayOf(d), tsField: c.field };
  }
  return { ok: false, reason: outOfRange ? 'TIME_OUT_OF_RANGE' : 'TIME_INVALID' };
}
