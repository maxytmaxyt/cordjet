export type TranslationMap = Record<string, unknown>;

export interface I18nOptions {
  defaultLocale?: string;
  fallbackLocale?: string;
  locales?: Record<string, TranslationMap>;
  onMissing?: (key: string, locale: string) => void;
}

export interface BoundTranslator {
  (key: string, vars?: Record<string, unknown>, options?: { count?: number; defaultValue?: string }): string;
  readonly locale: string;
}

export class I18n {
  constructor(options?: I18nOptions);
  addLocale(locale: string, messages: TranslationMap): this;
  loadDirectory(dirPath: string): this;
  getLocales(): string[];
  resolveLocale(requested?: string): string;
  t(key: string, vars?: Record<string, unknown>, options?: { locale?: string; count?: number; defaultValue?: string }): string;
  has(key: string, locale?: string): boolean;
  forLocale(locale: string): BoundTranslator;
  forDiscord(interaction: { locale?: string; guildLocale?: string } | null | undefined): BoundTranslator;
  getCoverageReport(referenceLocale?: string): Record<string, { total: number; translated: number; coveragePercent: number; missing: string[] }>;
}

export function createI18n(options?: I18nOptions): I18n;
export function normalizeLocale(locale?: string): string;

declare const i18n: {
  I18n: typeof I18n;
  createI18n: typeof createI18n;
  normalizeLocale: typeof normalizeLocale;
};
export default i18n;
