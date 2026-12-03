/** Speech adapter: sessions rows + parameters rows joined on sessionId (spec 2.2, 5.4). */
import { prepare, mapTable, parseJSON, normGender, cell } from './common.js';
import { toNum } from '../../util/num.js';
import { toBool } from '../../util/bool.js';

const DOMAIN_KEYS = ['pronunciation', 'intonation', 'fluency', 'voice', 'clarity'];

/**
 * Adapt Speech sessions + parameters.
 * @param {{header:string[],rows:Record<string,string>[]}} sessions
 * @param {{header:string[],rows:Record<string,string>[]}} params
 * @param {{cfg:object, aliasMap:Map, now:number}} ctx
 * @returns {{records:object[], exclusions:object[], orphanParams:number}}
 */
export function adaptSpeech(sessions, params, ctx) {
  const bySession = new Map();
  for (const p of params.rows || []) {
    const id = cell(p, 'sessionId');
    if (!bySession.has(id)) bySession.set(id, []);
    bySession.get(id).push(p);
  }
  const used = new Set();
  const res = mapTable(sessions, (row, index) => {
    const p = prepare({ test: 'SP', row, index, nameCol: 'participant', tsCols: ['recordedAt', 'receivedAt'], ctx });
    if (!p.record) return p;
    const r = p.record;
    const sessionId = cell(row, 'sessionId') || `${cell(row, 'participant')}__${cell(row, 'recordedAt')}`;
    const prows = bySession.get(sessionId) || [];
    if (prows.length) used.add(sessionId);
    const domains = {};
    for (const k of DOMAIN_KEYS) domains[k] = toNum(row[`domain_${k}`]);
    const language = cell(row, 'language').toLowerCase();
    const wpm = toNum(row.wpm);
    r.appVersion = cell(row, 'version') || cell(row, 'tool_build') || undefined;
    r.demographics = { age: toNum(row.age) ?? undefined, gender: normGender(row.sex) };
    const di = toNum(row.deviationIndex);
    r.quality = { label: prows.length ? 'Parameters present' : 'Parameters missing', reliable: prows.length > 0 && di !== null, notes: prows.length ? [] : ['No rows in the parameters tab for this session'] };
    r.data = {
      sessionId, language, languageName: cell(row, 'languageName'), script: cell(row, 'script'),
      deviationIndex: di, domains,
      transcripts: { read: cell(row, 'transcript_read'), free: cell(row, 'transcript_free') },
      params: prows.map(q => ({
        parameter: cell(q, 'parameter'), label: cell(q, 'label'), value: toNum(q.value), unit: cell(q, 'unit'),
        task: cell(q, 'task'), z: toNum(q.z), flag: cell(q, 'flag').toLowerCase(), provisional: toBool(q.provisional) === true
      })),
      wpm, cppsOffset: toNum(row.cppsOffset), slur: parseJSON(row.slur_json), affect: parseJSON(row.affect_json),
      paramsMissing: prows.length === 0, timepoint: cell(row, 'timepoint')
    };
    return { record: r };
  });
  let orphanParams = 0;
  for (const [id, arr] of bySession) if (!used.has(id)) orphanParams += arr.length;
  return { ...res, orphanParams };
}
