/** Template-driven talking points, max N per test, ordered by severity (spec 8.2). Pure. */
import { fill } from '../util/format.js';
import { evaluateSlur, slurSummary } from './slur.js';

const SIDE = { L: 'LEFT', R: 'RIGHT' };
const FLAG_TXT = { sig: 'flagged by the app', border: 'borderline', none: 'within range' };
const SEV = { sig: 3, border: 2, none: 0 };

function weakStrong(L, R) {
  if (L === null || R === null || Math.max(L, R) <= 0) return null;
  const weak = L < R ? 'L' : 'R';
  const pct = Math.round((Math.min(L, R) / Math.max(L, R)) * 100);
  return { weakSide: SIDE[weak], strongSide: SIDE[weak === 'L' ? 'R' : 'L'], pct };
}

function faPoints(r, ref) {
  const T = ref.tp.FA, d = r.data, m = d.metrics, c = d.composites, out = [];
  const add = (sev, text) => out.push({ sev, text });
  const ratioPoint = (tpl, base, ratio) => {
    const b = m[base], q = m[ratio];
    if (!b || !q) return;
    const ws = weakStrong(b.L, b.R);
    if (!ws || q.flag === 'none') return;
    add(SEV[q.flag] || 1, fill(tpl, { ...ws, flag: FLAG_TXT[q.flag] || q.flag }));
  };
  ratioPoint(T.smile, 'S01', 'S02');
  ratioPoint(T.pucker, 'P01', 'P02');
  if (c.pattern === 'central' && m.B02 && m.B02.value !== null) add(2, fill(T.browSymmetric, { B02: m.B02.value.toFixed(2) }));
  else ratioPoint(T.brow, 'B01', 'B02');
  const band = c.FAI === null ? '\u2014' : c.FAI >= ref.faRef.bands.sig ? 'flagged band' : c.FAI >= ref.faRef.bands.border ? 'borderline band' : 'within band';
  add(1, fill(T.composite, { fai: c.FAI === null ? '\u2014' : Math.round(c.FAI), band, pattern: (c.pattern || '\u2014').replace(/_/g, ' ') }));
  if (!out.some(o => o.sev >= 2)) add(0, T.none);
  if (d.q17 !== null && d.q17 < ref.tp.qualityNoteBelow) add(1.5, fill(T.quality, { q17: Math.round(d.q17) }));
  return out;
}

function spPoints(r, ref) {
  const T = ref.tp.SP, d = r.data, out = [];
  if (d.deviationIndex !== null) {
    const band = d.deviationIndex >= ref.rules.SP.flaggedAtOrAbove ? 'multiple outside' : d.deviationIndex >= ref.rules.SP.borderlineAtOrAbove ? 'borderline' : 'within';
    const doms = ref.spRef.domains.map(([k, l]) => ({ l, v: d.domains[k] })).filter(x => x.v !== null).sort((a, b) => a.v - b.v);
    out.push({ sev: 3, text: fill(T.di, { di: Math.round(d.deviationIndex), band, domain: doms[0] ? doms[0].l : '\u2014', score: doms[0] ? Math.round(doms[0].v) : '\u2014' }) });
  }
  const s = slurSummary(evaluateSlur(d, ref.slur));
  if (s.m) out.push({ sev: s.n ? 2.5 : 1, text: s.n ? fill(T.markers, { n: s.n, m: s.m, list: s.list.join(', ') }) : fill(T.markersNone, { m: s.m }) });
  const nOut = d.params.filter(p => p.flag === 'out').length;
  if (nOut) out.push({ sev: 2, text: fill(T.flags, { n: nOut }) });
  const lang = String(d.language || '').split('-')[0];
  if (ref.slur.tonalLanguages.includes(lang)) out.push({ sev: 0.5, text: fill(T.gating, { note: 'Tonal language: pitch (F0) markers are disabled and rate markers use English norms only.' }) });
  else if (lang && !ref.slur.englishCodes.includes(lang)) out.push({ sev: 0.5, text: fill(T.gating, { note: 'Rate markers use English norms only and are greyed out for this language.' }) });
  return out;
}

