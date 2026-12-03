import { createGvizSource } from './gvizSource.js';
import { createAppsScriptSource } from './appsScriptSource.js';
import { createCsvUploadSource } from './csvUploadSource.js';
import { createRdsApiSource } from './rdsApiSource.js';

/**
 * Create the data source for a mode.
 * @param {'gviz'|'appsScript'|'csvUpload'|'rdsApi'} mode
 * @param {object} appCfg @param {object} sources @param {File[]} [files]
 * @returns {{mode:string, fetchAll:Function}}
 */
export function createSource(mode, appCfg, sources, files = []) {
  switch (mode) {
    case 'appsScript': return createAppsScriptSource(appCfg);
    case 'csvUpload': return createCsvUploadSource(sources, files);
    case 'rdsApi': return createRdsApiSource(appCfg);
    default: return createGvizSource(appCfg, sources);
  }
}
