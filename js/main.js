/** App entry: boot, data loading, view rendering. The only module that wires UI to state. */
import { h, $, replace, download } from './util/dom.js';
import { setTimeZone, formatTime, parts } from './util/time.js';
import { stamp } from './util/format.js';
import { loadConfig } from './config.js';
import { createSource } from './data/sources/index.js';
import { buildDataset } from './data/pipeline.js';
import { filterCases } from './data/search.js';
import { getState, setState, currentCase } from './state.js';
import { parseHash, caseHash, onRoute, go } from './router.js';
import { renderLoader, renderUpload } from './ui/loader.js';
import { createPicker, createFilters } from './ui/picker.js';
import { renderIdentity } from './ui/identity.js';
import { renderStrip } from './ui/statusStrip.js';
import { renderFA } from './ui/panelFA.js';
import { renderSP } from './ui/panelSP.js';
import { renderPLR } from './ui/panelPLR.js';
import { renderPD } from './ui/panelPD.js';
import { destroyCharts } from './ui/panelCommon.js';
import { renderIntegrity } from './ui/integrity.js';
import { toast } from './ui/toast.js';
import { buildWideCsv, buildLongCsv, buildIntegrityCsv } from './export/csv.js';

let C, picker, mainEl, dataStat, intTab = 0, refreshTimer = null;

function sourceMode() {
  const q = new URLSearchParams(location.search).get('source');
  return ['gviz', 'appsScript', 'csvUpload', 'rdsApi', 'fixtures'].includes(q) ? q : C.app.dataSource.mode;
}

/** Demo / acceptance mode (?source=fixtures): loads tests/fixtures/*.csv through the csvUpload path. */
async function fixtureFiles() {
  const names = ['fa.csv', 'sessions.csv', 'parameters.csv', 'plr.csv', 'pd.csv', 'fa_emotions.csv', 'plr_traces.csv', 'pd_timeseries.csv'];
  return Promise.all(names.map(async n => ({ name: n, text: await (await fetch(`tests/fixtures/${n}`, { cache: 'no-cache' })).text() })));
}