function plrPoints(r, ref) {
  const T = ref.tp.PLR, d = r.data, e = d.eyes, out = [];
  if (d.unreliable) out.push({ sev: 3, text: T.unreliable });
  out.push({ sev: d.indicator === 'asymmetric' ? 3 : 1, text: fill(T.indicator, { indicator: d.indicator || '\u2014', score: d.asymmetryScore === null ? '\u2014' : d.asymmetryScore.toFixed(1), thr: d.asymmetryThreshold ?? '\u2014' }) });
  if (d.anisocoriaMm !== null) {
    const a = ref.plrCtx.anisocoria;
    const context = d.anisocoriaMm <= a.commonMm ? 'within the commonly seen range' : d.anisocoriaMm <= a.mostHealthyMm ? 'within the range seen in most healthy people' : 'outside context range';
    const larger = e.left.baselineMm > e.right.baselineMm ? 'LEFT' : e.left.baselineMm < e.right.baselineMm ? 'RIGHT' : 'neither';
    out.push({ sev: d.anisocoriaMm > a.mostHealthyMm ? 2.5 : 0.5, text: fill(T.aniso, { aniso: d.anisocoriaMm.toFixed(1), context, larger }) });
  }
  const f0 = v => (v === null ? '\u2014' : Math.round(v)), f2 = v => (v === null ? '\u2014' : v.toFixed(2));
  out.push({ sev: 1, text: fill(T.constriction, { conL: f0(e.left.percentConstriction), conR: f0(e.right.percentConstriction), mcvL: f2(e.left.maxVelocity), mcvR: f2(e.right.maxVelocity) }) });
  return out;
}

function pdPoints(r, ref) {
  const T = ref.tp.PD, d = r.data, out = [];
  const label = ref.pdNorms.classificationLabels[d.classification] || d.classification || '\u2014';
  out.push({ sev: r.status === 'flagged' ? 3 : 1, text: fill(T.classification, { label }) });
  const arms = [['LEFT', d.arms.left], ['RIGHT', d.arms.right]].filter(([, a]) => a.maxDrift !== null).sort((a, b) => b[1].maxDrift - a[1].maxDrift);
  for (const [name, a] of arms.slice(0, 1)) {
    out.push({ sev: a.sustained ? 2.5 : 1, text: fill(T.arm, { arm: name, drift: (a.maxDrift * 100).toFixed(1), sustained: a.sustained ? 'sustained downward drift' : 'no sustained drift', pron: a.pronationDeg === null ? '\u2014' : a.pronationDeg.toFixed(1) }) });
  }
  const nl = ref.pdNorms.normLabels;
  if (d.norms.wristDrift || d.norms.palmRotation) out.push({ sev: d.norms.anyOutside ? 2 : 0.5, text: fill(T.norms, { wd: (nl[d.norms.wristDrift] || d.norms.wristDrift || '\u2014').toLowerCase(), pr: (nl[d.norms.palmRotation] || d.norms.palmRotation || '\u2014').toLowerCase() }) });
  if (d.quality && d.quality !== 'good') out.push({ sev: 1.5, text: fill(T.quality, { quality: d.quality.replace(/_/g, ' ') }) });
  return out;
}

const FN = { FA: faPoints, SP: spPoints, PLR: plrPoints, PD: pdPoints };

/**
 * Talking points for one record, sorted by severity, capped at tp.max.
 * @param {object} rec canonical record
 * @param {object} ref reference bundle {tp, rules, faRef, spRef, slur, plrCtx, pdNorms}
 * @returns {string[]}
 */
export function talkingPoints(rec, ref) {
  const f = FN[rec.test];
  if (!f) return [];
  return f(rec, ref).map((p, i) => ({ ...p, i })).sort((a, b) => b.sev - a.sev || a.i - b.i).slice(0, ref.tp.max).map(p => p.text);
}
