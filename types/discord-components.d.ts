import type { ColorResolvable } from './discord-utils';

export type ButtonStyleName = 'primary' | 'secondary' | 'success' | 'danger' | 'link' | 'premium' | 1 | 2 | 3 | 4 | 5 | 6;

export const COMPONENT_TYPES: Readonly<Record<string, number>>;
export const BUTTON_STYLES: Readonly<Record<string, number>>;
export const TEXT_INPUT_STYLES: Readonly<{ short: 1; paragraph: 2 }>;
export const MESSAGE_FLAGS: Readonly<{
  SUPPRESS_EMBEDS: number;
  EPHEMERAL: number;
  SUPPRESS_NOTIFICATIONS: number;
  IS_VOICE_MESSAGE: number;
  IS_COMPONENTS_V2: number;
}>;
export const CV2_LIMITS: Readonly<{ MAX_COMPONENTS: number; MAX_TEXT_LENGTH: number; MAX_CUSTOM_ID: number }>;

export interface ButtonSpec {
  id?: string;
  custom_id?: string;
  label?: string;
  style?: ButtonStyleName;
  emoji?: string | { id?: string; name?: string; animated?: boolean };
  url?: string;
  skuId?: string;
  disabled?: boolean;
}

export interface SelectOptionSpec {
  label: string;
  value?: string;
  description?: string;
  emoji?: string | { id?: string; name?: string; animated?: boolean };
  default?: boolean;
}

export interface ModalFieldSpec {
  id: string;
  label?: string;
  description?: string;
  style?: 'short' | 'paragraph' | 1 | 2;
  placeholder?: string;
  value?: string;
  minLength?: number;
  maxLength?: number;
  required?: boolean;
  component?: Record<string, unknown>;
}

export function button(spec: ButtonSpec): Record<string, unknown>;
export function row(...components: Array<Record<string, unknown> | Record<string, unknown>[]>): { type: 1; components: Record<string, unknown>[] };
export function stringSelect(spec: { id: string; placeholder?: string; options: Array<string | SelectOptionSpec>; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean }): Record<string, unknown>;
export function userSelect(spec: { id: string; placeholder?: string; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean }): Record<string, unknown>;
export function roleSelect(spec: { id: string; placeholder?: string; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean }): Record<string, unknown>;
export function mentionableSelect(spec: { id: string; placeholder?: string; minValues?: number; maxValues?: number; disabled?: boolean; required?: boolean }): Record<string, unknown>;
export function channelSelect(spec: { id: string; placeholder?: string; minValues?: number; maxValues?: number; channelTypes?: number[]; disabled?: boolean; required?: boolean }): Record<string, unknown>;
export function text(content: string): { type: 10; content: string };
export function thumbnail(url: string, options?: { description?: string; spoiler?: boolean }): Record<string, unknown>;
export function section(texts: string | Record<string, unknown> | Array<string | Record<string, unknown>>, accessory: Record<string, unknown>): Record<string, unknown>;
export function separator(options?: { divider?: boolean; spacing?: 'small' | 'large' | 1 | 2 }): Record<string, unknown>;
export function gallery(items: Array<string | { url: string; description?: string; spoiler?: boolean }>): Record<string, unknown>;
export function file(url: string, options?: { spoiler?: boolean }): Record<string, unknown>;
export function container(components: Array<string | Record<string, unknown>>, options?: { color?: ColorResolvable; spoiler?: boolean }): Record<string, unknown>;
export function label(spec: { label: string; description?: string; component: Record<string, unknown> }): Record<string, unknown>;
export function modal(spec: { id: string; title: string; fields: ModalFieldSpec[]; useLabels?: boolean }): Record<string, unknown>;
export function validateV2Components(components: Record<string, unknown>[]): { valid: boolean; componentCount: number; textChars: number; errors: string[] };
export function v2Message(components: Array<string | Record<string, unknown>>, options?: { ephemeral?: boolean; silent?: boolean; flags?: number; validate?: boolean; allowedMentions?: Record<string, unknown> }): { flags: number; components: Record<string, unknown>[] };
export function encodeCustomId(route: string, params?: Record<string, string | number | boolean>): string;
export function decodeCustomId(customId: string): { route: string; params: Record<string, string> };

export type ComponentRouteHandler = (ctx: { interaction: any; route: string; params: Record<string, string>; customId: string; [key: string]: unknown }) => void | Promise<void>;

export class ComponentRouter {
  on(routeOrPattern: string | RegExp, handler: ComponentRouteHandler, options?: { kind?: 'any' | 'button' | 'select' | 'modal' }): this;
  button(routeOrPattern: string | RegExp, handler: ComponentRouteHandler): this;
  select(routeOrPattern: string | RegExp, handler: ComponentRouteHandler): this;
  modal(routeOrPattern: string | RegExp, handler: ComponentRouteHandler): this;
  dispatch(interaction: any, extraContext?: Record<string, unknown>): Promise<boolean>;
}

export function createComponentRouter(): ComponentRouter;

declare const discordComponents: Record<string, unknown>;
export default discordComponents;
