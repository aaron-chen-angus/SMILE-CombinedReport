import { suite, test, eq, ok } from './harness.js';
import { parseInstant, dayOf, ddmmyyyy, setTimeZone, formatTime } from '../js/util/time.js';
import { normaliseTimestamp } from '../js/data/normalise/time.js';
import { toNum } from '../js/util/num.js';
import { toBool } from '../js/util/bool.js';

setTimeZone('Asia/Singapore', 480);
suite('time / num / bool');

test('ISO with Z', () => eq(parseInstant('2026-11-27T02:30:35.195Z').toISOString(), '2026-11-27T02:30:35.195Z'));
test('ISO with offset', () => eq(parseInstant('2026-09-16T14:03:12+08:00').toISOString(), '2026-09-16T06:03:12.000Z'));
test('ISO without offset is SGT', () => eq(parseInstant('2026-11-27 10:00:00').toISOString(), '2026-11-27T02:00:00.000Z'));
test('gviz Date() month is 0-based', () => eq(parseInstant('Date(2026,10,27,10,0,0)').toISOString(), '2026-11-27T02:00:00.000Z'));
test('DMY string', () => eq(parseInstant('27/11/2026 10:00:00', { dateOrder: 'DMY' }).toISOString(), '2026-11-27T02:00:00.000Z'));
test('MDY string', () => eq(parseInstant('11/27/2026 10:00:00', { dateOrder: 'MDY' }).toISOString(), '2026-11-27T02:00:00.000Z'));
test('ambiguous uses config order', () => eq(parseInstant('04/11/2026 09:00', { dateOrder: 'DMY' }).toISOString(), '2026-11-04T01:00:00.000Z'));
test('Date object passes through', () => ok(parseInstant(new Date('2026-01-02T00:00:00Z')) instanceof Date));
test('garbage is null', () => { eq(parseInstant('hello'), null); eq(parseInstant(''), null); eq(parseInstant('2026-13-40'), null); });
test('SGT midnight boundary 15:59:59Z vs 16:00:00Z', () => {
  eq(dayOf(parseInstant('2026-11-27T15:59:59Z')), '2026-11-27');
  eq(dayOf(parseInstant('2026-11-27T16:00:00Z')), '2026-11-28');
});
test('PLR 16:30Z belongs to the next SGT day', () => eq(dayOf(parseInstant('2026-11-27T16:30:00Z')), '2026-11-28'));
test('ddmmyyyy', () => eq(ddmmyyyy('2026-11-04'), '04112026'));
test('formatTime in SGT', () => eq(formatTime(parseInstant('2026-11-27T02:30:00Z')), '10:30'));

test('normaliseTimestamp picks first parseable candidate', () => {
  const cfg = { minValidDate: '2026-01-01', maxFutureDays: 1, sheetLocaleDateOrder: 'DMY' };
  const now = Date.parse('2026-12-03T04:00:00Z');
  const r = normaliseTimestamp([{ field: 'a', value: '' }, { field: 'b', value: '2026-11-27T02:30:35Z' }], cfg, now);
  eq(r.ok, true); eq(r.tsField, 'b'); eq(r.testDay, '2026-11-27');
});
test('normaliseTimestamp invalid / out of range', () => {
  const cfg = { minValidDate: '2026-01-01', maxFutureDays: 1 };
  const now = Date.parse('2026-12-03T04:00:00Z');
  eq(normaliseTimestamp([{ field: 'a', value: 'zzz' }], cfg, now).reason, 'TIME_INVALID');
  eq(normaliseTimestamp([{ field: 'a', value: '2025-05-01T00:00:00Z' }], cfg, now).reason, 'TIME_OUT_OF_RANGE');
  eq(normaliseTimestamp([{ field: 'a', value: '2027-05-01T00:00:00Z' }], cfg, now).reason, 'TIME_OUT_OF_RANGE');
});

test('toNum empty is null, never 0', () => { eq(toNum(''), null); eq(toNum(null), null); eq(toNum(' 3.5 '), 3.5); eq(toNum('abc'), null); eq(toNum('0'), 0); });
test('toBool strings', () => { eq(toBool('TRUE'), true); eq(toBool('false'), false); eq(toBool(''), null); eq(toBool(true), true); });
