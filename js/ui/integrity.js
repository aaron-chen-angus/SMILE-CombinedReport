/** Integrity view (spec 7.8, R7). Every table can be downloaded as CSV. */
import { h, table, download } from '../util/dom.js';
import { formatDay, formatDateTime, parts } from '../util/time.js';
import { stamp } from '../util/format.js';
import { toCsv } from '../export/csv.js';
import { aliasJsonLine } from '../data/suggestions.js';
import { toast } from './toast.js';

const TABS = ['Summary', 'Complete cases', 'Partial cases', 'Excluded rows', 'Duplicates', 'Demographic conflicts', 'Name variants'];
const REASON_TXT = { NAME_BLANK: 'Blank or placeholder name', NAME_EXCLUDED: 'Matched excludeNames', TIME_INVALID: 'Unparseable timestamp', TIME_OUT_OF_RANGE: 'Timestamp out of range', SYNTHETIC: 'Synthetic seed row', ROW_ERROR: 'Malformed row' };

function dlButton(name, head, rows, C) {
  return h('button', { class: 'btn sm', type: 'button', onclick: () => download(`SMILE_Integrity_${name}_${stamp(parts(new Date()))}.csv`, toCsv(head, rows.map(r => r.map(v => (v instanceof Node ? v.textContent : v))), C.app.csv), 'text/csv;charset=utf-8') }, '\u2B73 CSV');
}

function section(title, head, rows, C, empty = 'None') {
  return h('div', null,
    h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0' } }, h('h3', { style: { fontSize: '13px', color: 'var(--cyan)' } }, `${title} (${rows.length})`), rows.length ? dlButton(title.replace(/\W+/g, '_'), head, rows, C) : null),
    rows.length ? h('div', { class: 'tablewrap', style: { maxHeight: '560px' } }, table(head, rows)) : h('p', { class: 'muted' }, empty));
}

async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Alias JSON line copied. Add it to config/aliases.json and redeploy.'); }
  catch { window.prompt('Copy this line into config/aliases.json', text); }
}

/**
 * Render the integrity view.
 * @param {HTMLElement} host @param {object} ds dataset @param {object} C bundle @param {{tab:number, onTab:(i:number)=>void, onOpenCase:(id:string)=>void}} ui
 */
