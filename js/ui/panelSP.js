/** Speech Signal panel (spec 7.4). */
import { h, table } from '../util/dom.js';
import { fx } from '../util/format.js';
import { createSpeechRadar } from '../charts/speechRadar.js';
import { drawSlur, slurBadgeText } from '../charts/slurPlots.js';
import { darkTheme } from '../charts/theme.js';
import { evaluateSlur, slurSummary } from '../interpret/slur.js';
import { wordMatch } from '../interpret/wordMatch.js';
import { panelFrame, kpi, chartBox, track } from './panelCommon.js';

export const XCRIPT_CAPTION = 'Browser speech recognition; accuracy varies with accent, noise and language. Transcript content is not part of the motor-speech score.';
export const WM_LABEL = 'ASR intelligibility proxy \u2014 not a clinical intelligibility score.';
export const DYS_EXPLAINER = 'Slowed articulation rate and increased pause burden (fluency); vowel centralisation (higher FCR, lower F2i/F2u) meaning articulatory undershoot; monopitch and monoloudness (lower F0 SD, lower intensity SD; F0 disabled for tonal languages); voice quality (lower CPPS, lower HNR); broken voicing (lower voiced fraction). Converging deviation across several markers is the signal; a single marker is not.';

/**
 * Out-of-range parameters sorted by |z| (spec 7.4.1).
 * @param {object} sp SPData
 * @returns {object[]}
 */
export function flaggedParams(sp) {
  return sp.params.filter(p => p.flag === 'watch' || p.flag === 'out').sort((a, b) => Math.abs(b.z ?? 0) - Math.abs(a.z ?? 0));
}

function zbar(z) {
  if (z === null) return '\u2014';
  const pos = v => `${((Math.max(-4, Math.min(4, v)) + 4) / 8) * 100}%`;
  return h('div', { class: 'zbar', title: `z = ${z.toFixed(1)}`, role: 'img', 'aria-label': `z ${z.toFixed(1)}` }, h('b', { style: { left: pos(-2) } }), h('b', { style: { left: pos(2) } }), h('i', { style: { left: `calc(${pos(z)} - 1px)` } }));
}

function alignedTranscript(wm) {
  return wm.ops.map(o => {
    if (o.op === 'ok') return h('span', null, o.ref + (wm.level === 'word' ? ' ' : ''));
    if (o.op === 'omit') return h('span', { class: 'w-omit', title: 'omitted' }, o.ref + (wm.level === 'word' ? ' ' : ''));
    if (o.op === 'sub') return h('span', { class: 'w-sub', title: `heard "${o.hyp}"` }, `${o.ref}\u2192${o.hyp}` + (wm.level === 'word' ? ' ' : ''));
    return h('span', { class: 'w-ins', title: 'inserted' }, `+${o.hyp}` + (wm.level === 'word' ? ' ' : ''));
  });
}

/**
 * Render the Speech panel.
 * @param {object} cs @param {object} C @param {{expanded:boolean,onExpand:Function}} ui
 * @returns {HTMLElement}
 */
