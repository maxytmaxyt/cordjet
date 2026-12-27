import mod from '../src/env.js';

export const EnvValidationError = mod.EnvValidationError;
export const parseEnv = mod.parseEnv;
export const loadEnvFile = mod.loadEnvFile;
export const validateEnv = mod.validateEnv;
export const generateEnvExample = mod.generateEnvExample;
export const string = mod.string;
export const number = mod.number;
export const int = mod.int;
export const port = mod.port;
export const bool = mod.bool;
export const url = mod.url;
export const json = mod.json;
const _export_enum = mod["enum"];
export const list = mod.list;
export const snowflake = mod.snowflake;
export const discordToken = mod.discordToken;
export { _export_enum as enum };

export default mod;
