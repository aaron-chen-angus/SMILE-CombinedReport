import { suite, test, eq, ok, near } from './harness.js';
import { loadFixture, loadCfg, loadJSON } from './helpers.js';
import { buildDataset } from '../js/data/pipeline.js';

suite('adapters + fixture dataset');

async function dataset() {
  const { cfg, status, now } = await loadCfg();
  const faRef = await loadJSON('config/reference/fa-metrics.json');
  const tables = { FA: await loadFixture('fa.csv'), SPS: await loadFixture('sessions.csv'), SPP: await loadFixture('parameters.csv'), PLR: await loadFixture('plr.csv'), PD: await loadFixture('pd.csv') };
  const al = await loadJSON('config/aliases.json');
  return buildDataset({ tables, status: {} }, { cfg, rules: status, aliases: al.aliases, faRef, now });
}
const byId = (ds, id) => ds.cases.find(c => c.combinedId.startsWith(id));

test('six complete cases, in newest-first order', async () => {
  const ds = await dataset();
  eq(ds.cases.map(c => c.displayName).sort(), ['ALICE TAN', 'BEN LIM', 'DEV KUMAR', 'EVE YU', 'முருகன்', '陈美玲'].sort());
});
test('partial cases include the Rabiah / Farid / Gina / Hari groups', async () => {
  const ds = await dataset();
  const keys = ds.partials.map(p => p.matchKey);
  for (const k of ['RABIAH', 'MDMRABIAH', 'FARID', 'GINAONG', 'HARI']) ok(keys.includes(k), k);
});
test('exclusions: blank FA name, synthetic PLR, blank PLR name', async () => {
  const ds = await dataset();
  eq(ds.exclusions.map(e => `${e.test}:${e.reason}`).sort(), ['FA:NAME_BLANK', 'PLR:NAME_BLANK', 'PLR:SYNTHETIC']);
  ok(ds.integrity.reconcile, 'valid + excluded = rows for every source');
});
test('Alice: latest FA attempt selected, one superseded', async () => {
  const c = byId(await dataset(), 'ALICE TAN');
  eq(c.selected.FA.data.composites.indicator, 'green');
  eq(c.superseded.FA.length, 1);
  eq(c.combinedId, 'ALICE TAN - 27112026');
});
test('Dev: 4 PLR attempts, latest asymmetric is flagged', async () => {
  const c = byId(await dataset(), 'DEV KUMAR');
  eq(c.superseded.PLR.length, 3);
  eq(c.selected.PLR.status, 'flagged');
});
test('Ben: FA flagged central/R, PD flagged, SP borderline, PLR within', async () => {
  const c = byId(await dataset(), 'BEN LIM');
  eq([c.selected.FA.status, c.selected.SP.status, c.selected.PLR.status, c.selected.PD.status], ['flagged', 'borderline', 'within', 'flagged']);
  eq(c.selected.FA.data.composites.affectedSide, 'R');
  eq(c.selected.FA.data.metrics.S02.flag, 'sig');
});
test('Ben: patched columns parsed (emotion, trace, series)', async () => {
  const c = byId(await dataset(), 'BEN LIM');
  near(c.selected.FA.data.phaseEmotion.P5.happy, 0.8);
  eq(c.selected.PLR.data.eyes.right.trace.length, 9);
  eq(c.selected.PLR.data.eyes.right.trace[6][1], null);
  eq(c.selected.PLR.data.protocol.stimulusMs, 1000);
  eq(c.selected.PD.data.series.onset.R, 0.4);
});
test('Alice: patched columns absent give null, never fabricated', async () => {
  const c = byId(await dataset(), 'ALICE TAN');
  eq(c.selected.FA.data.phaseEmotion, null);
  eq(c.selected.PLR.data.eyes.right.trace, null);
  eq(c.selected.PD.data.series, null);
});
test('Chen: Unicode name, SP flagged with params joined', async () => {
  const c = byId(await dataset(), '陈美玲');
  eq(c.selected.SP.status, 'flagged');
  ok(c.selected.SP.data.params.length === 4);
});
test('Eve: unable mix', async () => {
  const c = byId(await dataset(), 'EVE YU');
  eq(Object.values(c.selected).map(r => r.status), ['unable', 'unable', 'unable', 'unable']);
  eq(c.selected.SP.data.paramsMissing, true);
});
test('PLR derived values', async () => {
  const c = byId(await dataset(), 'DEV KUMAR');
  near(c.selected.PLR.data.anisocoriaMm, 1.4, 1e-9);
});
test('FA age derived from year of birth and test year', async () => {
  const c = byId(await dataset(), 'ALICE TAN');
  eq(c.selected.FA.demographics.age, 76);
  eq(c.demographics.conflicts.length, 0);
});
test('Rabiah suggestion is produced from the fixtures', async () => {
  const ds = await dataset();
  const s = ds.suggestions.find(x => x.matchKey === 'RABIAH');
  ok(s && s.candidates[0].alias.from === 'MDM RABIAH');
});
test('unknown extra columns pass through to raw', async () => {
  const c = byId(await dataset(), 'BEN LIM');
  ok('X12_phase_json' in c.selected.FA.raw);
});
