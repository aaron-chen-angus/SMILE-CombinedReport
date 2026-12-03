/** Slur markers vs published control/impaired distributions (spec 7.4, speechsignal slur.js). Pure. LRs are NEVER combined. */

/**
 * Normal probability density.
 * @param {number} x @param {number} m @param {number} sd
 * @returns {number}
 */
export function gaussPdf(x, m, sd) {
  const z = (x - m) / sd;
  return Math.exp(-0.5 * z * z) / (sd * Math.sqrt(2 * Math.PI));
}

/**
 * Likelihood ratio impaired:control for a single value.
 * @param {number} x @param {{ctrl:{m:number,sd:number}, dys:{m:number,sd:number}}} mk
 * @returns {number}
 */
export function likelihoodRatio(x, mk) {
  const c = gaussPdf(x, mk.ctrl.m, mk.ctrl.sd);
  const d = gaussPdf(x, mk.dys.m, mk.dys.sd);
  if (c === 0) return d === 0 ? 1 : Infinity;
  return d / c;
}

/**
 * Badge for an LR.
 * @param {number} lr @param {{resemblesControlBelowLR:number, resemblesImpairedAboveLR:number}} b
 * @returns {'control'|'overlap'|'impaired'}
 */
export function badgeFor(lr, b) {
  if (lr >= b.resemblesImpairedAboveLR) return 'impaired';
  if (lr <= b.resemblesControlBelowLR) return 'control';
  return 'overlap';
}

function paramValue(params, key, tasks) {
  for (const t of tasks) {
    const p = params.find(q => q.parameter === key && q.task === t && q.value !== null);
    if (p) return p.value;
  }
  const any = params.find(q => q.parameter === key && q.value !== null);
  return any ? any.value : null;
}

/**
 * Evaluate all six slur markers for a speech record.
 * @param {object} sp SPData
 * @param {object} slurCfg config/reference/sp-slur.json
 * @returns {{id:string,label:string,unit:string,value:number|null,lr:number|null,badge:string|null,gated:string|null,eligible:boolean,marker:object}[]}
 */
export function evaluateSlur(sp, slurCfg) {
  const lang = String(sp.language || '').toLowerCase().split('-')[0];
  const isEn = slurCfg.englishCodes.includes(lang);
  return slurCfg.markers.map(mk => {
    let value = null, gated = null;
    if (mk.source.kind === 'wpm') value = sp.wpm ?? null;
    else value = paramValue(sp.params || [], mk.source.key, slurCfg.preferredTasks);
    if (mk.id === 'cpps' && value !== null && sp.cppsOffset !== null && sp.cppsOffset !== undefined) value = value + sp.cppsOffset;
    if (mk.enOnly && !isEn) gated = 'English norms only';
    else if (mk.needsCalibration && (sp.cppsOffset === null || sp.cppsOffset === undefined)) gated = 'needs Praat calibration';
    if (value === null && !gated) gated = mk.source.kind === 'wpm' ? 'not captured' : 'not measured';
    const lr = value === null ? null : likelihoodRatio(value, mk);
    const badge = lr === null ? null : badgeFor(lr, slurCfg.badges);
    return { id: mk.id, label: mk.label, unit: mk.unit, value, lr, badge, gated, eligible: !gated && value !== null, marker: mk };
  });
}

/**
 * Summary counts: n eligible markers resembling impaired out of m eligible.
 * @param {ReturnType<typeof evaluateSlur>} rows
 * @returns {{n:number, m:number, list:string[]}}
 */
export function slurSummary(rows) {
  const el = rows.filter(r => r.eligible);
  const imp = el.filter(r => r.badge === 'impaired');
  return { n: imp.length, m: el.length, list: imp.map(r => r.label) };
}
