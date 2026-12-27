import mod from '../src/cooldown.js';

export const CooldownManager = mod.CooldownManager;
export const RateLimiter = mod.RateLimiter;
export const ConcurrencyLimiter = mod.ConcurrencyLimiter;
export const createCooldownManager = mod.createCooldownManager;
export const createRateLimiter = mod.createRateLimiter;
export const createSemaphore = mod.createSemaphore;

export default mod;
