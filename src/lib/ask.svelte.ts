import type { Key } from './i18n/i18n.svelte';

/** Fenêtres et messages du site, à la place de confirm(), prompt() et alert() du navigateur (affichés par AskHost). */
export interface Question {
  text: string;
  /** Bouton qui valide */
  ok: Key;
  /** Bouton qui annule (absent : simple information à copier) */
  cancel?: Key;
  danger?: boolean;
  /** Champ de texte : valeur de départ */
  input?: string;
  /** Champ à copier, non modifiable */
  readonly?: boolean;
  resolve: (v: string | null) => void;
}
export const asking = $state<{ q: Question | null; toast: { text: string; bad: boolean } | null }>({ q: null, toast: null });

function open(q: Omit<Question, 'resolve'>): Promise<string | null> {
  asking.q?.resolve(null);
  return new Promise((resolve) => (asking.q = { ...q, resolve }));
}

export function answer(v: string | null): void {
  const q = asking.q;
  asking.q = null;
  q?.resolve(v);
}

/** Oui / non. `ok` nomme l'action (« Supprimer », pas « OK »). */
export const ask = async (text: string, ok: Key, danger = false): Promise<boolean> => (await open({ text, ok, cancel: 'acc.cancel', danger })) !== null;
/** Demande un texte ; null si annulé ou vide. */
export const askText = async (text: string, value: string): Promise<string | null> => (await open({ text, ok: 'acc.save', cancel: 'acc.cancel', input: value }))?.trim() || null;
/** Texte à copier à la main quand le presse-papiers est refusé. */
export const showCopy = (text: string, value: string): Promise<string | null> => open({ text, ok: 'm.close', input: value, readonly: true });

let timer: ReturnType<typeof setTimeout> | undefined;
/** Message bref en bas de l'écran. */
export function toast(text: string, bad = false): void {
  asking.toast = { text, bad };
  clearTimeout(timer);
  timer = setTimeout(() => (asking.toast = null), bad ? 5000 : 2600);
}
