/** Loads every /config JSON into one reference bundle. Fetch-only (no DOM); the base URL is passed in. */

const FILES = {
  app: 'config/app.config.json', sources: 'config/sources.json', aliases: 'config/aliases.json',
  rules: 'config/status-rules.json', tp: 'config/talking-points.json', refs: 'config/references.json',
  faRef: 'config/reference/fa-metrics.json', faThr: 'config/reference/fa-thresholds.json',
  spRef: 'config/reference/sp-reference.json', slur: 'config/reference/sp-slur.json',
  plrCtx: 'config/reference/plr-context.json', pdNorms: 'config/reference/pd-norms.json'
};

async function getJSON(url) {
  let last;
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch(url, { cache: 'no-cache' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) { last = e; await new Promise(res => setTimeout(res, 200 * (i + 1))); }
  }
  throw new Error(`Cannot load ${url}: ${last.message}`);
}

/**
 * Load the config bundle.
 * @param {string} baseUrl URL of the site root (e.g. new URL('../', import.meta.url))
 * @returns {Promise<{app:object,sources:object,aliases:Record<string,string>,rules:object,tp:object,refs:object,faRef:object,faThr:object,spRef:object,slur:object,plrCtx:object,pdNorms:object}>}
 */
export async function loadConfig(baseUrl) {
  const out = {};
  await Promise.all(Object.entries(FILES).map(async ([k, p]) => { out[k] = await getJSON(new URL(p, baseUrl).href); }));
  out.aliases = out.aliases.aliases || {};
  return out;
}
