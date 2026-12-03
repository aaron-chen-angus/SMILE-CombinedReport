/**
 * Levenshtein distance between two strings or token arrays. Pure.
 * @param {string|string[]} a @param {string|string[]} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  const A = Array.isArray(a) ? a : Array.from(a), B = Array.isArray(b) ? b : Array.from(b);
  if (!A.length) return B.length;
  if (!B.length) return A.length;
  let prev = Array.from({ length: B.length + 1 }, (_, i) => i);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[B.length];
}

/**
 * Align two token arrays and return per-token operations (for word-match highlighting).
 * @param {string[]} ref @param {string[]} hyp
 * @returns {{op:'ok'|'omit'|'sub'|'ins', ref?:string, hyp?:string}[]}
 */
export function alignTokens(ref, hyp) {
  const n = ref.length, m = hyp.length;
  const d = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) d[i][0] = i;
  for (let j = 0; j <= m; j++) d[0][j] = j;
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (ref[i - 1] === hyp[j - 1] ? 0 : 1));
  }
  const out = [];
  let i = n, j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && ref[i - 1] === hyp[j - 1] && d[i][j] === d[i - 1][j - 1]) { out.push({ op: 'ok', ref: ref[i - 1], hyp: hyp[j - 1] }); i--; j--; }
    else if (i > 0 && j > 0 && d[i][j] === d[i - 1][j - 1] + 1) { out.push({ op: 'sub', ref: ref[i - 1], hyp: hyp[j - 1] }); i--; j--; }
    else if (i > 0 && d[i][j] === d[i - 1][j] + 1) { out.push({ op: 'omit', ref: ref[i - 1] }); i--; }
    else { out.push({ op: 'ins', hyp: hyp[j - 1] }); j--; }
  }
  return out.reverse();
}
