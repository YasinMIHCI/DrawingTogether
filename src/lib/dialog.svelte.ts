/**
 * Fenêtres de dialogue du site, à la place de `confirm`, `alert` et `prompt` du navigateur
 * (austères, en anglais selon l'appareil, et peu lisibles dans les applis Android / iOS).
 * Elles sont affichées une à la fois par `DialogHost` (monté une fois dans App.svelte).
 */
export interface AskOptions {
  /** Texte du bouton de confirmation (par défaut « OK ») : de préférence le verbe de l'action (« Supprimer »). */
  ok?: string;
  /** Action destructrice : bouton rouge. */
  danger?: boolean;
}

export type DialogRequest =
  | { id: number; kind: 'ask'; text: string; ok?: string; danger?: boolean; done: (v: boolean) => void }
  | { id: number; kind: 'tell'; text: string; done: () => void }
  | { id: number; kind: 'askText'; text: string; value: string; done: (v: string | null) => void }
  | { id: number; kind: 'copy'; text: string; value: string; done: () => void };

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never;
type Pending = WithoutId<DialogRequest>;

export const dialogs = $state<{ queue: DialogRequest[] }>({ queue: [] });
let next = 1;

function push(r: Pending): void {
  dialogs.queue.push({ ...r, id: next++ } as DialogRequest);
}

/** Ferme la fenêtre affichée (appelé par DialogHost). */
export function settle(id: number): void {
  const i = dialogs.queue.findIndex((r) => r.id === id);
  if (i >= 0) dialogs.queue.splice(i, 1);
}

/** Question oui / non. Résout `true` si l'on confirme. */
export function ask(text: string, opts: AskOptions = {}): Promise<boolean> {
  return new Promise((done) => push({ kind: 'ask', text, ok: opts.ok, danger: opts.danger, done }));
}

/** Simple message (erreur, information). */
export function tell(text: string): Promise<void> {
  return new Promise((done) => push({ kind: 'tell', text, done }));
}

/** Saisie d'un texte court. Résout `null` si l'on annule. */
export function askText(text: string, value = ''): Promise<string | null> {
  return new Promise((done) => push({ kind: 'askText', text, value, done }));
}

/** Montre un texte à copier (lien, rapport) quand le presse-papiers n'est pas accessible. */
export function showCopy(text: string, value: string): Promise<void> {
  return new Promise((done) => push({ kind: 'copy', text, value, done }));
}