function shell() {
  dataStat = h('div', { class: 'datastat', 'aria-live': 'polite' }, h('span', { class: 'dot' }), 'Data: loading\u2026');
  picker = createPicker({
    getCases: () => (getState().dataset ? getState().dataset.cases : []),
    getFilters: () => getState().filters, max: C.app.pickerMaxResults,
    onPick: id => go(caseHash(id))
  });
  const csvMenu = h('div', { class: 'menu-list', role: 'menu', hidden: true },
    h('button', { role: 'menuitem', type: 'button', onclick: () => exportCsv('wide') }, 'Combined wide CSV (all complete cases)'),
    h('button', { role: 'menuitem', type: 'button', onclick: () => exportCsv('filtered') }, 'Wide CSV (filtered cases only)'),
    h('button', { role: 'menuitem', type: 'button', onclick: () => exportCsv('long') }, 'Long-format CSV'),
    h('button', { role: 'menuitem', type: 'button', onclick: () => exportCsv('integrity') }, 'Integrity report CSV'));
  const csvBtn = h('button', { class: 'btn', type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', onclick: () => { csvMenu.hidden = !csvMenu.hidden; csvBtn.setAttribute('aria-expanded', String(!csvMenu.hidden)); } }, 'CSV \u25BE');
  document.addEventListener('click', e => { if (!csvBtn.contains(e.target) && !csvMenu.contains(e.target)) { csvMenu.hidden = true; csvBtn.setAttribute('aria-expanded', 'false'); } });
  const top = h('header', { class: 'topbar' },
    h('a', { class: 'brand', href: '#/', 'aria-label': 'SMILE Combined Report home', style: { textDecoration: 'none' } }, h('span', { class: 'smile' }, 'SMILE'), h('span', { class: 'sub' }, '\u2022 COMBINED REPORT')),
    picker.el, h('div', { class: 'spacer' }), dataStat,
    h('button', { class: 'btn sm', type: 'button', title: 'Refresh data', 'aria-label': 'Refresh data', onclick: () => loadData() }, '\u21BB'),
    h('button', { class: 'btn primary', id: 'pdfBtn', type: 'button', onclick: exportPdf }, 'PDF'),
    h('div', { class: 'menu' }, csvBtn, csvMenu),
    h('button', { class: 'btn', id: 'intBtn', type: 'button', onclick: () => go(getState().view === 'integrity' ? (getState().caseId ? caseHash(getState().caseId) : '#/') : '#/integrity') }, 'Integrity'));
  mainEl = h('main', { id: 'main', tabindex: '-1' });
  const foot = h('footer', { class: 'foot', role: 'contentinfo' }, h('span', { class: 'd' }, C.app.disclaimer), h('span', null, `SMILE Combined Report v${C.app.appVersion} \u00b7 RPO_26GAP103 \u00b7 Republic Polytechnic SSH`));
  replace(document.body, h('a', { href: '#main', class: 'sr-only' }, 'Skip to content'), top, mainEl, foot);
}

function setDataStat() {
  const ds = getState().dataset;
  if (!ds) return;
  const ok = ['FA', 'SP', 'PLR', 'PD'].filter(t => ds.integrity.perSource[t].loadOk).length;
  replace(dataStat, h('span', { class: `dot ${ok === 4 ? 'ok' : ok ? 'warn' : 'bad'}` }), `Data: ${ok}/4 \u00b7 ${formatTime(ds.fetchedAt)} \u00b7 ${ds.cases.length} cases`);
}

async function loadData(files) {
  let mode = sourceMode();
  if (mode === 'csvUpload' && !files) { renderUpload(mainEl, f => loadData(f)); return; }
  setState({ loading: true });
  const onProgress = renderLoader(mainEl, C.sources, mode);
  try {
    if (mode === 'fixtures') { files = files || await fixtureFiles(); mode = 'csvUpload'; }
    const src = createSource(mode, C.app, C.sources, files || []);
    const raw = await src.fetchAll(onProgress);
    const t0 = performance.now();
    const ds = buildDataset(raw, { cfg: C.app, rules: C.rules, aliases: C.aliases, faRef: C.faRef });
    ds.buildMs = Math.round(performance.now() - t0);
    setState({ dataset: ds, loading: false });
    setDataStat();
    const failed = Object.entries(raw.status).filter(([, s]) => !s.ok);
    if (failed.length) toast(`${failed.length} source table(s) failed: ${failed.map(([k, s]) => `${k} (${s.error})`).join('; ')}`, 'err', 9000);
    route(parseHash(location.hash));
  } catch (e) {
    setState({ loading: false });
    replace(mainEl, h('div', { class: 'card warnbar', role: 'alert' }, 'Data load failed: ' + e.message));
  }
}

function route(r) {
  setState({ view: r.view, caseId: r.caseId });
  render();
}

function onExpand(t) { setState({ expanded: getState().expanded === t ? null : t }); render(); }

function render() {
  const s = getState(), ds = s.dataset;
  if (!ds) return;
  destroyCharts();
  $('#intBtn').setAttribute('aria-pressed', String(s.view === 'integrity'));
  if (s.view === 'integrity') {
    renderIntegrity(mainEl, ds, C, { tab: intTab, onTab: i => { intTab = i; render(); }, onOpenCase: id => go(caseHash(id)) });
    return;
  }
  const filterBar = h('div', { class: 'card', style: { display: 'flex', gap: '18px', alignItems: 'center', padding: '6px 16px', marginBottom: '14px', flexWrap: 'wrap' } },
    h('span', { class: 'head', style: { fontSize: '11px', color: 'var(--cyan)' } }, 'Filters'),
    createFilters(s.filters, patch => { setState({ filters: { ...getState().filters, ...patch } }); render(); }),
    h('span', { class: 'muted', style: { fontSize: '12px' } }, `${filterCases(ds.cases, s.filters).length} of ${ds.cases.length} cases match`));
  const c = currentCase();
  $('#pdfBtn').disabled = !c;
  if (!c) {
    picker.setValue('');
    const missing = s.caseId ? h('div', { class: 'warnbar', role: 'alert' }, `Case "${s.caseId}" was not found in the current data.`) : null;
    replace(mainEl, filterBar, missing, h('section', { class: 'card empty' },
      h('h2', null, 'Select a person'),
      h('p', { class: 'muted' }, 'Only people who completed all four tests on the same Singapore day appear in the search. The latest attempt of each test is used.'),
      h('div', { class: 'stats' },
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(ds.integrity.completeCount)), h('div', { class: 'l' }, 'complete cases')),
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(ds.integrity.partialCount)), h('div', { class: 'l' }, 'partial')),
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(ds.integrity.excluded.length)), h('div', { class: 'l' }, 'excluded rows'))),
      !ds.integrity.allLoaded ? h('div', { class: 'warnbar' }, 'One or more sources failed to load, so complete cases cannot form for them. Open Integrity for details.') : null,
      h('p', null, h('button', { class: 'btn', type: 'button', onclick: () => document.querySelector('.combo input').focus() }, 'Search people'), ' ', h('a', { href: '#/integrity', class: 'btn', style: { display: 'inline-flex', alignItems: 'center', textDecoration: 'none' } }, 'Open integrity view'))));
    return;
  }
  picker.setValue(c.combinedId);
  const ui = t => ({ expanded: s.expanded === t, onExpand });
  const panels = [renderFA(c, C, ui('FA')), renderSP(c, C, ui('SP')), renderPLR(c, C, ui('PLR')), renderPD(c, C, ui('PD'))];
  replace(mainEl, filterBar, renderIdentity(c, C), renderStrip(c, C, t => { const el = document.getElementById(`panel-${t}`); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); }),
    h('div', { class: 'grid2' }, panels));
}

