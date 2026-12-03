import { suite, test, eq, ok, near } from './harness.js';
import { loadJSON } from './helpers.js';
import { computeStatus } from '../js/interpret/status.js';
import { gaussPdf, likelihoodRatio, badgeFor, evaluateSlur, slurSummary } from '../js/interpret/slur.js';
import { wordMatch, wordTokens } from '../js/interpret/wordMatch.js';
import { synthesise, armSide } from '../js/interpret/synthesis.js';
import { talkingPoints } from '../js/interpret/talkingPoints.js';

async function ref() {
  return {
    rules: await loadJSON('config/status-rules.json'), tp: await loadJSON('config/talking-points.json'),
    faRef: await loadJSON('config/reference/fa-metrics.json'), spRef: await loadJSON('config/reference/sp-reference.json'),
    slur: await loadJSON('config/reference/sp-slur.json'), plrCtx: await loadJSON('config/reference/plr-context.json'),
    pdNorms: await loadJSON('config/reference/pd-norms.json'), app: await loadJSON('config/app.config.json')
  };
}
const fa = (indicator, q17 = 90) => ({ test: 'FA', data: { q17, composites: { indicator } } });
const sp = (di, paramsMissing = false) => ({ test: 'SP', data: { deviationIndex: di, paramsMissing } });
const plr = (o) => ({ test: 'PLR', data: { indicator: 'symmetric', unreliable: false, stimulusDelivered: true, anisocoriaMm: 0.2, ...o } });
const pd = (classification, quality = 'good', anyOutside = false) => ({ test: 'PD', data: { classification, quality, norms: { anyOutside } } });

suite('status (every row of spec 8.1)');
test('FA', async () => {
  const R = (await ref()).rules;
  eq(computeStatus(fa('unable'), R).status, 'unable');
  eq(computeStatus(fa('green', 50), R).status, 'unable');
  eq(computeStatus(fa('red'), R).status, 'flagged');
  eq(computeStatus(fa('amber'), R).status, 'borderline');
  eq(computeStatus(fa('green'), R).status, 'within');
});
test('SP', async () => {
  const R = (await ref()).rules;
  eq(computeStatus(sp(null), R).status, 'unable');
  eq(computeStatus(sp(10, true), R).status, 'unable');
  eq(computeStatus(sp(50), R).status, 'flagged');
  eq(computeStatus(sp(25), R).status, 'borderline');
  eq(computeStatus(sp(49), R).status, 'borderline');
  eq(computeStatus(sp(24.9), R).status, 'within');
});
test('PLR incl. dashboard anisocoria rule', async () => {
  const R = (await ref()).rules;
  eq(computeStatus(plr({ unreliable: true }), R).status, 'unable');
  eq(computeStatus(plr({ indicator: 'insufficient' }), R).status, 'unable');
  eq(computeStatus(plr({ stimulusDelivered: false }), R).status, 'unable');
  eq(computeStatus(plr({ indicator: 'asymmetric' }), R).status, 'flagged');
  const b = computeStatus(plr({ anisocoriaMm: 1.2 }), R);
  eq(b.status, 'borderline'); ok(b.dashboardRule && /dashboard rule/.test(b.reason));
  eq(computeStatus(plr({ anisocoriaMm: 1.0 }), R).status, 'within');
});
test('PD', async () => {
  const R = (await ref()).rules;
  eq(computeStatus(pd('unable_to_assess'), R).status, 'unable');
  eq(computeStatus(pd('no_significant_drift', 'low'), R).status, 'unable');
  for (const c of ['possible_left_pronator_drift', 'possible_right_pronator_drift', 'possible_bilateral_drift']) eq(computeStatus(pd(c), R).status, 'flagged', c);
  eq(computeStatus(pd('drift_without_clear_pronation'), R).status, 'borderline');
  eq(computeStatus(pd('possible_pronation_without_drift'), R).status, 'borderline');
  eq(computeStatus(pd('no_significant_drift', 'good', true), R).status, 'borderline');
  eq(computeStatus(pd('no_significant_drift'), R).status, 'within');
});

