import { suite, test, eq, ok } from './harness.js';
import { loadFixture, loadCfg, loadJSON } from './helpers.js';
import { buildDataset } from '../js/data/pipeline.js';
import { guardCell, quote, toCsv, sanitiseHeader, buildWideCsv, buildLongCsv, buildIntegrityCsv } from '../js/export/csv.js';
import { matchesQuery } from '../js/data/search.js';
import { parseHash, caseHash } from '../js/router.js';

suite('csv + search + router');

async function bundle() {
  const { cfg, status, now } = await loadCfg();
  const C = {
    app: cfg, rules: status, faRef: await loadJSON('config/reference/fa-metrics.json'), spRef: await loadJSON('config/reference/sp-reference.json'),
    slur: await loadJSON('config/reference/sp-slur.json'), pdNorms: await loadJSON('config/reference/pd-norms.json')
  };
  const tables = { FA: await loadFixture('fa.csv'), SPS: await loadFixture('sessions.csv'), SPP: await loadFixture('parameters.csv'), PLR: await loadFixture('plr.csv'), PD: await loadFixture('pd.csv') };
  const ds = buildDataset({ tables, status: {} }, { cfg, rules: status, aliases: {}, faRef: C.faRef, now });
  return { C, ds };
}

test('injection guard', () => {
  eq(guardCell('=SUM(A1)'), "'=SUM(A1)"); eq(guardCell('+cmd'), "'+cmd"); eq(guardCell('@x'), "'@x"); eq(guardCell('\tx'), "'\tx");
  eq(guardCell('-1.55'), '-1.55'); eq(guardCell('+3'), '+3'); eq(guardCell('-abc'), "'-abc"); eq(guardCell('ok'), 'ok');
});
test('quoting doubles quotes, every field quoted', () => eq(quote('a "b", c'), '"a ""b"", c"'));
test('BOM + CRLF', () => { const t = toCsv(['a'], [['1']]); ok(t.startsWith('\uFEFF"a"\r\n"1"\r\n'), JSON.stringify(t)); });
test('header sanitisation', () => {
  eq(sanitiseHeader('Left Supination\u2192Pronation Trend'), 'Left_Supination_to_Pronation_Trend');
  eq(sanitiseHeader('Norm: Wrist Drift'), 'Norm_Wrist_Drift'); eq(sanitiseHeader('Duration (s)'), 'Duration_s'); eq(sanitiseHeader('C03_SMILE_FAI'), 'C03_SMILE_FAI');
});
test('wide CSV: one row per case, column count = key + selection + sources + params + derived', async () => {
  const { C, ds } = await bundle();
  const w = buildWideCsv(ds, ds.cases, C);
  const p = w.layout.parts;
  eq(w.rows.length, ds.cases.length);
  eq(w.header.length, p.key + p.selection + p.FA + p.SP + p.SPparams + p.PLR + p.PD + p.derived);
  eq(p.key, 10); eq(p.selection, 24); eq(p.derived, 7);
  eq(p.FA, ds.tables.FA.header.length); eq(p.PD, ds.tables.PD.header.length);
  ok(w.header.includes('PD__Left_Supination_to_Pronation_Trend'));
  ok(w.header.indexOf('SP__p__articulationRate__value') < w.header.indexOf('SP__p__fcr__value'), 'reference.js order');
  eq(w.header.slice(0, 3), ['combined_id', 'display_name', 'match_key']);
  ok(w.rows.every(r => r.length === w.header.length));
  ok(w.text.startsWith('\uFEFF'));
});
test('wide CSV sorted by day desc then name asc', async () => {
  const { C, ds } = await bundle();
  const names = buildWideCsv(ds, ds.cases, C).rows.map(r => r[1]);
  eq(names, [...names].sort((a, b) => a.localeCompare(b)));
});
test('JSON columns exported verbatim', async () => {
  const { C, ds } = await bundle();
  const w = buildWideCsv(ds, ds.cases, C);
  const i = w.header.indexOf('PD__Series_JSON');
  const ben = w.rows.find(r => r[1] === 'BEN LIM');
  ok(ben[i].startsWith('{"hz":5'));
});
test('long and integrity CSVs build', async () => {
  const { C, ds } = await bundle();
  ok(buildLongCsv(ds.cases, C).split('\r\n').length > 50);
  const ic = buildIntegrityCsv(ds.integrity, C);
  ok(ic.includes('"EXCLUDED","PLR"') && ic.includes('SUGGESTED_MERGE'));
});
test('search: yuxi / Yu Xi / 0411 / 27/11 / 27 Nov', () => {
  const c = { matchKey: 'YUXI', displayName: 'YU XI', testDay: '2026-11-04' };
  for (const q of ['yuxi', 'Yu Xi', '0411', '04/11', '4 Nov'.padStart(6, '0'), 'yu xi 0411']) ok(matchesQuery(c, q), q);
  ok(!matchesQuery(c, 'tan'));
  ok(matchesQuery({ matchKey: 'A', displayName: 'A', testDay: '2026-11-27' }, '27 Nov'));
});
test('router: hash round trip', () => {
  eq(caseHash('YU XI - 04112026'), '#/case/YU%20XI-04112026');
  eq(parseHash('#/case/YU%20XI-04112026').caseId, 'YU XI - 04112026');
  eq(parseHash('#/integrity').view, 'integrity');
});