function exportCsv(kind) {
  const ds = getState().dataset; if (!ds) return;
  const ts = stamp(parts(new Date()));
  try {
    if (kind === 'integrity') return download(`SMILE_Integrity_${ts}.csv`, buildIntegrityCsv(ds.integrity, C), 'text/csv;charset=utf-8');
    if (kind === 'long') return download(`SMILE_Combined_long_${ts}.csv`, buildLongCsv(ds.cases, C), 'text/csv;charset=utf-8');
    const cases = kind === 'filtered' ? filterCases(ds.cases, getState().filters) : ds.cases;
    download(`SMILE_Combined_wide_${kind === 'filtered' ? 'filtered_' : ''}${ts}.csv`, buildWideCsv(ds, cases, C).text, 'text/csv;charset=utf-8');
  } catch (e) { toast('CSV export failed: ' + e.message, 'err'); }
}

async function exportPdf() {
  const c = currentCase(); if (!c) return;
  const btn = $('#pdfBtn');
  btn.disabled = true; const label = btn.textContent;
  try {
    const { generateReport } = await import('./export/pdf/report.js');
    await generateReport(c, getState().dataset, C, p => { btn.textContent = `PDF ${Math.round(p * 100)}%`; });
    toast('PDF report generated.');
  } catch (e) {
    console.error(e);
    toast(`PDF generation failed (${e.message}). Opening the print view instead.`, 'err', 8000);
    window.open(`print.html${caseHash(c.combinedId)}`, '_blank');
  } finally { btn.disabled = false; btn.textContent = label; }
}

async function boot() {
  try { await window.__vendorReady; } catch (e) { document.body.textContent = 'Could not load libraries: ' + e.message; return; }
  C = await loadConfig(new URL('./', location.href));
  setTimeZone(C.app.timezone, C.app.assumedOffsetMinutes);
  setState({ config: C });
  shell();
  onRoute(route);
  await loadData();
  const ds = C.app.dataSource;
  if (ds.autoRefresh && sourceMode() !== 'csvUpload') {
    const sec = Math.max(ds.minAutoRefreshSeconds, ds.autoRefreshSeconds);
    refreshTimer = setInterval(() => { if (!getState().loading && getState().view === 'dashboard') loadData(); }, sec * 1000);
  }
}

boot().catch(e => { document.body.textContent = 'Startup failed: ' + e.message; console.error(e); });
export { refreshTimer };
