/** FA adapter: Results row -> CanonicalRecord (spec 2.1, 6). */
import { prepare, mapTable, parseJSON, normGender, cell } from './common.js';
import { toNum } from '../../util/num.js';

const DEFAULT_EMOTIONS = ['neutral', 'happy', 'sad', 'angry', 'fearful', 'disgusted', 'surprised'];

/** Composite column -> canonical field (documented in TECHNICAL_MANUAL section 5). */
export const FA_COMPOSITES = {
  C01_UFAI: 'UFAI', C02_LFAI: 'LFAI', C03_SMILE_FAI: 'FAI', C04_lower_upper_ratio: 'lowerUpperRatio',
  C08_nihss4_cv: 'nihss4', C10_baseline_z: 'baselineZ'
};

/**
 * Adapt the FA Results table.
 * @param {{header:string[],rows:Record<string,string>[]}} table
 * @param {{cfg:object, aliasMap:Map, now:number, emotionOrder?:string[]}} ctx
 * @returns {{records:object[], exclusions:object[]}}
 */
export function adaptFA(table, ctx) {
  const order = ctx.emotionOrder || DEFAULT_EMOTIONS;
  return mapTable(table, (row, index) => {
    const p = prepare({ test: 'FA', row, index, nameCol: 'participant_name', tsCols: ['M03_timestamp', 'submitted_at'], ctx });
    if (!p.record) return p;
    const r = p.record;
    const metrics = {};
    for (const k of Object.keys(row)) {
      const m = /^([A-Z]\d{2})_value$/.exec(k);
      if (!m) continue;
      const id = m[1];
      metrics[id] = { value: toNum(row[k]), L: toNum(row[`${id}_L`]), R: toNum(row[`${id}_R`]), flag: cell(row, `${id}_flag`) || 'none' };
    }
    const composites = {};
    for (const [col, f] of Object.entries(FA_COMPOSITES)) composites[f] = toNum(row[col]);
    composites.pattern = cell(row, 'C05_pattern');
    composites.affectedSide = cell(row, 'C06_affected_side');
    composites.cpss = cell(row, 'C09_cpss_face_cv');
    composites.indicator = cell(row, 'C11_indicator').toLowerCase();
    composites.flags = cell(row, 'C12_flags').split('|').map(s => s.trim()).filter(Boolean);

    const x12 = parseJSON(row.X12_phase_json);
    let phaseEmotion = null;
    if (x12 && typeof x12 === 'object') {
      phaseEmotion = {};
      for (const [ph, arr] of Object.entries(x12)) {
        if (Array.isArray(arr)) phaseEmotion[ph] = Object.fromEntries(order.map((k, i) => [k, toNum(arr[i])]));
      }
    }
    const yob = toNum(row.year_of_birth);
    r.appVersion = cell(row, 'fa_app_version') || undefined;
    r.thresholdsVersion = cell(row, 'thresholds_version') || undefined;
    r.demographics = {
      gender: normGender(row.gender), yob: yob ?? undefined,
      age: yob ? Number(r.testDay.slice(0, 4)) - yob : undefined
    };
    const q17 = toNum(row.Q17_quality);
    r.quality = { label: q17 === null ? 'Not recorded' : `${Math.round(q17)}/100`, score: q17 ?? undefined, reliable: q17 === null ? undefined : q17 >= 60 };
    r.data = {
      composites, q17, metrics, phaseEmotion,
      phaseDominant: parseJSON(row.X13_phase_json),
      phaseCompliance: parseJSON(row.phase_compliance_json),
      sunnybrook: toNum(row.C07_sunnybrook),
      confounders: cell(row, 'M11_confounders').split('|').map(s => s.trim()).filter(Boolean),
      symptomOnset: cell(row, 'M10_symptom_onset'), mode: cell(row, 'mode'), language: cell(row, 'language')
    };
    return { record: r };
  });
}
