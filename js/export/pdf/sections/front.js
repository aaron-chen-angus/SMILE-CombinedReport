/** PDF sections 1-3: title block, patient identification, summary of findings. */
import { P, statusCell } from '../doc.js';
import { formatDay, formatDateTime, formatTime } from '../../../util/time.js';
import { headline } from '../../../interpret/status.js';
import { synthesise } from '../../../interpret/synthesis.js';
import { talkingPoints } from '../../../interpret/talkingPoints.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];

/** 1. Title block. */
export function titleBlock(doc, { cs, C, reportId, generated }) {
  const d = doc.d;
  d.setFillColor(...P.navy); d.rect(doc.M, doc.y, doc.CW, 24, 'F');
  d.setFillColor(...P.orange); d.rect(doc.M, doc.y + 24, doc.CW, 1.2, 'F');
  doc.textAt('SMILE', doc.M + 5, doc.y + 11, { pt: 22, bold: true, color: [255, 255, 255] });
  doc.textAt('Smart Monitoring for Individualized Living and Engagement', doc.M + 40, doc.y + 9, { pt: 9, color: [200, 230, 240] });
  doc.textAt('Combined Neurological Screening Report', doc.M + 40, doc.y + 15, { pt: 12, bold: true, color: [255, 255, 255] });
  doc.textAt('Republic Polytechnic \u00b7 School of Sports & Health \u00b7 RPO_26GAP103 \u00b7 industry partner StraitSoft', doc.M + 5, doc.y + 21, { pt: 7.5, color: [200, 230, 240] });
  doc.y += 30;
  doc.table('', ['Report ID', 'Combined ID', 'Generated (SGT)', 'App version'], [[reportId, cs.combinedId, generated, `v${C.app.appVersion}`]], { fontSize: 8.5 });
  doc.box('Research prototype \u2014 screening indicators only, not a diagnosis. This report does not contain any risk probability or combined score. If symptoms are sudden, call 995.');
}

/** 2. Patient identification. */
export function identification(doc, { cs, C }) {
  doc.h1('1. Patient identification');
  doc.textAt(cs.displayName, doc.M, doc.y + 6, { pt: 16, bold: true, color: P.navy });
  doc.y += 10;
  const g = cs.demographics;
  const sel = cs.selected;
  doc.table('Identity and test times', ['Field', 'Value'], [
    ['Display name', cs.displayName], ['Combined ID', cs.combinedId],
    ['Age (consensus)', g.age ?? '\u2014'], ['Gender (consensus)', g.gender ?? '\u2014'],
    ['Demographic notes', g.conflicts.length ? g.conflicts.join('; ') : 'No conflicts between tests'],
    ['Test day (Asia/Singapore)', formatDay(cs.testDay)],
    ...TESTS.map(t => [`${C.sources.testLabels[t]} time`, `${formatTime(sel[t].tsMs, true)} (${sel[t].tsField})`]),
    ['Total span', `${formatTime(cs.startMs)} to ${formatTime(cs.endMs)} (${cs.spanMinutes} min)${cs.warnings.includes('SPAN_LONG') ? ' \u2014 longer than the configured window' : ''}`],
    ['Operator mode (FA)', sel.FA.data.mode || '\u2014'],
    ['Language(s)', [sel.FA.data.language, sel.SP.data.languageName || sel.SP.data.language].filter(Boolean).join(', ') || '\u2014'],
    ['Warnings', cs.warnings.length ? cs.warnings.join(', ') : 'None']
  ], { columnStyles: { 0: { cellWidth: 52, fontStyle: 'bold' } } });
}

/** 3. Summary of findings. */
export function summary(doc, { cs, C }) {
  doc.h1('2. Summary of findings');
  doc.table('Per-test status (each uses the source app\u2019s own outputs)', ['Test', 'Status', 'Headline result', 'Key flags'], TESTS.map(t => {
    const r = cs.selected[t];
    return [C.sources.testLabels[t], statusCell(r.status, C.rules), headline(r, C), talkingPoints(r, C)[0] || r.statusReason];
  }), { columnStyles: { 0: { cellWidth: 34, fontStyle: 'bold' }, 1: { cellWidth: 26 }, 2: { cellWidth: 44 } } });
  const s = synthesise(cs, C);
  doc.h2('Cross-test synthesis');
  doc.para(s.sentence, { bold: true });
  doc.para(s.suffix);
  if (cs.selected.PLR.dashboardRule) doc.para(`Note: the PLR status uses a dashboard rule (${cs.selected.PLR.statusReason}).`, { color: P.amber });
  doc.para(`Generated ${formatDateTime(Date.now(), true)} SGT from the latest attempt of each test on ${formatDay(cs.testDay)}.`, { pt: 8, color: P.grey });
}
