/** PDF sections 8-12: integrated interpretation, provenance, limitations, references, sign-off. */
import { P, statusCell } from '../doc.js';
import { synthesise } from '../../../interpret/synthesis.js';
import { formatTime } from '../../../util/time.js';

const TESTS = ['FA', 'SP', 'PLR', 'PD'];

/** 8. Integrated interpretation. */
export function integrated(doc, { cs, C }) {
  const s = synthesise(cs, C), T = C.tp.integrated;
  doc.h1('7. Integrated interpretation');
  doc.table('FAST mapping', ['FAST item', 'SMILE test', 'Status'], [
    ['F - Face', C.sources.testLabels.FA, statusCell(cs.selected.FA.status, C.rules)],
    ['A - Arm', C.sources.testLabels.PD, statusCell(cs.selected.PD.status, C.rules)],
    ['S - Speech', C.sources.testLabels.SP, statusCell(cs.selected.SP.status, C.rules)],
    ['Adjunct - Pupils', C.sources.testLabels.PLR, statusCell(cs.selected.PLR.status, C.rules)]]);
  doc.para(T.fastMap);
  doc.h2('Lateralisation');
  const side = v => (v ? `patient's ${v === 'L' ? 'LEFT' : 'RIGHT'}` : 'not lateralised');
  doc.para(`Face: ${side(s.faceSide)}. Arm: ${side(s.armSide)}. ${s.concordance ? `The findings are ${s.concordance}.` : 'Concordance cannot be assessed.'} Speech and pupils are non-lateralising.`);
  doc.para(s.sentence, { bold: true });
  doc.h2('What to check clinically next');
  doc.para(T.nextSteps);
  doc.box(`${s.suffix}`);
}

/** 9. Data quality and provenance. */
export function provenance(doc, { cs, C }) {
  doc.h1('8. Data quality & provenance');
  doc.table('Selected records', ['Test', 'Source sheet', 'Row', 'App version', 'Thresholds', 'Selected time', 'Quality'], TESTS.map(t => {
    const r = cs.selected[t], src = C.sources[t === 'SP' ? 'SPS' : t];
    return [t, `${src.label}${src.tab ? ' / ' + src.tab : ' / first tab'}`, r.sourceRowIndex, r.appVersion || '\u2014', r.thresholdsVersion || '\u2014', `${r.tsSGT} (${r.tsField})`, r.quality.label || '\u2014'];
  }), { fontSize: 7.6 });
  const sup = TESTS.flatMap(t => cs.superseded[t].map(r => [t, formatTime(r.tsMs, true), r.sourceRowIndex, r.rawName, statusCell(r.status, C.rules)]));
  if (sup.length) doc.table('Superseded attempts the same day (not used)', ['Test', 'Time (SGT)', 'Row', 'Raw name', 'Status'], sup);
  else doc.para('No superseded attempts on this day.');
  doc.para(`Raw names as entered: ${TESTS.map(t => `${t} "${cs.selected[t].rawName}"`).join(', ')}.`, { pt: 8.5 });
}

/** 10. Limitations. */
export function limitations(doc) {
  doc.h1('9. Limitations & disclaimers');
  doc.bullets([
    'Research use only. SMILE is a screening aid and research prototype, not a diagnostic device, and does not replace clinical assessment.',
    'All thresholds are provisional engineering starting points pending the SMILE normative study.',
    'Camera and microphone measurements are affected by lighting, head pose, distance, background noise and device hardware.',
    'Automatic speech recognition varies with accent, language and noise; transcripts are not part of the motor-speech score.',
    'Facial expression classifiers do not measure felt emotion and can be biased by facial weakness.',
    'Pupil measurements are sequential per eye; this is not a swinging-flashlight (RAPD) test. Context values are normative data, not thresholds.',
    'Pronator drift reference ranges are prototype seed values pending clinical validation.',
    'People are matched by name and Singapore calendar day; two people with the same name tested on the same day could be merged. Check the identity details above.',
    'If symptoms are sudden, call 995.'
  ]);
}

/** 11. References. */
export function references(doc, { C }) {
  doc.h1('10. References');
  C.refs.references.forEach((r, i) => doc.para(`${i + 1}. ${r}`, { pt: 8.3 }));
}

/** 12. Sign-off. */
export function signOff(doc) {
  doc.h1('11. Sign-off', 60);
  doc.table('', ['Role', 'Name', 'Signature', 'Date'], [['Assessed by', '', '', ''], ['Reviewed by (clinician)', '', '', '']], { bodyStyles: { minCellHeight: 16 }, columnStyles: { 0: { fontStyle: 'bold', cellWidth: 44 } } });
  doc.box('Research prototype \u2014 not a diagnostic device. If symptoms are sudden, call 995.');
}
