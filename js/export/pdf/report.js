/** PDF report orchestrator (spec 9). Client-side jsPDF + autotable; yields between sections so the UI stays responsive. */
import { PdfDoc } from './doc.js';
import { fontsReady } from './fonts.js';
import { titleBlock, identification, summary } from './sections/front.js';
import { faSection } from './sections/fa.js';
import { spSection } from './sections/sp.js';
import { plrSection } from './sections/plr.js';
import { pdSection } from './sections/pd.js';
import { integrated, provenance, limitations, references, signOff } from './sections/back.js';
import { formatDateTime, ddmmyyyy } from '../../util/time.js';
import { hash6 } from '../../util/hash.js';
import { fileSafe } from '../../util/format.js';

const tick = () => new Promise(r => setTimeout(r, 0));

/**
 * Deterministic report ID: SMILE-{matchKey}-{YYYYMMDD}-{hash6}.
 * @param {object} cs
 * @returns {string}
 */
export function reportId(cs) {
  const sig = cs.combinedId + '|' + ['FA', 'SP', 'PLR', 'PD'].map(t => cs.selected[t].tsISO).join('|');
  return `SMILE-${cs.matchKey}-${cs.testDay.replace(/-/g, '')}-${hash6(sig)}`;
}

/**
 * PDF filename per spec R5.2.
 * @param {object} cs
 * @returns {string}
 */
export function reportFilename(cs) { return `SMILE_Report_${fileSafe(cs.displayName)}_${ddmmyyyy(cs.testDay)}.pdf`; }

/**
 * Build the report document (does not save).
 * @param {object} cs CombinedCase @param {object} ds dataset @param {object} C bundle @param {(p:number)=>void} [onProgress]
 * @returns {Promise<{doc:any, pages:number, figures:number, tables:number}>}
 */
export async function buildReport(cs, ds, C, onProgress = () => {}, opts = {}) {
  const J = globalThis.jspdf && globalThis.jspdf.jsPDF;
  if (!J || !J.API.autoTable) throw new Error('jsPDF or autotable not loaded');
  await fontsReady();
  const generated = formatDateTime(Date.now(), true);
  const doc = new PdfDoc(J, { headerRight: cs.combinedId, footerLeft: C.app.footerDisclaimer, footerEmergency: C.app.emergencyText, generated, bodyPt: C.app.pdf.bodyPt, margin: C.app.pdf.marginMm, compress: opts.compress });
  const ctx = { cs, ds, C, reportId: reportId(cs), generated };
  const steps = [titleBlock, identification, summary, faSection, spSection, plrSection, pdSection, integrated, provenance, limitations, references, signOff];
  for (let i = 0; i < steps.length; i++) {
    await steps[i](doc, ctx);
    onProgress((i + 1) / (steps.length + 1));
    await tick();
  }
  doc.finish();
  doc.d.setProperties({ title: `SMILE Combined Report ${cs.combinedId}`, subject: 'Screening indicators - research prototype, not diagnostic', author: 'SMILE Combined Report', creator: `SMILE Combined Report v${C.app.appVersion}` });
  onProgress(1);
  return { doc: doc.d, pages: doc.d.getNumberOfPages(), figures: doc.fig, tables: doc.tbl };
}

/**
 * Generate and download the PDF.
 * @param {object} cs @param {object} ds @param {object} C @param {(p:number)=>void} [onProgress]
 * @returns {Promise<{pages:number, ms:number}>}
 */
export async function generateReport(cs, ds, C, onProgress) {
  const t0 = performance.now();
  const r = await buildReport(cs, ds, C, onProgress);
  r.doc.save(reportFilename(cs));
  return { pages: r.pages, ms: Math.round(performance.now() - t0) };
}
