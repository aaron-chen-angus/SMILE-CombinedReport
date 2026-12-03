/** Identity card (spec 7.2 row 2). */
import { h } from '../util/dom.js';
import { formatDay, formatTime } from '../util/time.js';

const WARN_TXT = {
  SPAN_LONG: m => `Tests span ${m} min (over the configured window)`,
  POSSIBLE_DIFFERENT_PEOPLE: () => 'Possible different people with the same name (see Integrity)'
};

/**
 * Render the identity card for a case.
 * @param {object} c CombinedCase @param {object} C config bundle
 * @returns {HTMLElement}
 */
export function renderIdentity(c, C) {
  const fld = (label, value, extra) => h('div', { class: 'fld' }, h('label', null, label), h('div', null, value, extra || null));
  const g = c.demographics.gender ? c.demographics.gender[0].toUpperCase() + c.demographics.gender.slice(1) : '\u2014';
  const conflicts = c.demographics.conflicts.length ? h('span', { class: 'badge', title: c.demographics.conflicts.join('; ') }, '\u25B2 conflict') : null;
  const warns = c.warnings.map(w => h('span', { class: 'badge', title: (WARN_TXT[w] || (() => w))(c.spanMinutes) }, '\u25B2 ' + (w === 'SPAN_LONG' ? 'long span' : 'check identity')));
  const langs = [...new Set([c.selected.FA.data.language, c.selected.SP.data.languageName || c.selected.SP.data.language].filter(Boolean))].join(', ');
  return h('section', { class: 'card identity', 'aria-label': 'Patient identification' },
    h('div', null,
      h('div', { class: 'name' }, c.displayName),
      h('div', { class: 'cid' }, c.combinedId, ...warns)),
    fld('Age', c.demographics.age ?? '\u2014', conflicts),
    fld('Gender', g),
    fld('Test day (SGT)', formatDay(c.testDay)),
    fld('Tests', `${formatTime(c.startMs)} \u2192 ${formatTime(c.endMs)} (${c.spanMinutes} min)`, langs ? h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Language: ' + langs) : null));
}
