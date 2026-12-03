/**
 * Detail tabs (Phase 0 patches) → canonical records. Pure, no DOM.
 * FA "Emotions" (per procedure), PLR "Traces" (per eye, 20 Hz), PD "TimeSeries" (per arm, 5 Hz).
 * Each detail row is linked to its main-tab row by an ID column, with a timestamp + name fallback.
 * Values already present in the main row (legacy JSON columns) are never overwritten.
 */
import { parseInstant } from '../util/time.js';
import { toNum } from '../util/num.js';
import { matchKeyOf } from './normalise/names.js';

const EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised'];

/** PD tab column → canonical series key. Exported for the technical manual and tests. */
export const PD_SERIES_COLUMNS = {
  'Wrist Drift (norm)': 'drift', 'Palm Rotation (deg)': 'palm', 'Elbow Flexion (deg)': 'elbow',
  'Arm-to-Torso (deg)': 'armTorso', 'Finger Curl': 'fingerCurl', 'Finger Spread': 'fingerSpread',
  'Wrist Tremor Amp': 'tremor', 'Elbow Drift (norm)': 'elbowDrift', 'Stability': 'stability'
};

const s = v => (v === undefined || v === null ? '' : String(v).trim());

/**
 * Normalise a timestamp cell to a comparable key (epoch ms), falling back to the trimmed text.
 * @param {unknown} v
 * @returns {string}
 */
export function tsKey(v) {
  const d = parseInstant(s(v));
  return d ? String(d.getTime()) : s(v);
}

