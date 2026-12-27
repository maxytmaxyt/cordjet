export interface TerminalCommandSpec {
  name: string;
  aliases?: string[];
  description?: string;
  usage?: string;
  handler: (args: string[], ctx: { raw: string; controller: TerminalController }) => void | Promise<void>;
}

export interface TerminalOptions {
  input?: NodeJS.ReadableStream;
  output?: NodeJS.WritableStream;
  prompt?: string;
  allowShell?: boolean;
  allowEval?: boolean;
  shellTimeoutMs?: number;
  forbiddenPatterns?: Array<string | RegExp>;
  shellAllowlist?: string[];
  commands?: TerminalCommandSpec[];
  attachReadline?: boolean;
  requireTTY?: boolean;
  silent?: boolean;
  onExit?: () => void | Promise<void>;
}

export interface TerminalController {
  registerCommand(spec: TerminalCommandSpec): TerminalController;
  unregisterCommand(name: string): boolean;
  execute(line: string): Promise<{ handled: boolean; builtin?: boolean; command?: string; ok?: boolean; code?: number; blocked?: boolean; error?: Error }>;
  getHistory(): string[];
  setPrompt(prompt: string): void;
  stop(): void;
}

export const DEFAULT_FORBIDDEN_PATTERNS: RegExp[];
export function isCommandForbidden(input: string, patterns: Array<string | RegExp>, allowlist?: string[] | null): { blocked: boolean; reason: string | null };
export function initTerminal(options?: TerminalOptions): TerminalController;

declare const terminal: {
  initTerminal: typeof initTerminal;
  isCommandForbidden: typeof isCommandForbidden;
  DEFAULT_FORBIDDEN_PATTERNS: typeof DEFAULT_FORBIDDEN_PATTERNS;
};
export default terminal;
