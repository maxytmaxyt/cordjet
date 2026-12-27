import mod from '../src/crypto-utils.js';

export const DEFAULT_SECRET_PATTERNS = mod.DEFAULT_SECRET_PATTERNS;
export const encrypt = mod.encrypt;
export const decrypt = mod.decrypt;
export const hashPassword = mod.hashPassword;
export const verifyPassword = mod.verifyPassword;
export const hash = mod.hash;
export const hmac = mod.hmac;
export const verifyHmac = mod.verifyHmac;
export const randomToken = mod.randomToken;
export const randomId = mod.randomId;
export const uuid = mod.uuid;
export const maskSecret = mod.maskSecret;
export const redactSecrets = mod.redactSecrets;
export const signToken = mod.signToken;
export const verifyToken = mod.verifyToken;

export default mod;