export function renderIntegrity(host, ds, C, ui) {
  const I = ds.integrity, tab = ui.tab || 0;
  const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Integrity sections' }, TABS.map((t, i) => h('button', {
    role: 'tab', id: `itab-${i}`, 'aria-selected': String(i === tab), 'aria-controls': 'ipanel', tabindex: i === tab ? '0' : '-1', type: 'button',
    onclick: () => ui.onTab(i),
    onkeydown: e => { if (e.key === 'ArrowRight') ui.onTab((i + 1) % TABS.length); if (e.key === 'ArrowLeft') ui.onTab((i - 1 + TABS.length) % TABS.length); }
  }, t)));
  let body;
  if (tab === 0) {
    const cards = Object.entries(I.perSource).map(([t, s]) => h('div', { class: 'card' },
      h('h2', null, C.sources.testLabels[t]),
      h('p', null, s.loadOk ? h('span', { class: 'stat within' }, '\u25CF loaded') : h('span', { class: 'stat flagged' }, `\u25A0 failed: ${s.error || 'not loaded'}`)),
      h('table', { class: 'dt' }, h('tbody', null,
        [['Rows', s.rows], ['Valid', s.valid], ['Excluded', s.excluded], ['Unique people', s.uniquePeople], ['valid + excluded = rows', s.reconciles ? '\u2713 reconciles' : '\u2717 mismatch'],
          ...(t === 'SP' ? [['Parameter rows', s.paramsRows], ['Sessions without parameters', s.paramsMissing], ['Parameter rows not linked to a valid session', s.orphanParams]] : []),
          ...Object.entries(s.byReason).map(([r, n]) => [`\u2003${REASON_TXT[r] || r}`, n])].map(([a, b]) => h('tr', null, h('td', null, a), h('td', { class: 'mono' }, String(b)))))),
      s.blanks.length ? h('details', null, h('summary', null, 'Partly blank columns'), h('p', { class: 'note' }, 'gviz can blank cells whose type differs from the column majority. If a column that should be full shows blanks, switch to the appsScript data source.'),
        table(['Column', 'Blank', '%'], s.blanks.map(b => [b.column, b.blank, b.pct]))) : null));
    body = h('div', null,
      h('div', { class: 'stats' }, h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(I.completeCount)), h('div', { class: 'l' }, 'complete cases')),
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(I.partialCount)), h('div', { class: 'l' }, 'partial groups')),
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(I.excluded.length)), h('div', { class: 'l' }, 'excluded rows')),
        h('div', { class: 'stat-card' }, h('div', { class: 'n' }, String(I.suggestions.length)), h('div', { class: 'l' }, 'merge suggestions'))),
      !I.allLoaded ? h('div', { class: 'warnbar', role: 'alert' }, 'At least one source failed to load. With any source missing, no complete case can form for that source.') : null,
      h('div', { class: 'cards' }, cards),
      I.detail ? h('div', { class: 'card', style: { marginTop: '12px' } },
        h('h2', null, 'Detail tabs (time series & emotions)'),
        h('p', { class: 'note' }, 'Written by the updated FA, PLR and Pronator Drift apps to separate tabs. Only tests done after the update have detail; older tests show labelled summary charts.'),
        table(['Tab', 'Rows', 'Tests in tab', 'Linked to a test record', 'Status'], [['FAE', 'FA "Emotions"'], ['PLRT', 'PLR "Traces"'], ['PDT', 'Pronator "TimeSeries"']].map(([k, label]) => {
          const d = I.detail[k], st = ds.status[k] || {};
          return [label, d.rows, d.groups, d.linked, st.note || (st.ok === false ? `failed: ${st.error}` : 'loaded')];
        }))) : null,
      I.earlierValid.length ? section('Selected attempt unable, earlier valid attempt exists', ['Case', 'Test', 'Selected', 'Earlier valid', 'Earlier status'], I.earlierValid.map(e => [e.combinedId, e.test, e.selectedTs, e.earlierTs, e.earlierStatus]), C) : null);
  } else if (tab === 1) {
    body = section('Complete cases', ['Combined ID', 'Day', 'FA', 'SP', 'PLR', 'PD', 'Span (min)', 'Warnings'],
      ds.cases.map(c => [h('a', { href: '#', onclick: e => { e.preventDefault(); ui.onOpenCase(c.combinedId); } }, c.combinedId), formatDay(c.testDay), ...['FA', 'SP', 'PLR', 'PD'].map(t => c.selected[t].status), c.spanMinutes, c.warnings.join(', ')]), C);
  } else if (tab === 2) {
    const sugBy = new Map(I.suggestions.map(s => [`${s.key}|${s.test}`, s]));
    body = section('Partial cases', ['Name', 'Day', 'Present', 'Missing', 'Closest candidate for missing test'], I.partials.map(p => [
      p.displayName, formatDay(p.testDay), p.present.join(', '), p.missing.join(', '),
      h('div', null, p.missing.map(t => {
        const s = sugBy.get(`${p.key}|${t}`);
        if (!s) return h('div', { class: 'muted' }, `${t}: no candidate on this day`);
        return h('div', null, s.candidates.map(k => h('div', { style: { margin: '2px 0' } }, `${t}: `, h('strong', null, k.name), ` (${k.reasons.join('; ')}) `,
          h('button', { class: 'btn sm', type: 'button', onclick: () => copy(aliasJsonLine(k.alias)) }, 'Add alias'))));
      }))]), C, 'No partial cases');
  } else if (tab === 3) {
    body = section('Excluded rows', ['Reason', 'Source', 'Row #', 'Raw name', 'Raw timestamp'], I.excluded.map(e => [`${e.reason} \u2014 ${REASON_TXT[e.reason] || ''}`, e.test, e.sourceRowIndex, e.rawName || '(blank)', e.rawTs]), C);
  } else if (tab === 4) {
    body = section('Duplicates (same person, same test, same day)', ['Name', 'Day', 'Test', 'Attempts', 'Times (latest first; first is selected)', 'Statuses'],
      I.duplicates.map(d => [d.displayName, formatDay(d.testDay), d.test, d.count, d.records.map(r => formatDateTime(r.tsMs, true)).join(', '), d.records.map(r => r.status).join(', ')]), C);
  } else if (tab === 5) {
    body = section('Demographic conflicts', ['Kind', 'Name', 'Day', 'Test', 'Detail'], I.conflicts.map(c => [c.kind, c.displayName, formatDay(c.testDay), c.test, c.detail]), C);
  } else {
    body = section('Name variants', ['Match key', 'Variants (count)', 'Chosen display name'], I.variants.map(v => [v.matchKey, v.variants.map(x => `${x.name} (${x.count})`).join(' \u00b7 '), v.display]), C);
  }
  host.textContent = '';
  host.appendChild(h('section', { class: 'card' },
    h('header', null, h('h2', null, 'Data integrity'), h('span', { class: 'panel-meta' }, `Built ${formatDateTime(ds.builtAt, true)} SGT`)),
    tabs, h('div', { id: 'ipanel', role: 'tabpanel', 'aria-labelledby': `itab-${tab}` }, body)));
  const active = host.querySelector(`#itab-${tab}`); if (active && document.activeElement && document.activeElement.getAttribute('role') === 'tab') active.focus();
}
