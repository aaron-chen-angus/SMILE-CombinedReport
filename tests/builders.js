/** Build minimal raw tables from compact tuples so matching tests stay readable. */
import { buildDataset } from '../js/data/pipeline.js';
import { loadCfg, loadJSON } from './helpers.js';

/**
 * @param {[string,string,string,object?][]} list [test, name, isoTimestamp, extraColumns]
 * @param {object} [over] config overrides
 * @param {object} [aliases]
 * @returns {Promise<object>} dataset
 */
export async function quick(list, over = {}, aliases = {}) {
  const { cfg, status, now } = await loadCfg();
  const faRef = await loadJSON('config/reference/fa-metrics.json');
  const T = { FA: { header: [], rows: [] }, SPS: { header: [], rows: [] }, SPP: { header: [], rows: [] }, PLR: { header: [], rows: [] }, PD: { header: [], rows: [] } };
  let n = 0;
  for (const [test, name, ts, extra = {}] of list) {
    n++;
    if (test === 'FA') T.FA.rows.push({ participant_name: name, M03_timestamp: ts, C11_indicator: 'green', Q17_quality: '90', ...extra });
    if (test === 'SP') T.SPS.rows.push({ participant: name, recordedAt: ts, sessionId: `${name}__${ts}__${n}`, deviationIndex: '10', ...extra });
    if (test === 'PLR') T.PLR.rows.push({ name, testTakenAt: ts, appVersion: '1.0.0', indicator: 'symmetric', unreliable: 'FALSE', stimulusDelivered: 'TRUE', ...extra });
    if (test === 'PD') T.PD.rows.push({ 'Participant Name': name, 'Test Date/Time': ts, 'Overall Classification': 'no_significant_drift', Quality: 'good', ...extra });
  }
  // give every SP session a parameter row so it is not "paramsMissing"
  for (const s of T.SPS.rows) T.SPP.rows.push({ sessionId: s.sessionId, parameter: 'fcr', value: '0.9', flag: 'ok', task: 'read' });
  return buildDataset({ tables: T, status: {} }, { cfg: { ...cfg, ...over }, rules: status, aliases, faRef: faRef, now });
}

/** Four tests for one person on one SGT morning. */
export function four(names, base = '2026-11-27') {
  const [a, b, c, d] = Array.isArray(names) ? names : [names, names, names, names];
  return [['FA', a, `${base}T01:00:00Z`], ['SP', b, `${base}T01:10:00Z`], ['PLR', c, `${base}T01:20:00Z`], ['PD', d, `${base}T01:30:00Z`]];
}
