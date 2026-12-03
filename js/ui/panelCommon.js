/** Shared panel frame: header, meta line (R4.4/R4.5), KPI row (max 6), talking points, expand. */
import { h } from '../util/dom.js';
import { formatTime } from '../util/time.js';
import { talkingPoints } from '../interpret/talkingPoints.js';
import { statusLabel } from './statusStrip.js';

const charts = new Set();

/** Track a Chart instance so it can be destroyed on re-render. @param {any} c @returns {any} */
export function track(c) { if (c) charts.add(c); return c; }

/** Destroy every tracked chart (call before re-rendering the dashboard). */
export function destroyCharts() { for (const c of charts) { try { c.destroy(); } catch { /* ignore */ } } charts.clear(); }

/**
 * KPI tile.
 * @param {string} label @param {string|number} value @param {{status?:string, note?:string, title?:string}} [o]
 * @returns {HTMLElement}
 */
export function kpi(label, value, o = {}) {
  return h('div', { class: `kpi ${o.status || ''}`, title: o.title || null }, h('label', null, label), h('div', { class: 'v' }, value === null || value === undefined || value === '' ? '\u2014' : value), o.note ? h('div', { class: 'n' }, o.note) : null);
}

/**
 * Chart container with a canvas and an accessible text alternative.
 * @param {number} height px @param {string} alt
 * @returns {{box:HTMLElement, canvas:HTMLCanvasElement}}
 */
export function chartBox(height, alt) {
  const canvas = h('canvas', { role: 'img', 'aria-label': alt });
  return { box: h('div', { class: 'chartbox', style: { height: `${height}px` } }, canvas), canvas };
}

/**
 * Panel frame.
 * @param {{test:string, title:string, rec:object, cs:object, C:object, kpis:HTMLElement[], body:any[], detail?:()=>any[], expanded:boolean, onExpand:(t:string)=>void}} p
 * @returns {HTMLElement}
 */
export function panelFrame(p) {
  const { test, rec, cs, C } = p;
  const earlier = cs.superseded[test].length;
  const meta = [
    `Test time ${formatTime(rec.tsMs, true)} SGT`,
    rec.appVersion ? `app ${rec.appVersion}` : 'app version not recorded',
    rec.thresholdsVersion ? `thresholds ${rec.thresholdsVersion}` : null,
    `quality: ${rec.quality.label || '\u2014'}`
  ].filter(Boolean).join(' \u00b7 ');
  const tps = talkingPoints(rec, C);
  const detail = p.expanded && p.detail ? h('div', { class: 'detail' }, p.detail()) : null;
  return h('section', { class: `card panel${p.expanded ? ' expanded' : ''}`, id: `panel-${test}`, 'aria-labelledby': `h-${test}` },
    h('header', null,
      h('div', null, h('h2', { id: `h-${test}` }, p.title), h('div', { class: 'panel-meta' }, meta,
        earlier ? h('span', { class: 'badge', title: cs.superseded[test].map(r => r.tsSGT).join(', ') }, `${earlier} earlier attempt${earlier > 1 ? 's' : ''} today`) : null)),
      h('div', { style: { display: 'flex', gap: '10px', alignItems: 'center' } },
        statusLabel(rec.status, C.rules),
        h('button', { class: 'btn sm', type: 'button', 'aria-expanded': String(p.expanded), onclick: () => p.onExpand(test) }, p.expanded ? 'Collapse' : 'Expand'))),
    rec.dashboardRule ? h('div', { class: 'note' }, `Status uses a dashboard rule: ${rec.statusReason}`) : null,
    h('div', { class: 'kpis' }, p.kpis.slice(0, 6)),
    p.body,
    h('details', { class: 'talk' }, h('summary', null, 'Talking points'), h('ul', null, tps.map(t => h('li', null, t)))),
    detail);
}