suite('slur (Gaussian LR)');
test('pdf matches hand value', () => near(gaussPdf(0, 0, 1), 0.3989422804, 1e-9));
test('LR for wpm 107 (impaired mean) hand-computed', async () => {
  const mk = (await ref()).slur.markers[0];
  // pdf_dys(107)=1/(34*sqrt(2pi)); pdf_ctrl(107)=exp(-0.5*(63/20)^2)/(20*sqrt(2pi))
  const expected = (1 / 34) / (Math.exp(-0.5 * Math.pow(63 / 20, 2)) / 20);
  near(likelihoodRatio(107, mk), expected, 1e-6);
  eq(badgeFor(likelihoodRatio(107, mk), (await ref()).slur.badges), 'impaired');
  eq(badgeFor(likelihoodRatio(170, mk), (await ref()).slur.badges), 'control');
});
test('gating: non-English greys rate markers, CPPS needs calibration, wpm not captured', async () => {
  const S = (await ref()).slur;
  const rows = evaluateSlur({ language: 'zh', wpm: null, cppsOffset: null, params: [{ parameter: 'fcr', task: 'read', value: 1.2 }, { parameter: 'cpps', task: 'read', value: 9 }, { parameter: 'articulationRate', task: 'read', value: 3 }] }, S);
  const g = Object.fromEntries(rows.map(r => [r.id, r.gated]));
  eq(g.wpm, 'English norms only'); eq(g.artrate, 'English norms only'); eq(g.cpps, 'needs Praat calibration'); eq(g.fcr, null);
  eq(g.pause, 'not measured');
  const s = slurSummary(rows); eq(s.m, 1); eq(s.n, 1);
  const en = evaluateSlur({ language: 'en', wpm: null, cppsOffset: 1.5, params: [{ parameter: 'cpps', task: 'read', value: 9 }] }, S);
  eq(en.find(r => r.id === 'wpm').gated, 'not captured');
  eq(en.find(r => r.id === 'cpps').value, 10.5);
});

suite('word match');
test('identical text is 100%', async () => eq(wordMatch('The park is far.', 'the park is far', 'en', (await ref()).app.wordMatch).pct, 100));
test('one omission of 8 words is 88%', async () => {
  const r = wordMatch('The park is far from the blue school', 'The park is far from blue school', 'en', (await ref()).app.wordMatch);
  eq(r.pct, 88); eq(r.ops.filter(o => o.op === 'omit').map(o => o.ref), ['the']);
});
test('substitution is marked', async () => {
  const r = wordMatch('see his mother', 'sea his mother', 'en', (await ref()).app.wordMatch);
  eq(r.ops[0].op, 'sub'); eq(r.pct, 67);
});
test('digits normalised (three vs 3, 3:00)', () => { eq(wordTokens('at 3'), ['at', 'three']); eq(wordTokens('at 3:00.'), ['at', 'three']); });
test('Chinese uses character level', async () => {
  const r = wordMatch('妈妈今天去书店', '妈妈今天去书店买书', 'zh', (await ref()).app.wordMatch);
  eq(r.level, 'char'); eq(r.pct, 71);
});

suite('synthesis + talking points');
function caseOf(o) {
  const base = {
    FA: { test: 'FA', status: 'within', data: { composites: { pattern: 'none', affectedSide: 'none' } } },
    SP: { test: 'SP', status: 'within', data: {} },
    PLR: { test: 'PLR', status: 'within', data: { anisocoriaMm: 0.1, eyes: { left: { baselineMm: 5 }, right: { baselineMm: 5.1 } } } },
    PD: { test: 'PD', status: 'within', data: { classification: 'no_significant_drift', assessedArm: 'both', arms: { left: {}, right: {} } } }
  };
  return { selected: { ...base, ...o } };
}
test('concordant RIGHT face and arm', async () => {
  const R = await ref();
  const s = synthesise(caseOf({
    FA: { test: 'FA', status: 'flagged', data: { composites: { pattern: 'central', affectedSide: 'R' } } },
    PD: { test: 'PD', status: 'flagged', data: { classification: 'possible_right_pronator_drift', arms: { left: {}, right: {} } } }
  }), R);
  eq(s.flagged, 2); eq(s.concordance, 'concordant');
  ok(/concordant on the patient's RIGHT side/.test(s.sentence), s.sentence);
  ok(!/abnormal|probab|score/i.test(s.sentence + s.suffix));
});
test('discordant sides', async () => {
  const s = synthesise(caseOf({
    FA: { test: 'FA', status: 'flagged', data: { composites: { pattern: 'peripheral', affectedSide: 'L' } } },
    PD: { test: 'PD', status: 'flagged', data: { classification: 'possible_right_pronator_drift', arms: { left: {}, right: {} } } }
  }), await ref());
  eq(s.concordance, 'discordant');
});
test('none flagged', async () => ok(/No test was flagged/.test(synthesise(caseOf({}), await ref()).sentence)));
test('arm side from sustained drift without pronation', async () => {
  const R = await ref();
  eq(armSide({ data: { classification: 'drift_without_clear_pronation', assessedArm: 'left', arms: { left: { sustained: true }, right: { sustained: false } } } }, R.pdNorms), 'L');
});
test('FA smile talking point uses app flag and % of stronger side', async () => {
  const R = await ref();
  const rec = { test: 'FA', data: { q17: 90, composites: { FAI: 62, pattern: 'central' }, metrics: { S01: { L: 9, R: 4.5 }, S02: { value: 0.5, flag: 'sig' }, B02: { value: 0.97, flag: 'none' } } } };
  const tp = talkingPoints(rec, R);
  eq(tp[0], "Smile: the patient's RIGHT mouth corner moved 50% as much as the LEFT (flagged by the app).");
  ok(tp.some(t => /forehead sparing/.test(t)));
  ok(tp.length <= R.tp.max);
});
