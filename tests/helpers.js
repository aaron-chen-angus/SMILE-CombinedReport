/** Test helpers: load config JSON and fixture CSVs relative to the site root. */

const textCache = new Map();

async function getText(url) {
  if (textCache.has(url)) return textCache.get(url);
  let lastErr;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
      const t = await r.text();
      textCache.set(url, t);
      return t;
    } catch (e) { lastErr = e; await new Promise(res => setTimeout(res, 150 * (i + 1))); }
  }
  throw new Error(`${lastErr.message} (${url})`);
}

/** @param {string} path relative to site root @returns {Promise<any>} fresh deep copy (cached fetch with retry) */
export async function loadJSON(path) {
  return JSON.parse(await getText(new URL('../' + path, import.meta.url).href));
}

/**
 * Parse a fixture CSV into a table {header, rows}.
 * @param {string} name file in tests/fixtures
 * @returns {Promise<{header:string[], rows:Record<string,string>[]}>}
 */
export async function loadFixture(name) {
  const text = await getText(new URL('./fixtures/' + name, import.meta.url).href);
  const p = globalThis.Papa.parse(text.replace(/^\uFEFF/, ''), { header: true, skipEmptyLines: 'greedy' });
  return { header: p.meta.fields, rows: p.data };
}

/** Standard test configuration (app config with a fixed "now"). */
export async function loadCfg() {
  const cfg = await loadJSON('config/app.config.json');
  const status = await loadJSON('config/status-rules.json');
  return { cfg, status, now: Date.parse('2026-12-03T04:00:00Z') };
}
