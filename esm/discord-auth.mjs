import mod from '../src/discord-auth.js';

export const parseCookies = mod.parseCookies;
export const serializeCookie = mod.serializeCookie;
export const generatePkcePair = mod.generatePkcePair;
export const sanitizeReturnPath = mod.sanitizeReturnPath;
export const createDiscordAuth = mod.createDiscordAuth;

export default mod;