export function renderSP(cs, C, ui) {
  const rec = cs.selected.SP, d = rec.data;
  const slur = evaluateSlur(d, C.slur), ss = slurSummary(slur);
  const wm = wordMatch(d.script, d.transcripts.read, d.language, C.app.wordMatch);
  const fl = flaggedParams(d);
  const di = d.deviationIndex;
  const kpis = [
    kpi('Deviation index', di === null ? null : `${Math.round(di)}/100`, { status: rec.status, note: `bands ${C.rules.SP.borderlineAtOrAbove}/${C.rules.SP.flaggedAtOrAbove}` }),
    kpi('Language', d.languageName || d.language),
    kpi('Flagged parameters', `${fl.filter(p => p.flag === 'out').length} out \u00b7 ${fl.filter(p => p.flag === 'watch').length} watch`),
    kpi('Slur markers', `${ss.n} of ${ss.m}`, { note: 'resemble impaired (of eligible)' }),
    kpi('Word match', wm.pct === null ? null : `${wm.pct}%`, { note: `${wm.level === 'char' ? 'character' : 'word'} level \u00b7 dashboard-derived` }),
    kpi('Quality / gating', d.paramsMissing ? 'Params missing' : 'OK', { status: d.paramsMissing ? 'unable' : '', note: slur.filter(r => r.gated && r.gated !== 'not measured').length ? `${slur.filter(r => r.gated && r.gated !== 'not measured').length} markers gated` : '' })
  ];
  const alt = 'Speech domain scores: ' + C.spRef.domains.map(([k, l]) => `${l} ${d.domains[k] ?? 'n/a'}`).join(', ');
  const { box, canvas } = chartBox(300, alt);
  const cells = slur.map(r => {
    const cv = h('canvas', { role: 'img', 'aria-label': `${r.label}: value ${r.value ?? 'n/a'}, ${slurBadgeText(r, C.slur)}` });
    const bcls = r.gated ? 'unable' : r.badge === 'impaired' ? 'flagged' : r.badge === 'overlap' ? 'borderline' : 'within';
    requestAnimationFrame(() => drawSlur(cv, r, darkTheme));
    return h('div', { class: `slurcell${r.gated ? ' gated' : ''}` }, h('h4', null, r.label), cv,
      h('div', { class: `b stat ${bcls}` }, slurBadgeText(r, C.slur)),
      h('div', { class: 'muted', style: { fontSize: '11px' } }, r.value === null ? '' : `${fx(r.value, 2)} ${r.unit}`));
  });
  requestAnimationFrame(() => { try { track(createSpeechRadar(canvas, rec, darkTheme, C)); } catch (e) { box.replaceWith(h('div', { class: 'warnbar' }, 'Chart unavailable: ' + e.message)); } });
  const rangeOf = p => { const r = C.spRef.ref[p.parameter]; return r ? `${r.lo}\u2013${r.hi} ${r.u}` : '\u2014'; };
  const pRow = p => [p.label || p.parameter, `${fx(p.value, 2)} ${p.unit}`, rangeOf(p), zbar(p.z), h('span', { class: `stat ${p.flag === 'out' ? 'flagged' : p.flag === 'watch' ? 'borderline' : 'within'}` }, p.flag), p.task, p.provisional ? '\u25E6' : ''];
  const body = [
    h('div', { class: 'two', style: { gridTemplateColumns: ui.expanded ? '1fr 1.6fr' : '1fr 1.25fr' } }, h('div', null, h('h4', { class: 'head', style: { fontSize: '11px', color: 'var(--cyan)' } }, 'Domain profile'), box),
      h('div', null, h('h4', { class: 'head', style: { fontSize: '11px', color: 'var(--cyan)' } }, 'Dysarthria markers'), h('div', { class: 'slurgrid' }, cells),
        h('p', { class: 'caption' }, 'Green = control distribution, rose = impaired distribution, white needle = this patient. Likelihood ratios are shown per marker and never combined.'))),
    h('h4', { class: 'head', style: { fontSize: '11px', color: 'var(--cyan)', margin: '10px 0 4px' } }, 'Key indicators outside reference'),
    fl.length ? h('div', { class: 'tablewrap', style: { maxHeight: '220px' } }, table(['Parameter', 'Value', 'Typical range', 'z (\u00b14, \u00b12 marked)', 'Flag', 'Task', 'Prov.'], fl.map(pRow)))
      : h('p', { class: 'muted' }, d.paramsMissing ? 'Parameter rows not found for this session.' : 'All parameters within reference ranges'),
    h('div', { class: 'two', style: { marginTop: '10px' } },
      h('div', { class: 'xcript' }, h('h4', null, `Reading task \u00b7 word match ${wm.pct === null ? '\u2014' : wm.pct + '%'}`),
        h('div', { class: 'muted', style: { fontSize: '12px' } }, 'Target: ', d.script || '\u2014'),
        h('div', { style: { marginTop: '6px' } }, wm.ops.length ? alignedTranscript(wm) : d.transcripts.read || '\u2014'),
        h('div', { class: 'muted', style: { fontSize: '11px', marginTop: '6px' } }, WM_LABEL)),
      h('div', { class: 'xcript' }, h('h4', null, 'Free speech'), h('div', null, d.transcripts.free || '\u2014'))),
    h('p', { class: 'caption' }, XCRIPT_CAPTION),
    h('details', null, h('summary', null, 'Key dysarthria markers explained'), h('p', { class: 'note' }, DYS_EXPLAINER))
  ];
  const detail = () => [h('h3', { style: { fontSize: '12px', color: 'var(--cyan)', margin: '12px 0 6px' } }, 'All parameters'),
    h('div', { class: 'tablewrap' }, table(['Parameter', 'Value', 'Typical range', 'z', 'Flag', 'Task', 'Prov.'], d.params.map(pRow))),
    h('p', null, h('strong', null, 'Domains: '), C.spRef.domains.map(([k, l]) => `${l} ${d.domains[k] ?? '\u2014'}`).join(' \u00b7 '))];
  return panelFrame({ test: 'SP', title: 'Speech Signal', rec, cs, C, kpis, body, detail, expanded: ui.expanded, onExpand: ui.onExpand });
}
