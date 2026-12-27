export type AnsiStyler = (text: string, forceColor?: boolean) => string;

export interface AnsiApi {
  codes: Record<string, string>;
  supportsColor(stream?: NodeJS.WriteStream): boolean;
  strip(input: string): string;
  stripAnsi(input: string): string;
  visibleLength(input: string): number;
  bold: AnsiStyler;
  dim: AnsiStyler;
  italic: AnsiStyler;
  underline: AnsiStyler;
  inverse: AnsiStyler;
  strikethrough: AnsiStyler;
  black: AnsiStyler;
  red: AnsiStyler;
  green: AnsiStyler;
  yellow: AnsiStyler;
  blue: AnsiStyler;
  magenta: AnsiStyler;
  cyan: AnsiStyler;
  white: AnsiStyler;
  gray: AnsiStyler;
  brightRed: AnsiStyler;
  brightGreen: AnsiStyler;
  brightYellow: AnsiStyler;
  brightBlue: AnsiStyler;
  brightMagenta: AnsiStyler;
  brightCyan: AnsiStyler;
  brightWhite: AnsiStyler;
  rgb(r: number, g: number, b: number, text: string, forceColor?: boolean): string;
  hex(hexColor: string, text: string, forceColor?: boolean): string;
}

export const ansi: AnsiApi;
export function stripAnsi(input: string): string;
export function visibleLength(input: string): number;
export function tokenizeCommand(line: string): string[];
export function parseArgv(argv?: string[], spec?: { aliases?: Record<string, string>; booleans?: string[]; defaults?: Record<string, unknown> }): { positionals: string[]; flags: Record<string, unknown>; rest: string[] };
export function formatTable(rows: Array<Record<string, unknown> | unknown[]>, options?: { columns?: Array<string | { key: string | number; header?: string; align?: 'left' | 'right' | 'center'; maxWidth?: number }>; color?: boolean; ascii?: boolean; emptyMessage?: string }): string;
export function formatBox(content: string | string[], options?: { title?: string; style?: 'rounded' | 'single' | 'double' | 'heavy' | 'ascii'; paddingX?: number; minWidth?: number; align?: 'left' | 'right' | 'center'; borderColor?: string; color?: boolean }): string;
export function formatTree(data: Record<string, unknown> | unknown[], options?: { root?: string }): string;
export function formatKeyValue(entries: Record<string, unknown> | Array<[string, unknown]>, options?: { color?: boolean; separator?: string }): string;

declare const cli: {
  ansi: typeof ansi;
  stripAnsi: typeof stripAnsi;
  visibleLength: typeof visibleLength;
  tokenizeCommand: typeof tokenizeCommand;
  parseArgv: typeof parseArgv;
  formatTable: typeof formatTable;
  formatBox: typeof formatBox;
  formatTree: typeof formatTree;
  formatKeyValue: typeof formatKeyValue;
};
export default cli;
