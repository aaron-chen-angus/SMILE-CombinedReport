/** Cross-test synthesis sentence (spec 7.7, 8.3). Deterministic; never a score or probability. Pure. */
import { fill } from '../util/format.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];

/**
 * Lateralised side of the face finding (patient's side), or null.
 * @param {object} fa FA record
 * @returns {'L'|'R'|null}
 */
export function faceSide(fa) {
  const c = fa && fa.data.composites;
  if (!c || !c.pattern || c.pattern === 'none') return null;
  return c.affectedSide === 'L' || c.affectedSide === 'R' ? c.affectedSide : null;
}

/**
 * Lateralised side of the arm finding (patient's side), or null.
 * @param {object} pd PD record @param {object} pdNorms config/reference/pd-norms.json
 * @returns {'L'|'R'|null}
 */
export function armSide(pd, pdNorms) {
  if (!pd) return null;
  const d = pd.data;
  const s = pdNorms.classificationSide[d.classification];
  if (s) return s;
  if (d.classification === 'drift_without_clear_pronation') {
    const L = d.arms.left.sustained === true, R = d.arms.right.sustained === true;
    if (d.assessedArm === 'left' && L) return 'L';
    if (d.assessedArm === 'right' && R) return 'R';
    if (L !== R) return L ? 'L' : 'R';
  }
  return null;
}

/**
 * Build the synthesis for a combined case.
 * @param {object} cs CombinedCase
 * @param {{rules:object, pdNorms:object}} ref
 * @returns {{flagged:number, borderline:number, faceSide:string|null, armSide:string|null, concordance:'concordant'|'discordant'|null, sentence:string, suffix:string}}
 */
export function synthesise(cs, ref) {
  const sy = ref.rules.synthesis;
  const st = TESTS.map(t => cs.selected[t]?.status);
  const flagged = st.filter(s => s === 'flagged').length;
  const borderline = st.filter(s => s === 'borderline').length;
  const fSide = cs.selected.FA && cs.selected.FA.status !== 'within' ? faceSide(cs.selected.FA) : null;
  const aSide = cs.selected.PD && cs.selected.PD.status !== 'within' ? armSide(cs.selected.PD, ref.pdNorms) : null;
  const parts = [flagged || borderline ? fill(sy.countSentence, { flagged, borderline }) : sy.noneFlagged];
  let concordance = null;
  if (fSide && aSide) {
    concordance = fSide === aSide ? 'concordant' : 'discordant';
    const txt = concordance === 'concordant'
      ? fill(sy.concordant, { side: sy.sideNames[fSide] })
      : fill(sy.discordant, { faceSide: sy.sideNames[fSide], armSide: sy.sideNames[aSide] });
    parts.push(txt.charAt(0).toUpperCase() + txt.slice(1) + '.');
  } else if (fSide) parts.push(`Face finding on the patient's ${sy.sideNames[fSide]} side; arm not lateralised.`);
  else if (aSide) parts.push(`Arm finding on the patient's ${sy.sideNames[aSide]} side; face not lateralised.`);
  const plr = cs.selected.PLR;
  if (plr && plr.data.anisocoriaMm !== null && plr.status !== 'unable') {
    const e = plr.data.eyes;
    const larger = e.left.baselineMm > e.right.baselineMm ? 'LEFT' : e.left.baselineMm < e.right.baselineMm ? 'RIGHT' : null;
    if (larger && plr.status !== 'within') parts.push(`Pupils: the patient's ${larger} pupil is larger by ${plr.data.anisocoriaMm.toFixed(1)} mm (non-lateralising).`);
  }
  return { flagged, borderline, faceSide: fSide, armSide: aSide, concordance, sentence: parts.join(' '), suffix: sy.suffix };
}
