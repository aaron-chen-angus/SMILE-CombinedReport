import { suite, test, eq } from './harness.js';
import { cleanName, matchKeyOf, classifyName, buildAliasMap, buildDisplayMap } from '../js/data/normalise/names.js';

suite('names');
const cfg = { placeholderNames: ['TEST', 'NA', 'NIL', 'ANON', 'ANONYMOUS', 'UNKNOWN', 'XXX', 'ASD', 'QWE'], excludeNames: ['^A2$', '^JAMES2$'] };
const none = new Map();

test('variants share one match key', () => {
  for (const n of ['Yu Xi', 'yu xi', 'YUXI', 'Yu  Xi', ' YU\u200B XI ']) eq(matchKeyOf(n), 'YUXI', n);
});
test('punctuation removed from key', () => eq(matchKeyOf('G.Premavas'), 'GPREMAVAS'));
test('cleanName collapses spaces and uppercases', () => eq(cleanName('  yu   xi '), 'YU XI'));
test('NFKC (full-width letters)', () => eq(cleanName('\uFF39\uFF35'), 'YU'));
test('Unicode names keep letters', () => { eq(matchKeyOf('陈美玲'), '陈美玲'); eq(matchKeyOf('முருகன்'), 'முருகன்'); });
test('blank and placeholder names are excluded', () => {
  eq(classifyName('', cfg, none).reason, 'NAME_BLANK');
  eq(classifyName('  ', cfg, none).reason, 'NAME_BLANK');
  eq(classifyName('Test', cfg, none).reason, 'NAME_BLANK');
  eq(classifyName('...', cfg, none).reason, 'NAME_BLANK');
});
test('excludeNames regex', () => { eq(classifyName('A2', cfg, none).reason, 'NAME_EXCLUDED'); eq(classifyName('James2', cfg, none).reason, 'NAME_EXCLUDED'); eq(classifyName('James', cfg, none).ok, true); });
test('honorifics are not auto-stripped', () => eq(classifyName('Mdm Rabiah', cfg, none).matchKey, 'MDMRABIAH'));
test('aliases applied before key', () => {
  const am = buildAliasMap({ 'Mdm Rabiah': 'Rabiah' });
  const c = classifyName('mdm  rabiah', cfg, am);
  eq(c.matchKey, 'RABIAH'); eq(c.aliasedName, 'RABIAH');
});
test('display name: most frequent wins', () => {
  const items = [['YU XI', 1], ['YU XI', 2], ['YU XI', 3], ['YUXI', 4]].map(([n, t]) => ({ matchKey: 'YUXI', aliasedName: n, tsMs: t }));
  eq(buildDisplayMap(items).get('YUXI'), 'YU XI');
});
test('display name: tie prefers spaced variant', () => {
  const items = [{ matchKey: 'YUXI', aliasedName: 'YUXI', tsMs: 9 }, { matchKey: 'YUXI', aliasedName: 'YU XI', tsMs: 1 }];
  eq(buildDisplayMap(items).get('YUXI'), 'YU XI');
});
test('display name: further tie prefers most recent', () => {
  const items = [{ matchKey: 'AB', aliasedName: 'A B', tsMs: 1 }, { matchKey: 'AB', aliasedName: 'A  B'.replace('  ', ' '), tsMs: 1 }, { matchKey: 'AB', aliasedName: 'A-B', tsMs: 5 }];
  eq(buildDisplayMap(items).get('AB'), 'A B');
});
