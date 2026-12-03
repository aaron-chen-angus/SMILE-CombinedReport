import { suite, test, eq, ok } from './harness.js';
import { quick, four } from './builders.js';

suite('matching (spec 5.6 worked examples)');

test('one case from four spelling variants', async () => {
  const ds = await quick(four(['Yu Xi', 'yu xi', 'YU XI', 'Yu  Xi']));
  eq(ds.cases.length, 1);
  eq(ds.cases[0].combinedId, 'YU XI - 27112026');
  eq(ds.partials.length, 0);
});

test('display name = most frequent variant (YuXi x1 vs Yu Xi x3)', async () => {
  const ds = await quick(four(['YuXi', 'Yu Xi', 'Yu Xi', 'Yu Xi']));
  eq(ds.cases[0].displayName, 'YU XI');
});

test('honorific variant stays partial and a merge is suggested, never automatic', async () => {
  const ds = await quick(four(['Rabiah', 'Rabiah', 'Mdm Rabiah', 'Rabiah']));
  eq(ds.cases.length, 0);
  const g = ds.partials.find(p => p.matchKey === 'RABIAH');
  eq(g.missing, ['PLR']);
  const s = ds.suggestions.find(x => x.matchKey === 'RABIAH' && x.test === 'PLR');
  ok(s, 'suggestion exists');
  eq(s.candidates[0].alias, { from: 'MDM RABIAH', to: 'RABIAH' });
});

test('alias in config merges the honorific variant', async () => {
  const ds = await quick(four(['Rabiah', 'Rabiah', 'Mdm Rabiah', 'Rabiah']), {}, { 'MDM RABIAH': 'RABIAH' });
  eq(ds.cases.length, 1);
  eq(ds.cases[0].combinedId, 'RABIAH - 27112026');
});

test('PLR at 16:30Z belongs to the next SGT day, so the case is partial', async () => {
  const l = four('Tan');
  l[2][2] = '2026-11-27T16:30:00Z';
  const ds = await quick(l);
  eq(ds.cases.length, 0);
  ok(ds.partials.some(p => p.testDay === '2026-11-28' && p.present.join() === 'PLR'));
});

test('latest of four PLR attempts is selected, 3 superseded', async () => {
  const l = four('Shivani');
  const plr = ['2026-11-27T04:52:10Z', '2026-11-27T04:53:30Z', '2026-11-27T04:54:00Z', '2026-11-27T04:55:02Z'];
  const list = l.filter(x => x[0] !== 'PLR').concat(plr.map(t => ['PLR', 'Shivani', t]));
  const ds = await quick(list);
  eq(ds.cases.length, 1);
  eq(ds.cases[0].selected.PLR.tsISO, '2026-11-27T04:55:02.000Z');
  eq(ds.cases[0].superseded.PLR.length, 3);
});

test('synthetic and blank rows are excluded with reasons', async () => {
  const ds = await quick([...four('Ann'), ['PLR', 'Synth', '2026-11-27T01:20:00Z', { appVersion: '1.0.0-synthetic' }], ['FA', '', '2026-11-27T01:20:00Z']]);
  const reasons = ds.exclusions.map(e => e.reason).sort();
  eq(reasons, ['NAME_BLANK', 'SYNTHETIC']);
  eq(ds.integrity.reconcile, true);
});

test('unparseable timestamp is excluded as TIME_INVALID', async () => {
  const ds = await quick([['FA', 'Ann', 'not a date']]);
  eq(ds.exclusions[0].reason, 'TIME_INVALID');
});

test('missing source means no complete case, partial lists missing tests', async () => {
  const ds = await quick(four('Ann').filter(x => x[0] !== 'PD'));
  eq(ds.cases.length, 0);
  eq(ds.partials[0].missing, ['PD']);
});

test('collision guard flags same name, far apart, conflicting gender', async () => {
  const l = four('Lee');
  l.push(['PLR', 'Lee', '2026-11-27T10:00:00Z', { gender: 'male', age: '40' }]);
  l[2].push({ gender: 'female', age: '40' });
  const ds = await quick(l);
  eq(ds.cases.length, 1);
  ok(ds.cases[0].warnings.includes('POSSIBLE_DIFFERENT_PEOPLE'));
});

test('long test span adds a warning but keeps the case', async () => {
  const l = four('Ann');
  l[3][2] = '2026-11-27T08:00:00Z';
  const ds = await quick(l);
  eq(ds.cases.length, 1);
  ok(ds.cases[0].warnings.includes('SPAN_LONG'));
});

test('performance: 20,000 rows match in under 3 s (N2)', async () => {
  const list = [];
  for (let i = 0; i < 5000; i++) list.push(...four(`Person ${i % 2500} X`, `2026-11-${String(1 + (i % 25)).padStart(2, '0')}`));
  const t0 = performance.now();
  const ds = await quick(list);
  const ms = performance.now() - t0;
  ok(ds.records.length === 20000, 'records ' + ds.records.length);
  ok(ms < 3000, `took ${Math.round(ms)} ms`);
});
