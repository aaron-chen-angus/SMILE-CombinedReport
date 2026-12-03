/**
 * AWS RDS API data source - STUB (spec 12.1 mode 4, section 13).
 *
 * Interface contract (same as every source): fetchAll(onProgress) resolves to
 *   { tables: {FA, SPS, SPP, PLR, PD}, status: {KEY: {ok, rows, error?}}, fetchedAt }
 * where each table is { header: string[], rows: Record<string,string>[] } exactly like the CSV sources,
 * so adapters and matching are unchanged. Planned endpoint: GET {rdsApiBase}/v1/screening/{test}
 * with a Cognito JWT in the Authorization header. When visit_id is present, set groupBy:"visit" in app.config.json.
 */

/**
 * @param {object} appCfg app.config.json
 * @returns {{mode:string, fetchAll:(onProgress?:Function)=>Promise<object>}}
 */
export function createRdsApiSource(appCfg) {
  return {
    mode: 'rdsApi',
    async fetchAll(onProgress = () => {}) {
      const msg = 'rdsApi mode is a stub. Implement js/data/sources/rdsApiSource.js (see TECHNICAL_MANUAL section 15).';
      const tables = {}, status = {};
      for (const key of ['FA', 'SPS', 'SPP', 'PLR', 'PD']) {
        tables[key] = { header: [], rows: [] }; status[key] = { ok: false, rows: 0, error: msg };
        // Detail tables (FAE, PLRT, PDT) are optional; in RDS they would come from screening_session.series.
        onProgress(key, { status: 'error', error: msg });
      }
      return { tables, status, fetchedAt: new Date().toISOString() };
    }
  };
}
