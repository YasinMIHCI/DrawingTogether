import { load, save } from './storage';
import type { UiPreference } from './device';
import type { Locale } from './i18n/i18n.svelte';
import { detectLocale } from './i18n/i18n.svelte';

export type ThemePreference = 'auto' | 'light' | 'dark';
export type MotionPreference = 'auto' | 'full' | 'reduce';

export interface Settings {
  locale: Locale;
  ui: UiPreference;
  theme: ThemePreference;
  /** Petits sons de l'interface (jeux, discussion…) */
  sound: boolean;
  /** Animations : auto = selon le réglage « réduire les animations » du système */
  motion: MotionPreference;
  /** Notification du système pour un message reçu quand l'onglet est en arrière-plan (désactivé par défaut) */
  notify: boolean;
  /** Bulle dans l'appli pour un message reçu ailleurs que dans la discussion ouverte */
  bubbles: boolean;
  nickname: string;
  avatar: number;
  /** Avatar importé (photo ou dessin) du compte connecté, sinon null */
  avatarUrl: string | null;
  /** Personnage créé dans le créateur de Bouille (JSON), sinon null */
  bouille?: string | null;
  /** Onglet du fil : tout le monde ou mes amis (le dernier choisi) */
  feedTab: 'global' | 'friends';
  /** Qui voit mes publications du fil (le dernier choix fait en publiant) */
  audience: 'public' | 'friends';
  /** Galerie sauvegardée dans le compte (social-9.sql) */
  cloudGallery: boolean;
  /** Notifications sur le téléphone même appli fermée (Web Push) */
  push: boolean;
}

const KEY = 'dt.settings';

export const settings: Settings = $state(
  load<Settings>(KEY, {
    locale: detectLocale(),
    ui: 'auto',
    theme: 'auto',
    sound: true,
    motion: 'auto',
    notify: false,
    bubbles: true,
    nickname: '',
    avatar: Math.floor(Math.random() * 12),
    avatarUrl: null,
    feedTab: 'global',
    audience: 'public',
    cloudGallery: false,
    push: false,
  }),
);

$effect.root(() => {
  $effect(() => save(KEY, $state.snapshot(settings)));
});
