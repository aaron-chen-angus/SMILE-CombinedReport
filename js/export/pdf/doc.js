/** Page-layout helper around jsPDF + autotable: cursor, keep-with-next headings, numbered figures/tables, running header/footer. */
import { pdfSafe, needsImage, textImage } from './fonts.js';

export const P = { navy: [11, 37, 69], cyan: [0, 150, 180], orange: [224, 94, 0], green: [27, 135, 63], amber: [183, 121, 31], red: [192, 57, 43], grey: [107, 114, 128], text: [31, 41, 55], light: [238, 242, 247] };
export const STATUS_RGB = { within: P.green, borderline: P.amber, flagged: P.red, unable: P.grey };
const hex = a => '#' + a.map(v => v.toString(16).padStart(2, '0')).join('');

export class PdfDoc {
  /**
   * @param {any} jsPDF constructor @param {{headerRight:string, footerLeft:string, generated:string, bodyPt:number, margin:number}} o
   */
  constructor(jsPDF, o) {
    this.d = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: o.compress !== false });
    this.o = o; this.M = o.margin; this.W = 210; this.H = 297; this.CW = this.W - 2 * this.M;
    this.top = this.M + 4; this.bottom = this.H - this.M + 2; this.y = this.top; this.fig = 0; this.tbl = 0;
    this.d.setFont('helvetica', 'normal'); this.d.setFontSize(o.bodyPt); this.d.setTextColor(...P.text);
  }
  /** Start a new page. */
  page() { this.d.addPage(); this.y = this.top; }
  /** Ensure h mm of space, else new page. @param {number} h */
  ensure(h) { if (this.y + h > this.bottom) this.page(); }
  /** Vertical gap. @param {number} mm */
  gap(mm) { this.y += mm; }

  /** Draw a single line of text, using an image for non-WinAnsi text. Returns width in mm. */
  textAt(text, x, y, { pt = this.o.bodyPt, bold = false, color = P.text, align = 'left' } = {}) {
    const s = pdfSafe(text);
    if (needsImage(s)) {
      const im = textImage(s, pt, hex(color), bold);
      const xx = align === 'right' ? x - im.wMm : align === 'center' ? x - im.wMm / 2 : x;
      this.d.addImage(im.dataUrl, 'PNG', xx, y - im.hMm * 0.68, im.wMm, im.hMm);
      return im.wMm;
    }
    this.d.setFont('helvetica', bold ? 'bold' : 'normal'); this.d.setFontSize(pt); this.d.setTextColor(...color);
    this.d.text(s, x, y, { align });
    return this.d.getTextWidth(s);
  }

  /** Section heading (keeps with the next ~keep mm). */
  h1(text, keep = 40) {
    this.ensure(keep + 12);
    this.gap(2);
    this.textAt(text, this.M, this.y + 5, { pt: 14, bold: true, color: P.navy });
    this.d.setDrawColor(...P.navy); this.d.setLineWidth(0.5); this.d.line(this.M, this.y + 7.5, this.W - this.M, this.y + 7.5);
    this.y += 12;
  }
  /** Sub heading. */
  h2(text, keep = 30) {
    this.ensure(keep + 8);
    this.textAt(text, this.M, this.y + 4, { pt: 11, bold: true, color: P.navy });
    this.y += 7;
  }
  /** Wrapped paragraph. Non-WinAnsi paragraphs are drawn line by line as images. */
  para(text, { pt = this.o.bodyPt, color = P.text, bold = false, indent = 0, italic = false } = {}) {
    const s = pdfSafe(text);
    const lh = pt * 0.42;
    if (needsImage(s)) {
      const chunks = []; let cur = '';
      for (const ch of s) { cur += ch; if (cur.length >= 46 && /[\s\u3002\uFF0C,.]/.test(ch)) { chunks.push(cur); cur = ''; } }
      if (cur) chunks.push(cur);
      for (const c of chunks) { this.ensure(lh + 1.5); this.textAt(c.trim(), this.M + indent, this.y + lh, { pt, color, bold }); this.y += lh + 1.2; }
      this.y += 1.5; return;
    }
    this.d.setFont('helvetica', bold ? 'bold' : italic ? 'italic' : 'normal'); this.d.setFontSize(pt); this.d.setTextColor(...color);
    const lines = this.d.splitTextToSize(s, this.CW - indent);
    for (const ln of lines) { this.ensure(lh + 1); this.d.text(ln, this.M + indent, this.y + lh); this.y += lh + 0.6; }
    this.y += 1.6;
  }
  /** Bullet list. */
  bullets(items, o = {}) { for (const it of items) { this.ensure(6); this.textAt('\u2022', this.M + 1, this.y + 4, o); const y0 = this.y; this.para(it, { ...o, indent: 5 }); if (this.y === y0) this.y += 5; this.y -= 1; } this.y += 1.5; }

  /**
   * Numbered table (rows never split across pages).
   * @param {string} caption @param {any[]} head @param {any[][]} body @param {object} [opts] autotable overrides
   */
  table(caption, head, body, opts = {}) {
    this.tbl++;
    this.ensure(18);
    if (caption) { this.textAt(`Table ${this.tbl}. ${caption}`, this.M, this.y + 3.5, { pt: 8.5, bold: true, color: P.navy }); this.y += 5.5; }
    const imgCells = new Map();
    const self = this;
    this.d.autoTable({
      startY: this.y, head: [head.map(pdfSafe)], body: body.map(r => r.map(c => (c && typeof c === 'object' && 'content' in c ? { ...c, content: pdfSafe(c.content) } : pdfSafe(c)))),
      margin: { left: this.M, right: this.M, top: this.top + 2, bottom: this.H - this.bottom + 2 },
      theme: 'grid', rowPageBreak: 'avoid', showHead: 'everyPage',
      styles: { font: 'helvetica', fontSize: opts.fontSize || 8.2, cellPadding: 1.4, textColor: P.text, lineColor: [205, 212, 222], lineWidth: 0.15, overflow: 'linebreak', valign: 'middle' },
      headStyles: { fillColor: P.navy, textColor: 255, fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      didParseCell(data) {
        const t = (data.cell.text || []).join(' ');
        if (needsImage(t)) {
          const im = textImage(t, (opts.fontSize || 8.2), '#1f2937');
          imgCells.set(data.cell, im);
          data.cell.text = [''];
          data.cell.styles.minCellHeight = Math.max(data.cell.styles.minCellHeight || 0, im.hMm + 1.5);
        }
        if (opts.didParseCell) opts.didParseCell(data);
      },
      didDrawCell(data) {
        const im = imgCells.get(data.cell);
        if (im) {
          const w = Math.min(im.wMm, data.cell.width - 2), hh = im.hMm * (w / im.wMm);
          self.d.addImage(im.dataUrl, 'PNG', data.cell.x + 1.2, data.cell.y + (data.cell.height - hh) / 2, w, hh);
        }
      },
      ...Object.fromEntries(Object.entries(opts).filter(([k]) => !['didParseCell', 'fontSize'].includes(k)))
    });
    this.y = this.d.lastAutoTable.finalY + 4;
  }

  /** Numbered figure with caption, kept on one page. */
  figure(dataUrl, wMm, hMm, caption) {
    this.fig++;
    const capLines = this.d.splitTextToSize(pdfSafe(`Figure ${this.fig}. ${caption}`), this.CW);
    this.ensure(hMm + capLines.length * 3.6 + 6);
    this.d.addImage(dataUrl, 'PNG', this.M + (this.CW - wMm) / 2, this.y, wMm, hMm);
    this.y += hMm + 2.5;
    this.d.setFont('helvetica', 'italic'); this.d.setFontSize(8); this.d.setTextColor(...P.grey);
    for (const l of capLines) { this.d.text(l, this.M, this.y + 2.6); this.y += 3.6; }
    this.y += 3;
    return this.fig;
  }

  /** Boxed note (e.g. disclaimer). */
  box(text, color = P.red) {
    this.d.setFont('helvetica', 'bold'); this.d.setFontSize(9);
    const lines = this.d.splitTextToSize(pdfSafe(text), this.CW - 6);
    const hh = lines.length * 4 + 4;
    this.ensure(hh + 2);
    this.d.setDrawColor(...color); this.d.setLineWidth(0.4); this.d.rect(this.M, this.y, this.CW, hh);
    this.d.setTextColor(...color);
    lines.forEach((l, i) => this.d.text(l, this.M + 3, this.y + 5 + i * 4));
    this.y += hh + 3;
  }

  /** Running header and footer on every page (call last). */
  finish() {
    const n = this.d.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      this.d.setPage(i);
      this.d.setDrawColor(...P.navy); this.d.setLineWidth(0.3);
      this.textAt('SMILE \u2014 Combined Neurological Screening Report', this.M, 10, { pt: 8, bold: true, color: P.navy });
      this.textAt(this.o.headerRight, this.W - this.M, 10, { pt: 8, color: P.navy, align: 'right' });
      this.d.line(this.M, 12, this.W - this.M, 12);
      this.d.line(this.M, this.H - 12, this.W - this.M, this.H - 12);
      this.textAt(this.o.footerLeft, this.M, this.H - 8, { pt: 7.5, bold: true, color: P.red });
      this.textAt(`Page ${i} of ${n}`, this.W / 2 + 18, this.H - 8, { pt: 7.5, color: P.grey, align: 'center' });
      this.textAt(`Generated ${this.o.generated} SGT`, this.W - this.M, this.H - 8, { pt: 7.5, color: P.grey, align: 'right' });
      this.textAt(this.o.footerEmergency, this.M, this.H - 4.5, { pt: 7, color: P.red });
    }
  }
}

/**
 * Status cell for autotable: label text in the status colour.
 * @param {string} status @param {object} rules
 * @returns {{content:string, styles:object}}
 */
export function statusCell(status, rules) {
  return { content: rules.labels[status] || status, styles: { textColor: STATUS_RGB[status] || P.text, fontStyle: 'bold' } };
}
