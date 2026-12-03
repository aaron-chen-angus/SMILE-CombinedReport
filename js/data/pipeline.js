/** Pure data pipeline: raw tables -> dataset (records, cases, integrity). No DOM; reusable server-side (spec 13). */
import { adaptFA } from './adapters/fa.js';
import { adaptSpeech } from './adapters/speech.js';
import { adaptPLR } from './adapters/plr.js';
import { adaptPD } from './adapters/pd.js';
import { buildAliasMap, buildDisplayMap } from './normalise/names.js';
import { buildCases } from './matching.js';
import { computeSuggestions } from './suggestions.js';
import { buildIntegrity } from './integrity.js';
import { computeStatus } from '../interpret/status.js';
import { attachDetail } from './detail.js';

const EMPTY = { header: [], rows: [] };

/**
 * Build the whole dataset from raw source tables.
 * @param {{tables:object, status:object, fetchedAt?:string}} raw output of a DataSource
 * @param {{cfg:object, rules:object, aliases:object, faRef?:object, now?:number}} ctx
 * @returns {object} dataset
 */
export function buildDataset(raw, ctx) {
  const { cfg, rules } = ctx;
  const now = ctx.now ?? Date.now();
  const aliasMap = buildAliasMap(ctx.aliases);
  const a = { cfg, aliasMap, now, emotionOrder: ctx.faRef && ctx.faRef.emotionOrder };
  const t = { FA: EMPTY, SPS: EMPTY, SPP: EMPTY, PLR: EMPTY, PD: EMPTY, FAE: EMPTY, PLRT: EMPTY, PDT: EMPTY, ...raw.tables };
  const fa = adaptFA(t.FA, a), sp = adaptSpeech(t.SPS, t.SPP, a), plr = adaptPLR(t.PLR, a), pd = adaptPD(t.PD, a);
  const records = [...fa.records, ...sp.records, ...plr.records, ...pd.records];
  const detail = attachDetail(records, t);
  const exclusions = [...fa.exclusions, ...sp.exclusions, ...plr.exclusions, ...pd.exclusions];
  for (const r of records) { const s = computeStatus(r, rules); r.status = s.status; r.statusReason = s.reason; r.dashboardRule = !!s.dashboardRule; }
  const displayMap = buildDisplayMap(records);
  const matching = buildCases(records, cfg, displayMap);
  const suggestions = computeSuggestions(matching.partials, cfg);
  const integrity = buildIntegrity({ tables: t, status: raw.status || {}, records, exclusions, matching, suggestions, displayMap, orphanParams: sp.orphanParams });
  integrity.detail = detail;
  return {
    records, exclusions, displayMap, cases: matching.cases, partials: matching.partials, suggestions, integrity,
    tables: t, status: raw.status || {}, fetchedAt: raw.fetchedAt || new Date().toISOString(), builtAt: new Date(now).toISOString()
  };
}
