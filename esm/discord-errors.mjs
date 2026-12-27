import mod from '../src/discord-errors.js';

export const init = mod.init;
export const dispose = mod.dispose;
export const attachClient = mod.attachClient;
export const errorMap = mod.errorMap;
export const gatewayCloseCodes = mod.gatewayCloseCodes;
export const httpStatusMap = mod.httpStatusMap;
export const logFriendlyError = mod.logFriendlyError;
export const explainError = mod.explainError;
export const explainGatewayClose = mod.explainGatewayClose;
export const parseFormErrors = mod.parseFormErrors;
export const isRetryable = mod.isRetryable;
export const registerError = mod.registerError;
export const searchErrors = mod.searchErrors;
export const getStats = mod.getStats;
export const getRecentErrors = mod.getRecentErrors;
export const resetStats = mod.resetStats;

export default mod;
