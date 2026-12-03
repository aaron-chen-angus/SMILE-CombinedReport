/** Tiny in-browser test harness (no Node needed). */
const tests = [];
let current = '';

/** Group label for following tests. @param {string} name */
export function suite(name) { current = name; }

/**
 * Register a test (sync or async).
 * @param {string} name @param {() => any} fn
 */
export function test(name, fn) { tests.push({ suite: current, name, fn }); }

/** Assert truthy. */
export function ok(cond, msg = 'expected truthy') { if (!cond) throw new Error(msg); }

function same(a, b) {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every(k => same(a[k], b[k]));
}

/** Deep equality assert. */
export function eq(actual, expected, msg = '') {
  if (!same(actual, expected)) throw new Error(`${msg} expected ${JSON.stringify(expected)} got ${JSON.stringify(actual)}`.trim());
}

/** Approximate numeric assert. */
export function near(actual, expected, tol = 1e-6, msg = '') {
  if (typeof actual !== 'number' || Math.abs(actual - expected) > tol) throw new Error(`${msg} expected ~${expected} got ${actual}`.trim());
}

/**
 * Run all registered tests and render results.
 * @param {HTMLElement} out
 * @returns {Promise<{pass:number, fail:number, failures:string[]}>}
 */
export async function run(out) {
  let pass = 0, fail = 0; const failures = [];
  let last = null;
  for (const t of tests) {
    if (t.suite !== last) { last = t.suite; const h = document.createElement('h3'); h.textContent = t.suite; out.appendChild(h); }
    const row = document.createElement('div');
    try { await t.fn(); pass++; row.className = 'pass'; row.textContent = '\u2713 ' + t.name; }
    catch (e) { fail++; row.className = 'fail'; row.textContent = '\u2717 ' + t.name + ' \u2014 ' + e.message; failures.push(`${t.suite} :: ${t.name} :: ${e.message}`); }
    out.appendChild(row);
  }
  const sum = document.createElement('h2');
  sum.id = 'summary';
  sum.textContent = `RESULT pass=${pass} fail=${fail}`;
  out.prepend(sum);
  document.title = `RESULT pass=${pass} fail=${fail}`;
  return { pass, fail, failures };
}
