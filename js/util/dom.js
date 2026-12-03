/** Tiny DOM helpers. Only UI modules import this; the data and interpret core never does. */

/**
 * Create an element. Children may be nodes, strings or arrays. Text is always inserted as text (no HTML injection).
 * @param {string} tag
 * @param {Record<string, any>} [attrs] className, dataset, on* handlers, aria-*, others as attributes
 * @param {...any} kids
 * @returns {HTMLElement}
 */
export function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class' || k === 'className') el.className = v;
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
      else el.setAttribute(k, v === true ? '' : String(v));
    }
  }
  append(el, kids);
  return el;
}

function append(el, kids) {
  for (const k of kids) {
    if (k === null || k === undefined || k === false) continue;
    if (Array.isArray(k)) append(el, k);
    else if (k instanceof Node) el.appendChild(k);
    else el.appendChild(document.createTextNode(String(k)));
  }
}

/**
 * Remove all children of a node and append new ones.
 * @param {HTMLElement} el @param {...any} kids
 */
export function replace(el, ...kids) { el.textContent = ''; append(el, kids); return el; }

/** @param {string} sel @param {ParentNode} [root] @returns {HTMLElement|null} */
export const $ = (sel, root = document) => root.querySelector(sel);

/**
 * Trigger a browser download of text or a Blob.
 * @param {string} filename @param {BlobPart} content @param {string} [mime]
 */
export function download(filename, content, mime = 'text/plain') {
  const blob = content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = h('a', { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1500);
}

/**
 * Build a simple data table element.
 * @param {string[]} head @param {any[][]} rows @param {string} [cls]
 * @returns {HTMLTableElement}
 */
export function table(head, rows, cls = 'dt') {
  return h('table', { class: cls },
    h('thead', null, h('tr', null, head.map(t => h('th', { scope: 'col' }, t)))),
    h('tbody', null, rows.map(r => h('tr', null, r.map(c => h('td', null, c))))));
}
