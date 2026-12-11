import { settings } from '../settings.svelte';
import { translate, type Key } from './i18n.svelte';

/** Traduction réactive dans la langue courante. */
export function t(key: Key, params?: Record<string, string>): string {
  return translate(settings.locale, key, params);
}

/** Nombre écrit à la façon de la langue courante (« 67,1 » en français, « 67.1 » en anglais). */
export function num(n: number, digits = 0): string {
  return n.toLocaleString(settings.locale, { maximumFractionDigits: digits });
}
