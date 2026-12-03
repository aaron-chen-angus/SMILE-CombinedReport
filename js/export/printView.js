/** Print-view fallback (spec 9.3): HTML + @media print, for browsers where jsPDF fails (e.g. old iOS). */
import { h } from '../util/dom.js';
import { loadConfig } from '../config.js';
import { setTimeZone, formatDay, formatTime, formatDateTime } from '../util/time.js';
import { fx } from '../util/format.js';
import { createSource } from '../data/sources/index.js';
import { buildDataset } from '../data/pipeline.js';
import { parseHash } from '../router.js';
import { headline } from '../interpret/status.js';
import { synthesise } from '../interpret/synthesis.js';
import { talkingPoints } from '../interpret/talkingPoints.js';
import { evaluateSlur } from '../interpret/slur.js';
import { wordMatch } from '../interpret/wordMatch.js';
import { chartPng } from './pdf/charts.js';
import { plrRows } from '../ui/panelPLR.js';
import { pdMarkers } from '../ui/panelPD.js';
import { slurBadgeText } from '../charts/slurPlots.js';
import { reportId } from './pdf/report.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];
const tbl = (head, rows) => h('table', null, h('thead', null, h('tr', null, head.map(x => h('th', null, x)))), h('tbody', null, rows.map(r => h('tr', null, r.map(c => h('td', null, c))))));
const st = (s, C) => h('span', { class: s }, C.rules.labels[s]);

async function data(C) {
  let mode = new URLSearchParams(location.search).get('source') || C.app.dataSource.mode;
  let files = [];
  if (mode === 'fixtures') {
    files = await Promise.all(['fa.csv', 'sessions.csv', 'parameters.csv', 'plr.csv', 'pd.csv', 'fa_emotions.csv', 'plr_traces.csv', 'pd_timeseries.csv'].map(async n => ({ name: n, text: await (await fetch('tests/fixtures/' + n)).text() })));
    mode = 'csvUpload';
  }
  if (mode === 'csvUpload' && !files.length) throw new Error('The print view cannot use CSV upload mode. Use the PDF button on the dashboard, or set a sheet source.');
  const raw = await createSource(mode, C.app, C.sources, files).fetchAll();
  return buildDataset(raw, { cfg: C.app, rules: C.rules, aliases: C.aliases, faRef: C.faRef });
}

async function fig(kind, rec, C, w, hgt, n, caption) {
  let src = '';
  try { src = await chartPng(kind, rec, C, w, hgt); } catch { /* chart optional */ }
  return h('figure', null, src ? h('img', { src, alt: caption }) : null, h('figcaption', null, `Figure ${n}. ${caption}`));
}

