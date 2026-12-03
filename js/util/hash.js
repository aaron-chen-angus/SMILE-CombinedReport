/**
 * Small deterministic string hash (FNV-1a 32-bit) returned as 6 hex chars. Not cryptographic.
 * @param {string} s
 * @returns {string}
 */
export function hash6(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0').slice(0, 6).toUpperCase();
}
