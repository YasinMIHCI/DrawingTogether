import { DEFAULT_GESTURES, type GestureAction, type Gestures } from '../engine/gestures';
import { load, save } from './storage';
import { settings } from './settings.svelte';
import { originProfile, type OriginApp } from './origins';
import { t } from './i18n/t.svelte';
import type { Key } from './i18n/i18n.svelte';

/** Habitudes de dessin : appli d'origine, raccourcis personnalisés, gestes tactiles. */
interface DrawPrefs {
  /** Appli d'où l'on vient (null = pas encore répondu ou passé) */
  origin: OriginApp | null;
  /** La question « Tu viens de quelle appli ? » a été posée */
  asked: boolean;
  /** Raccourcis modifiés à la main : id de commande → touches */
  keys: Record<string, string[]>;
  gestures: Gestures;
}

const KEY = 'dt.drawPrefs';
const stored = load<DrawPrefs>(KEY, { origin: null, asked: false, keys: {}, gestures: { ...DEFAULT_GESTURES } });
export const drawPrefs: DrawPrefs = $state({ ...stored, gestures: { ...DEFAULT_GESTURES, ...stored.gestures } });

$effect.root(() => {
  $effect(() => save(KEY, $state.snapshot(drawPrefs)));
});

/**
 * Règle l'atelier comme l'appli choisie : gestes, raccourcis (sauf ceux modifiés à la main)
 * et, sur ordinateur, l'interface. Sur tablette et téléphone, l'interface tactile reste.
 */
export function applyOrigin(id: OriginApp, touchDevice: boolean): void {
  const p = originProfile(id);
  if (!p) return;
  drawPrefs.origin = id;
  drawPrefs.asked = true;
  drawPrefs.gestures = { ...p.gestures };
  settings.ui = touchDevice ? 'auto' : p.desktopUi;
}

export const GESTURE_ACTIONS: GestureAction[] = ['undo', 'redo', 'hideUi', 'none'];

/** Résumé des gestes actuels : « 1 doigt : dessiner · … · tape à 2 doigts : annuler · appui long : pipette ». */
export function gestureHint(g: Gestures = drawPrefs.gestures): string {
  const parts = [t('g.base')];
  for (const k of ['tap2', 'tap3', 'tap4'] as const) {
    if (g[k] !== 'none') parts.push(t('g.pair', { g: t(`g.${k}`).toLowerCase(), a: t(`g.${g[k]}` as Key).toLowerCase() }));
  }
  if (g.longPress) parts.push(t('g.longPress').toLowerCase());
  return parts.join(' · ');
}
