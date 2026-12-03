/** Loading screen: per-source progress and row counts (R1.3), failures (R1.4), CSV upload drop zone (mode csvUpload). */
import { h, replace } from '../util/dom.js';
import { tableKeys } from '../data/sources/tables.js';

/**
 * Render the loader into a host and return a progress callback.
 * @param {HTMLElement} host @param {object} sources sources.json @param {string} mode
 * @returns {(key:string, st:{status:string, rows?:number, error?:string})=>void}
 */
export function renderLoader(host, sources, mode) {
  const KEYS = tableKeys(sources);
  const rows = {}, bar = h('i', { style: { width: '0%' } });
  const list = KEYS.map(k => {
    const st = h('span', { class: 'muted' }, 'waiting');
    rows[k] = st;
    return h('div', { class: 'row' }, h('span', null, sources[k].label), st);
  });
  replace(host, h('section', { class: 'card loader', 'aria-live': 'polite' },
    h('header', null, h('h2', null, 'Loading screening data'), h('span', { class: 'panel-meta' }, `Source: ${mode}`)),
    list, h('div', { class: 'progress', role: 'progressbar', 'aria-label': 'Loading progress' }, bar)));
  let done = 0;
  return (key, st) => {
    const el = rows[key]; if (!el) return;
    if (st.status === 'loading') { el.textContent = 'loading\u2026'; el.className = 'muted'; return; }
    done++;
    bar.style.width = `${Math.round((done / KEYS.length) * 100)}%`;
    if (st.status === 'ok' && st.note) { el.textContent = `\u25CB ${st.note}`; el.className = 'muted'; }
    else if (st.status === 'ok') { el.textContent = `\u25CF ${st.rows} rows`; el.className = 'stat within'; }
    else { el.textContent = `\u25A0 failed: ${st.error}`; el.className = 'stat flagged'; }
  };
}

/**
 * Render the CSV upload drop zone.
 * @param {HTMLElement} host @param {(files:File[])=>void} onFiles
 */
export function renderUpload(host, onFiles) {
  const input = h('input', { type: 'file', accept: '.csv,text/csv', multiple: true, class: 'sr-only', id: 'csvfiles' });
  const zone = h('div', { class: 'dropzone', tabindex: '0', role: 'button', 'aria-label': 'Choose or drop the five CSV exports' },
    h('p', null, 'Drop the 5 CSV exports here (FA Results, Speech sessions, Speech parameters, PLR, Pronator Drift Results)'),
    h('p', { class: 'muted' }, 'Files are identified by their header row. Nothing is uploaded; data stays in this browser.'),
    h('label', { for: 'csvfiles', class: 'btn primary', style: { display: 'inline-flex', alignItems: 'center' } }, 'Choose files'), input);
  input.addEventListener('change', () => onFiles([...input.files]));
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', e => { e.preventDefault(); zone.classList.remove('over'); onFiles([...e.dataTransfer.files]); });
  zone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); } });
  replace(host, h('section', { class: 'card loader' }, h('header', null, h('h2', null, 'Offline mode: load CSV exports')), zone));
}
