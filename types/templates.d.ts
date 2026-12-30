export type TemplateFilter = (value: unknown, arg?: string) => unknown;

export interface TemplateEngine {
  registerFilter(name: string, fn: TemplateFilter): TemplateEngine;
  render(template: string, context?: Record<string, unknown>, options?: { keepUnknown?: boolean }): string;
  extractVariables(template: string): string[];
  validateTemplate(template: string, allowedVariables?: string[] | null): { valid: boolean; variables: string[]; errors: string[] };
}

export function createTemplateEngine(options?: { filters?: Record<string, TemplateFilter> }): TemplateEngine;
export function renderTemplate(template: string, context?: Record<string, unknown>, options?: { keepUnknown?: boolean }): string;
export function extractVariables(template: string): string[];
export function validateTemplate(template: string, allowedVariables?: string[] | null): { valid: boolean; variables: string[]; errors: string[] };
export function buildDiscordPlaceholders(input?: { user?: any; member?: any; guild?: any; channel?: any; extra?: Record<string, unknown> }): Record<string, unknown>;

declare const templates: {
  createTemplateEngine: typeof createTemplateEngine;
  renderTemplate: typeof renderTemplate;
  extractVariables: typeof extractVariables;
  validateTemplate: typeof validateTemplate;
  buildDiscordPlaceholders: typeof buildDiscordPlaceholders;
};
export default templates;
