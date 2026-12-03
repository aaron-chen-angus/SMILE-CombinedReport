/** Per-test status on the 4-level scale (spec 8.1). Uses each source app's OWN flags; only the PLR anisocoria rule is new. Pure. */

/**
 * Compute status for one canonical record.
 * @param {{test:string, data:object}} rec
 * @param {object} rules config/status-rules.json
 * @returns {{status:'within'|'borderline'|'flagged'|'unable', reason:string, dashboardRule?:boolean}}
 */
export function computeStatus(rec, rules) {
  const d = rec.data;
  switch (rec.test) {
    case 'FA': {
      const r = rules.FA, c = d.composites;
      if (c.indicator === 'unable') return { status: 'unable', reason: 'Source app: unable to assess' };
      if (d.q17 !== null && d.q17 < r.unableQualityBelow) return { status: 'unable', reason: `Quality ${d.q17} is below ${r.unableQualityBelow}` };
      const s = r.indicatorMap[c.indicator];
      return s ? { status: s, reason: `Source app indicator: ${c.indicator}` } : { status: 'unable', reason: 'No indicator recorded' };
    }
    case 'SP': {
      const r = rules.SP;
      if (d.deviationIndex === null) return { status: 'unable', reason: 'No deviation index' };
      if (d.paramsMissing) return { status: 'unable', reason: 'Parameters tab rows missing' };
      if (d.deviationIndex >= r.flaggedAtOrAbove) return { status: 'flagged', reason: `Deviation index ${d.deviationIndex} (multiple outside)` };
      if (d.deviationIndex >= r.borderlineAtOrAbove) return { status: 'borderline', reason: `Deviation index ${d.deviationIndex} (borderline)` };
      return { status: 'within', reason: `Deviation index ${d.deviationIndex} (within)` };
    }
    case 'PLR': {
      const r = rules.PLR;
      if (d.unreliable === true || r.unableIndicators.includes(d.indicator) || d.stimulusDelivered === false) {
        return { status: 'unable', reason: d.unreliable ? 'Session unreliable' : d.stimulusDelivered === false ? 'Stimulus not delivered' : 'Insufficient data' };
      }
      if (r.flaggedIndicators.includes(d.indicator)) return { status: 'flagged', reason: 'Source app indicator: asymmetric' };
      if (d.indicator === 'symmetric') {
        if (d.anisocoriaMm !== null && d.anisocoriaMm > r.anisocoriaBorderlineAboveMm) {
          return { status: 'borderline', reason: `Symmetric, but resting pupils differ by ${d.anisocoriaMm.toFixed(1)} mm (${r.anisocoriaRuleLabel})`, dashboardRule: true };
        }
        return { status: 'within', reason: 'Source app indicator: symmetric' };
      }
      return { status: 'unable', reason: 'No indicator recorded' };
    }
    case 'PD': {
      const r = rules.PD;
      if (r.unableClassifications.includes(d.classification) || r.unableQualities.includes(d.quality)) return { status: 'unable', reason: 'Quality or classification: unable to assess' };
      if (r.flaggedClassifications.includes(d.classification)) return { status: 'flagged', reason: `Source app classification: ${d.classification}` };
      if (r.borderlineClassifications.includes(d.classification) || d.norms.anyOutside === true) return { status: 'borderline', reason: d.norms.anyOutside === true && !r.borderlineClassifications.includes(d.classification) ? 'An indicator is outside its reference range' : `Source app classification: ${d.classification}` };
      if (r.withinClassifications.includes(d.classification)) return { status: 'within', reason: 'No significant drift' };
      return { status: 'unable', reason: 'No classification recorded' };
    }
    default: return { status: 'unable', reason: 'Unknown test' };
  }
}

/**
 * One-line headline result for status chips and the PDF summary table.
 * @param {{test:string,data:object}} rec @param {{pdNorms:object}} ref
 * @returns {string}
 */
export function headline(rec, ref) {
  const d = rec.data;
  switch (rec.test) {
    case 'FA': {
      const f = d.composites;
      return `SMILE-FAI ${f.FAI === null ? '\u2014' : Math.round(f.FAI)}/100 \u00b7 pattern ${f.pattern || '\u2014'}`;
    }
    case 'SP': return `Deviation index ${d.deviationIndex === null ? '\u2014' : Math.round(d.deviationIndex)}/100`;
    case 'PLR': return `${d.indicator || '\u2014'} \u00b7 score ${d.asymmetryScore === null ? '\u2014' : d.asymmetryScore.toFixed(1)} / ${d.asymmetryThreshold ?? '\u2014'}`;
    case 'PD': return (ref.pdNorms.classificationLabels[d.classification]) || d.classification || '\u2014';
    default: return '';
  }
}
