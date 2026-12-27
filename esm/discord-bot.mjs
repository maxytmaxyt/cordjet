import mod from '../src/discord-bot.js';

export const OPTION_TYPES = mod.OPTION_TYPES;
export const COMMAND_TYPES = mod.COMMAND_TYPES;
export const defineCommand = mod.defineCommand;
export const defineEvent = mod.defineEvent;
export const extractOptions = mod.extractOptions;
export const deployCommands = mod.deployCommands;
export const loadCommandsFromDir = mod.loadCommandsFromDir;
export const loadEventsFromDir = mod.loadEventsFromDir;
export const createBot = mod.createBot;

export default mod;
