/** Word match % between target script and ASR reading transcript (spec 7.4.3). Dashboard-derived ASR proxy. Pure. */
import { alignTokens } from '../util/lev.js';

const NUM_WORDS = { '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four', '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine', '10': 'ten' };

/**
 * Tokenise for word-level matching: lowercase, strip punctuation, split on whitespace.
 * @param {string} s
 * @returns {string[]}
 */
export function wordTokens(s) {
  return String(s || '').normalize('NFKC').toLowerCase()
    .replace(/\b(\d{1,2}):00\b/g, '$1')
    .replace(/[^\p{L}\p{N}\p{M}\s']/gu, ' ').replace(/'/g, '')
    .split(/\s+/).filter(Boolean).map(w => NUM_WORDS[w] || w);
}

/**
 * Tokenise for character-level matching (CJK, Thai, etc.): every letter/digit/mark is a token.
 * @param {string} s
 * @returns {string[]}
 */
export function charTokens(s) {
  return Array.from(String(s || '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]/gu, ''));
}

/**
 * Compute the word-match percentage and alignment.
 * @param {string} script target text @param {string} transcript ASR text @param {string} language
 * @param {{charLevelLanguages:string[]}} cfg
 * @returns {{pct:number|null, level:'word'|'char', ops:object[], errors:number, refLen:number}}
 */
export function wordMatch(script, transcript, language, cfg) {
  const lang = String(language || '').toLowerCase().split('-')[0];
  const level = cfg.charLevelLanguages.includes(lang) ? 'char' : 'word';
  const tok = level === 'char' ? charTokens : wordTokens;
  const ref = tok(script), hyp = tok(transcript);
  if (!ref.length) return { pct: null, level, ops: [], errors: 0, refLen: 0 };
  const ops = alignTokens(ref, hyp);
  const errors = ops.filter(o => o.op !== 'ok').length;
  const pct = Math.max(0, Math.round((1 - errors / ref.length) * 100));
  return { pct, level, ops, errors, refLen: ref.length };
}
