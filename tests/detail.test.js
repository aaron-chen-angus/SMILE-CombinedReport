import { suite, test, eq, ok, near } from './harness.js';
import { loadFixture, loadCfg, loadJSON } from './helpers.js';
import { buildDataset } from '../js/data/pipeline.js';
import { detectTable } from '../js/data/sources/csvUploadSource.js';
import { checkSignature, emptyOptional } from '../js/data/sources/tables.js';
import { emotionRows } from '../js/charts/faEmotionChart.js';
import { pdSeriesPanels } from '../js/charts/pdChart.js';

suite('detail tabs (Emotions / Traces / TimeSeries)');

async function dataset(withDetail = true) {
  const { cfg, status, now } = await loadCfg();
  const faRef = await loadJSON('config/reference/fa-metrics.json');
  const tables = { FA: await loadFixture('fa.csv'), SPS: await loadFixture('sessions.csv'), SPP: await loadFixture('parameters.csv'), PLR: await loadFixture('plr.csv'), PD: await loadFixture('pd.csv') };
  if (withDetail) Object.assign(tables, { FAE: await loadFixture('fa_emotions.csv'), PLRT: await loadFixture('plr_traces.csv'), PDT: await loadFixture('pd_timeseries.csv') });
  return buildDataset({ tables, status: {} }, { cfg, rules: status, aliases: {}, faRef, now });
}
const dev = ds => ds.cases.find(c => c.displayName === 'DEV KUMAR');

test('upload detection recognises the three detail tabs and still the main tabs', async () => {
  const sources = await loadJSON('config/sources.json');
  for (const [file, key] of [['fa_emotions.csv', 'FAE'], ['plr_traces.csv', 'PLRT'], ['pd_timeseries.csv', 'PDT'], ['fa.csv', 'FA'], ['plr.csv', 'PLR'], ['pd.csv', 'PD']]) {
    eq(detectTable((await loadFixture(file)).header, sources), key, file);
  }
});
test('missing optional tab is not an error; wrong required tab is', async () => {
  const sources = await loadJSON('config/sources.json');
  let msg = '';
  try { checkSignature({ header: ['name', 'age'] }, sources.FAE); } catch (e) { msg = e.message; }
  eq(msg, 'TAB_NOT_CREATED');
  ok(emptyOptional(msg).ok === true && /not created yet/.test(emptyOptional(msg).note));
  let req = '';
  try { checkSignature({ header: ['x'] }, sources.PLR); } catch (e) { req = e.message; }
  ok(/Unexpected columns/.test(req));
});
test('without detail tabs Dev has no time series (labelled fallback)', async () => {
  const c = dev(await dataset(false));
  eq(c.selected.FA.data.phaseEmotion, null);
  eq(c.selected.PLR.data.eyes.left.trace, null);
  eq(c.selected.PD.data.series, null);
});
test('FA Emotions linked by M03 + name fallback', async () => {
  const c = dev(await dataset());
  const pe = c.selected.FA.data.phaseEmotion;
  near(pe.P5.happy, 0.86, 1e-9);
  eq(Object.keys(pe).length, 9);
  const rows = emotionRows(c.selected.FA.data, await loadJSON('config/reference/fa-metrics.json'));
  eq(rows.map(r => r.id), ['P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7', 'P8', 'P9']);
  eq(rows[4].dominant, 'happy');
  near(Object.values(rows[0].pct).reduce((a, b) => a + b, 0), 100, 1e-6);
});
test('PLR Traces linked to the latest attempt only, with gaps and protocol', async () => {
  const c = dev(await dataset());
  const d = c.selected.PLR.data;
  eq(d.eyes.right.trace.length, 110);
  eq(d.eyes.left.trace[0][0], -1000);
  ok(d.eyes.left.trace.some(p => p[1] === null), 'blink gap kept as null');
  eq(d.protocol, { baselineMs: 1000, stimulusMs: 2500, redilationMs: 2000, order: 'right,left' });
  ok(c.superseded.PLR.every(r => r.data.eyes.right.trace === null), 'earlier attempts not linked');
});
test('PD TimeSeries: both arms, all measures, aligned time axis', async () => {
  const c = dev(await dataset());
  const s = c.selected.PD.data.series;
  eq(s.t.length, 151); eq(s.t[150], 30);
  eq(s.L.drift.length, 151); eq(s.R.fingerCurl.length, 151);
  ok(s.R.palm.some(v => v === null), 'gap kept');
  const panels = pdSeriesPanels(s, await loadJSON('config/reference/pd-norms.json'));
  eq(panels.map(p => p.key), ['drift', 'palm', 'elbow', 'armTorso', 'fingerCurl', 'fingerSpread']);
});
test('legacy inline columns still win (Ben keeps his Series JSON)', async () => {
  const ben = (await dataset()).cases.find(c => c.displayName === 'BEN LIM');
  eq(ben.selected.PD.data.series.onset.R, 0.4);
  eq(ben.selected.PLR.data.eyes.right.trace.length, 9);
});
test('integrity reports detail rows and links', async () => {
  const I = (await dataset()).integrity;
  eq(I.detail.FAE, { rows: 10, groups: 2, linked: 1 });
  eq(I.detail.PLRT.linked, 1); eq(I.detail.PDT.linked, 1);
  eq(I.detail.PDT.rows, 303);
});
