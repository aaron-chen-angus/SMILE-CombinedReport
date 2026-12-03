/** PLR adapter: first-tab row -> CanonicalRecord (spec 2.3). */
import { prepare, mapTable, parseJSON, normGender, cell } from './common.js';
import { toNum } from '../../util/num.js';
import { toBool } from '../../util/bool.js';

/** Per-eye source suffix -> canonical field. */
export const PLR_EYE_FIELDS = {
  baselineMm: 'baselineMm', minMm: 'minMm', percentConstriction: 'percentConstriction', latencyMs: 'latencyMs',
  meanVelocity: 'meanVelocity', maxVelocity: 'maxVelocity'
};

function eye(row, side) {
  const e = {};
  for (const [suf, f] of Object.entries(PLR_EYE_FIELDS)) e[f] = toNum(row[`${side}_${suf}`]);
  e.reliable = toBool(row[`${side}_reliable`]);
  const tr = parseJSON(row[`${side}_trace`]);
  e.trace = Array.isArray(tr) ? tr : null;
  return e;
}

/**
 * Adapt the PLR table.
 * @param {{header:string[],rows:Record<string,string>[]}} table
 * @param {{cfg:object, aliasMap:Map, now:number}} ctx
 * @returns {{records:object[], exclusions:object[]}}
 */
export function adaptPLR(table, ctx) {
  return mapTable(table, (row, index) => {
    const p = prepare({ test: 'PLR', row, index, nameCol: 'name', tsCols: ['testTakenAt', 'createdAt'], ctx });
    if (!p.record) return p;
    const r = p.record;
    const right = eye(row, 'right'), left = eye(row, 'left');
    const both = (a, b) => (a !== null && b !== null ? Math.abs(a - b) : null);
    const baselineMs = toNum(row.baselineMs);
    const unreliable = toBool(row.unreliable);
    r.appVersion = cell(row, 'appVersion') || undefined;
    r.demographics = { age: toNum(row.age) ?? undefined, gender: normGender(row.gender) };
    r.quality = { label: unreliable ? 'Unreliable' : 'Reliable', reliable: unreliable === null ? undefined : !unreliable };
    r.data = {
      indicator: cell(row, 'indicator').toLowerCase(),
      asymmetryScore: toNum(row.asymmetryScore), asymmetryThreshold: toNum(row.asymmetryThreshold),
      unreliable, stimulusDelivered: toBool(row.stimulusDelivered),
      eyes: { right, left },
      protocol: baselineMs === null ? null : { baselineMs, stimulusMs: toNum(row.stimulusMs), redilationMs: toNum(row.redilationMs), order: cell(row, 'eyeOrder') },
      anisocoriaMm: both(left.baselineMm, right.baselineMm),
      deltaCon: both(left.percentConstriction, right.percentConstriction),
      deltaACV: both(left.meanVelocity, right.meanVelocity)
    };
    return { record: r };
  });
}
