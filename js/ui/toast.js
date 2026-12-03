/** Toast notifications. */
import { h } from '../util/dom.js';

/**
 * Show a toast.
 * @param {string} msg @param {'info'|'warn'|'err'} [kind] @param {number} [ms]
 */
export function toast(msg, kind = 'info', ms = 4500) {
  let host = document.getElementById('toasts');
  if (!host) { host = h('div', { id: 'toasts', 'aria-live': 'polite' }); document.body.appendChild(host); }
  const t = h('div', { class: `toast ${kind}`, role: kind === 'err' ? 'alert' : 'status' }, msg);
  host.appendChild(t);
  setTimeout(() => t.remove(), ms);
}
