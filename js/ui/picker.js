/** Searchable person combobox (ARIA 1.2 combobox pattern, spec R3.1-R3.3) + filters (R3.5). */
import { h } from '../util/dom.js';
import { filterCases } from '../data/search.js';
import { formatDay, formatTime } from '../util/time.js';

const ICON = { within: '\u25CF', borderline: '\u25B2', flagged: '\u25A0', unable: '\u25CB' };

/**
 * Create the picker.
 * @param {{getCases:()=>object[], getFilters:()=>object, onPick:(id:string)=>void, max:number}} o
 * @returns {{el:HTMLElement, setValue:(s:string)=>void, refresh:()=>void}}
 */
export function createPicker(o) {
  const listId = 'picker-list';
  const input = h('input', {
    type: 'text', role: 'combobox', 'aria-expanded': 'false', 'aria-controls': listId, 'aria-autocomplete': 'list',
    'aria-label': 'Search person by name or date', placeholder: 'Search person or date (e.g. Yu Xi, 0411, 27 Nov)\u2026', autocomplete: 'off', spellcheck: 'false'
  });
  const list = h('ul', { id: listId, role: 'listbox', 'aria-label': 'Complete cases' });
  list.hidden = true;
  const el = h('div', { class: 'combo' }, input, h('span', { class: 'chev', 'aria-hidden': 'true' }, '\u25BE'), list);
  let items = [], active = -1;

  function render() {
    const f = { ...o.getFilters(), query: input.value };
    items = filterCases(o.getCases(), f).slice(0, o.max);
    list.textContent = '';
    if (!items.length) list.appendChild(h('li', { class: 'empty', role: 'option', 'aria-disabled': 'true' }, 'No complete case matches'));
    items.forEach((c, i) => {
      const flags = ['FA', 'SP', 'PLR', 'PD'].map(t => ICON[c.selected[t].status]).join(' ');
      list.appendChild(h('li', {
        id: `opt-${i}`, role: 'option', 'aria-selected': String(i === active),
        onmousedown: e => { e.preventDefault(); pick(i); }
      }, h('span', null, c.combinedId), h('span', { class: 'when' }, `${formatDay(c.testDay)} ${formatTime(c.endMs)}  ${flags}`)));
    });
    if (active >= 0) input.setAttribute('aria-activedescendant', `opt-${active}`); else input.removeAttribute('aria-activedescendant');
  }
  function open() { list.hidden = false; input.setAttribute('aria-expanded', 'true'); render(); }
  function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); active = -1; input.removeAttribute('aria-activedescendant'); }
  function pick(i) { const c = items[i]; if (!c) return; input.value = c.combinedId; close(); o.onPick(c.combinedId); }
  function move(d) {
    if (list.hidden) open();
    if (!items.length) return;
    active = (active + d + items.length) % items.length;
    render();
    const li = list.children[active]; if (li && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
  }
  input.addEventListener('input', () => { active = -1; open(); });
  input.addEventListener('focus', () => { input.select(); open(); });
  input.addEventListener('blur', () => setTimeout(close, 120));
  input.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') { e.preventDefault(); pick(active >= 0 ? active : 0); }
    else if (e.key === 'Escape') { close(); }
  });
  return { el, setValue: s => { input.value = s || ''; }, refresh: () => { if (!list.hidden) render(); } };
}

/**
 * Filter controls (date range, flagged only, quality issues only).
 * @param {object} filters @param {(patch:object)=>void} onChange
 * @returns {HTMLElement}
 */
export function createFilters(filters, onChange) {
  const date = (k, label) => h('label', { class: 'muted', style: { fontSize: '12px' } }, label + ' ',
    h('input', { type: 'date', value: filters[k] || '', class: 'datein', onchange: e => onChange({ [k]: e.target.value }) }));
  const chk = (k, label) => h('label', { style: { fontSize: '13px', display: 'inline-flex', gap: '6px', alignItems: 'center', minHeight: '44px' } },
    h('input', { type: 'checkbox', checked: filters[k] ? true : null, onchange: e => onChange({ [k]: e.target.checked }) }), label);
  return h('div', { class: 'filters', role: 'group', 'aria-label': 'Case filters' },
    date('from', 'From'), date('to', 'To'), chk('flaggedOnly', 'Any test flagged'), chk('qualityOnly', 'Quality issues'));
}