function group(rows, keyFn) {
  const m = new Map();
  for (const r of rows || []) {
    for (const k of keyFn(r)) {
      if (!k) continue;
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
  }
  return m;
}

const faKeys = r => [s(r.submitted_at) && 'S:' + tsKey(r.submitted_at), s(r.M03_timestamp) && `M:${tsKey(r.M03_timestamp)}|${matchKeyOf(r.participant_name)}`];
const plrKeys = r => [s(r.createdAt) && 'C:' + tsKey(r.createdAt), s(r.testTakenAt) && `T:${tsKey(r.testTakenAt)}|${matchKeyOf(r.name)}`];
const pdKeys = r => [s(r['Assessment ID']) && 'A:' + s(r['Assessment ID']), s(r['Test Date/Time']) && `T:${tsKey(r['Test Date/Time'])}|${matchKeyOf(r['Participant Name'])}`];

function lookup(map, keys) {
  for (const k of keys) if (k && map.has(k)) return map.get(k);
  return null;
}

/**
 * FA Emotions rows → {phaseEmotion, phaseDominant, phaseSamples}.
 * @param {Record<string,string>[]} rows
 * @returns {{phaseEmotion:object, phaseDominant:object, phaseSamples:object}|null}
 */
export function faFromRows(rows) {
  const phaseEmotion = {}, phaseDominant = {}, phaseSamples = {};
  for (const r of rows) {
    const ph = s(r.phase);
    if (!ph) continue;
    phaseEmotion[ph] = Object.fromEntries(EMOTIONS.map(k => { const v = toNum(r[`${k}_pct`]); return [k, v === null ? null : v / 100]; }));
    if (s(r.dominant)) phaseDominant[ph] = { [s(r.dominant)]: toNum(r.dominant_pct) };
    phaseSamples[ph] = toNum(r.n_samples);
  }
  return Object.keys(phaseEmotion).length ? { phaseEmotion, phaseDominant, phaseSamples } : null;
}

/**
 * PLR Traces rows → per-eye traces and protocol timing.
 * @param {Record<string,string>[]} rows
 * @returns {{right:[number,number|null][]|null, left:[number,number|null][]|null, protocol:object|null}}
 */
export function plrFromRows(rows) {
  const out = { right: [], left: [] };
  for (const r of rows) {
    const eye = s(r.eye).toLowerCase();
    const t = toNum(r.t_ms);
    if (!out[eye] || t === null) continue;
    out[eye].push([t, toNum(r.diameter_mm)]);
  }
  for (const e of ['right', 'left']) out[e].sort((a, b) => a[0] - b[0]);
  const first = rows[0] || {};
  const baselineMs = toNum(first.baselineMs);
  return {
    right: out.right.length ? out.right : null, left: out.left.length ? out.left : null,
    protocol: baselineMs === null ? null : { baselineMs, stimulusMs: toNum(first.stimulusMs), redilationMs: toNum(first.redilationMs), order: s(first.eyeOrder) }
  };
}

/**
 * PD TimeSeries rows → series {hz, t, L{...}, R{...}, onset}.
 * @param {Record<string,string>[]} rows @param {{L:number|null, R:number|null}} onset
 * @returns {object|null}
 */
export function pdFromRows(rows, onset) {
  const byArm = { L: new Map(), R: new Map() };
  const times = new Set();
  for (const r of rows) {
    const arm = /^l/i.test(s(r.Arm)) ? 'L' : /^r/i.test(s(r.Arm)) ? 'R' : null;
    const t = toNum(r['Time (s)']);
    if (!arm || t === null) continue;
    byArm[arm].set(t, r); times.add(t);
  }
  if (!times.size) return null;
  const t = [...times].sort((a, b) => a - b);
  const series = { hz: 5, t, L: {}, R: {}, onset, source: 'TimeSeries tab' };
  for (const arm of ['L', 'R']) {
    for (const [col, key] of Object.entries(PD_SERIES_COLUMNS)) {
      series[arm][key] = t.map(x => { const r = byArm[arm].get(x); return r ? toNum(r[col]) : null; });
    }
  }
  return series;
}

/**
 * Attach detail-tab data to records (mutates records) and return link statistics.
 * @param {object[]} records canonical records
 * @param {{FAE?:{rows:object[]}, PLRT?:{rows:object[]}, PDT?:{rows:object[]}}} tables
 * @returns {Record<'FAE'|'PLRT'|'PDT', {rows:number, groups:number, linked:number}>}
 */
export function attachDetail(records, tables) {
  const faMap = group(tables.FAE?.rows, faKeys);
  const plrMap = group(tables.PLRT?.rows, plrKeys);
  const pdMap = group(tables.PDT?.rows, pdKeys);
  const groups = (rows, keyFn) => new Set((rows || []).map(r => keyFn(r)[0] || keyFn(r)[1])).size;
  const stats = {
    FAE: { rows: tables.FAE?.rows.length || 0, groups: groups(tables.FAE?.rows, faKeys), linked: 0 },
    PLRT: { rows: tables.PLRT?.rows.length || 0, groups: groups(tables.PLRT?.rows, plrKeys), linked: 0 },
    PDT: { rows: tables.PDT?.rows.length || 0, groups: groups(tables.PDT?.rows, pdKeys), linked: 0 }
  };
  for (const r of records) {
    if (r.test === 'FA' && faMap.size) {
      const rows = lookup(faMap, faKeys(r.raw));
      const d = rows && faFromRows(rows);
      if (d) {
        stats.FAE.linked++;
        if (!r.data.phaseEmotion) r.data.phaseEmotion = d.phaseEmotion;
        if (!r.data.phaseDominant) r.data.phaseDominant = d.phaseDominant;
        r.data.phaseSamples = d.phaseSamples;
      }
    } else if (r.test === 'PLR' && plrMap.size) {
      const rows = lookup(plrMap, plrKeys(r.raw));
      const d = rows && plrFromRows(rows);
      if (d && (d.right || d.left)) {
        stats.PLRT.linked++;
        if (!r.data.eyes.right.trace && d.right) r.data.eyes.right.trace = d.right;
        if (!r.data.eyes.left.trace && d.left) r.data.eyes.left.trace = d.left;
        if (!r.data.protocol && d.protocol) r.data.protocol = d.protocol;
      }
    } else if (r.test === 'PD' && pdMap.size) {
      const rows = lookup(pdMap, pdKeys(r.raw));
      const d = rows && pdFromRows(rows, { L: r.data.arms.left.onsetS, R: r.data.arms.right.onsetS });
      if (d) { stats.PDT.linked++; if (!r.data.series) r.data.series = d; }
    }
  }
  return stats;
}
