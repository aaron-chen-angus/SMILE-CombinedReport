/** PDF section 5: Speech Signal. */
import { P, statusCell } from '../doc.js';
import { chartPng, slurGridPng } from '../charts.js';
import { fx } from '../../../util/format.js';
import { evaluateSlur, slurSummary } from '../../../interpret/slur.js';
import { wordMatch } from '../../../interpret/wordMatch.js';
import { talkingPoints } from '../../../interpret/talkingPoints.js';
import { XCRIPT_CAPTION, WM_LABEL, DYS_EXPLAINER } from '../../../ui/panelSP.js';

/** 5. Speech Signal. */
export async function spSection(doc, { cs, C }) {
  const r = cs.selected.SP, d = r.data;
  doc.h1('4. Speech Signal');
  doc.h2('4.1 Method');
  doc.para('The SMILE Speech Signal Lab records a reading task (a fixed script) and free speech. Signal processing derives fluency, pronunciation (vowel space), intonation, voice-quality and clarity parameters; each is compared with a published reference range as a z-score scaled so that \u00b12 is the range edge. Domain scores are 100 minus 22 times the mean out-of-range amount (higher is more typical). The deviation index summarises how far the speech sits from typical. Tonal languages drop the pitch (F0) markers; rate markers use English norms only.');
  doc.h2('4.2 Results');
  doc.table('Deviation index and domains', ['Measure', 'Value', 'Status'], [
    ['Deviation index (0-100)', fx(d.deviationIndex, 0), statusCell(r.status, C.rules)],
    ...C.spRef.domains.map(([k, l]) => [`Domain: ${l}`, fx(d.domains[k], 0), d.domains[k] === null ? '\u2014' : d.domains[k] >= C.spRef.typicalDomainScore ? 'typical zone' : 'below typical zone']),
    ['Language', d.languageName || d.language || '\u2014', ''], ['Session', d.sessionId, '']
  ], { columnStyles: { 0: { fontStyle: 'bold', cellWidth: 60 } } });
  doc.figure(await chartPng('SPR', r, C, 620, 460), 110, 110 * 460 / 620, `Speech domain radar (0-100, higher = more typical). Green shading marks the typical zone (\u2265${C.spRef.typicalDomainScore}); the patient polygon is drawn in cyan.`);
  const slur = evaluateSlur(d, C.slur), ss = slurSummary(slur);
  doc.figure(slurGridPng(slur, C.slur), doc.CW, doc.CW * (300 / 900), `Dysarthria markers. Each plot shows the control distribution (green), the impaired distribution (rose) and the patient value (needle). ${ss.n} of ${ss.m} eligible markers resemble the impaired distribution. Likelihood ratios are shown per marker and are never combined.`);
  doc.table('Slur markers', ['Marker', 'Value', 'LR (impaired:control)', 'Badge / gating'], slur.map(s => [s.label, s.value === null ? '\u2014' : `${fx(s.value, 2)} ${s.unit}`, s.lr === null ? '\u2014' : s.lr > 100 ? '>100' : fx(s.lr, 2), s.gated || C.slur.badges.label[s.badge] || '\u2014']));
  const rng = p => { const x = C.spRef.ref[p.parameter]; return x ? `${x.lo} to ${x.hi} ${x.u}` : '\u2014'; };
  doc.table('All speech parameters', ['Parameter', 'Value', 'Reference range', 'z', 'Flag', 'Task', 'Prov.'], d.params.map(p => [p.label || p.parameter, `${fx(p.value, 2)} ${p.unit}`, rng(p), fx(p.z, 1),
    { content: p.flag, styles: { textColor: p.flag === 'out' ? P.red : p.flag === 'watch' ? P.amber : P.text, fontStyle: p.flag === 'ok' ? 'normal' : 'bold' } }, p.task, p.provisional ? 'yes' : '']), { fontSize: 7.6 });
  if (!d.params.length) doc.para('No parameter rows were found for this session.', { color: P.amber });
  doc.h2('4.3 Transcripts');
  const wm = wordMatch(d.script, d.transcripts.read, d.language, C.app.wordMatch);
  doc.para(`Reading task target: ${d.script || '\u2014'}`, { bold: true });
  doc.para(`Reading task transcript (ASR): ${d.transcripts.read || '\u2014'}`);
  doc.para(`Word match: ${wm.pct === null ? '\u2014' : wm.pct + '%'} (${wm.level === 'char' ? 'character' : 'word'} level; ${wm.errors} differences of ${wm.refLen}). ${WM_LABEL}`, { pt: 8.5 });
  const om = wm.ops.filter(o => o.op === 'omit').map(o => o.ref), sb = wm.ops.filter(o => o.op === 'sub').map(o => `${o.ref} -> ${o.hyp}`);
  if (om.length || sb.length) doc.para(`Omitted: ${om.join(', ') || 'none'}. Substituted: ${sb.join(', ') || 'none'}.`, { pt: 8.5 });
  doc.para(`Free speech transcript (ASR): ${d.transcripts.free || '\u2014'}`);
  doc.para(XCRIPT_CAPTION, { pt: 8, color: P.grey });
  doc.h2('4.4 Gating notes and interpretation');
  const g = slur.filter(s => s.gated).map(s => `${s.label}: ${s.gated}`);
  if (g.length) doc.para('Gating: ' + g.join('; ') + '.', { pt: 8.5 });
  doc.bullets(talkingPoints(r, C));
  doc.para(DYS_EXPLAINER, { pt: 8.5, color: P.grey });
}