/** Render the print view into document.body. */
export async function renderPrintView() {
  const C = await loadConfig(new URL('./', location.href));
  setTimeZone(C.app.timezone, C.app.assumedOffsetMinutes);
  const doc = document.getElementById('doc');
  const ds = await data(C);
  const id = parseHash(location.hash).caseId;
  const cs = ds.cases.find(c => c.combinedId === id);
  if (!cs) { doc.textContent = `Case "${id || ''}" not found. Open this page from the dashboard.`; return; }
  const s = synthesise(cs, C), sel = cs.selected;
  const disc = h('div', { class: 'disc' }, C.app.disclaimer);
  const sp = sel.SP.data, wm = wordMatch(sp.script, sp.transcripts.read, sp.language, C.app.wordMatch);
  doc.append(
    h('h1', null, 'SMILE \u2014 Combined Neurological Screening Report'),
    h('p', null, `Republic Polytechnic \u00b7 School of Sports & Health \u00b7 Report ${reportId(cs)} \u00b7 generated ${formatDateTime(Date.now(), true)} SGT`), disc,
    h('h2', null, '1. Patient identification'),
    tbl(['Field', 'Value'], [['Name', cs.displayName], ['Combined ID', cs.combinedId], ['Age', String(cs.demographics.age ?? '\u2014')], ['Gender', cs.demographics.gender || '\u2014'],
      ['Notes', cs.demographics.conflicts.join('; ') || 'none'], ['Test day (SGT)', formatDay(cs.testDay)], ['Span', `${formatTime(cs.startMs)} \u2192 ${formatTime(cs.endMs)} (${cs.spanMinutes} min)`]]),
    h('h2', null, '2. Summary of findings'),
    tbl(['Test', 'Status', 'Headline', 'Key point'], TESTS.map(t => [C.sources.testLabels[t], st(sel[t].status, C), headline(sel[t], C), talkingPoints(sel[t], C)[0] || ''])),
    h('p', null, h('strong', null, s.sentence)), h('p', null, s.suffix));
  let n = 0;
  const fa = sel.FA.data;
  doc.append(h('h2', null, '3. Facial Asymmetry'), await fig('FA', sel.FA, C, 900, 360, ++n, 'Movement symmetry by procedure (% of stronger side; patient\u2019s LEFT cyan, RIGHT orange).'),
    fa.phaseEmotion ? await fig('FAE', sel.FA, C, 900, 330, ++n, 'Expression profile by procedure (mean probability, 100% stacked). Not felt emotion; never feeds the asymmetry score.') : h('p', null, 'Expression data not captured for this record.'),
    tbl(['ID', 'Metric', 'L', 'R', 'Value', 'Flag'], C.faRef.metrics.map(m => { const v = fa.metrics[m.id] || {}; return [m.id, m.name, fx(v.L, m.dp), fx(v.R, m.dp), fx(v.value, m.dp), v.flag || '\u2014']; })),
    h('ul', null, talkingPoints(sel.FA, C).map(t => h('li', null, t))));
  doc.append(h('h2', null, '4. Speech Signal'), await fig('SPR', sel.SP, C, 620, 460, ++n, 'Speech domain radar.'),
    tbl(['Marker', 'Value', 'Result'], evaluateSlur(sp, C.slur).map(r => [r.label, r.value === null ? '\u2014' : `${fx(r.value, 2)} ${r.unit}`, slurBadgeText(r, C.slur)])),
    tbl(['Parameter', 'Value', 'z', 'Flag', 'Task'], sp.params.map(p => [p.label || p.parameter, `${fx(p.value, 2)} ${p.unit}`, fx(p.z, 1), p.flag, p.task])),
    h('p', null, h('strong', null, 'Target: '), sp.script || '\u2014'), h('p', null, h('strong', null, 'Read (ASR): '), sp.transcripts.read || '\u2014', ` \u2014 word match ${wm.pct ?? '\u2014'}%`),
    h('p', null, h('strong', null, 'Free speech (ASR): '), sp.transcripts.free || '\u2014'), h('ul', null, talkingPoints(sel.SP, C).map(t => h('li', null, t))));
  doc.append(h('h2', null, '5. Pupillary Light Reflex'), await fig('PLR', sel.PLR, C, 900, 380, ++n, C.plrCtx.traceCaption),
    tbl(['Indicator', 'Unit', 'L', 'R', '\u0394', 'Context'], plrRows(sel.PLR.data, C.plrCtx).map(r => [r.label, r.unit, typeof r.L === 'boolean' ? (r.L ? '\u2713' : '\u2717') : fx(r.L, r.dp), typeof r.R === 'boolean' ? (r.R ? '\u2713' : '\u2717') : fx(r.R, r.dp), r.delta === null ? '\u2014' : fx(r.delta, r.dp), r.context])),
    h('ul', null, talkingPoints(sel.PLR, C).map(t => h('li', null, t))));
  doc.append(h('h2', null, '6. Pronator Drift'), await fig('PD', sel.PD, C, 900, sel.PD.data.series ? 650 : 330, ++n, 'Arm hold over time (patient\u2019s LEFT cyan, RIGHT orange).'),
    tbl(['Marker', 'L', 'R'], pdMarkers(sel.PD.data, C.pdNorms).map(m => [m.label, m.text ?? m.L, m.text ? '' : m.R])),
    h('ul', null, talkingPoints(sel.PD, C).map(t => h('li', null, t))));
  doc.append(h('h2', null, '7. Provenance'), tbl(['Test', 'Row', 'App version', 'Selected (SGT)', 'Earlier attempts'], TESTS.map(t => [t, String(sel[t].sourceRowIndex), sel[t].appVersion || '\u2014', sel[t].tsSGT, String(cs.superseded[t].length)])),
    h('h2', null, '8. References'), h('ol', null, C.refs.references.map(r => h('li', null, r))),
    h('h2', null, '9. Sign-off'), h('table', { class: 'sign' }, h('tbody', null, h('tr', null, h('td', null, 'Assessed by'), h('td', null, '')), h('tr', null, h('td', null, 'Reviewed by (clinician)'), h('td', null, '')), h('tr', null, h('td', null, 'Date'), h('td', null, '')))),
    disc.cloneNode(true));
}
