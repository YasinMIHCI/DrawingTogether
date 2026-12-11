import { projectFromFile, projectToFile, PROJECT_EXTENSION } from '../engine/project';
import { addProjectWithThumb, listDrawings, loadDrawing, type DrawingInfo } from './gallery';
import { install, isIos } from './install.svelte';
import { native } from './platform';
import { load, save } from './storage';
import { blobBytes, createZip, readZip } from './zip';

/**
 * Protéger la galerie (dessins rangés dans ce navigateur) : stockage « persistant » demandé au navigateur,
 * sauvegarde de toute la galerie dans un fichier .zip, et rappel tant qu'aucune copie récente n'existe.
 */
const KEY = 'dt.backup';
const stored = load(KEY, { lastExport: 0, snoozeUntil: 0 });
export const backup = $state({ persisted: false, lastExport: stored.lastExport, snoozeUntil: stored.snoozeUntil });
const persist = () => save(KEY, { lastExport: backup.lastExport, snoozeUntil: backup.snoozeUntil });

const DAY = 24 * 3600 * 1000;
/** Rappel quand la dernière copie date de plus de… */
export const REMIND_AFTER = 14 * DAY;

/**
 * Demande au navigateur de ne pas effacer les données du site quand l'appareil manque de place.
 * Chrome et Safari répondent sans rien demander ; Firefox affiche une question : seulement après un geste.
 */
export async function protectStorage(userGesture = false): Promise<boolean> {
  const s = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!s?.persist) return false;
  try {
    if (await s.persisted?.()) return (backup.persisted = true);
    if (!userGesture && /Firefox\//.test(navigator.userAgent)) return false;
    backup.persisted = await s.persist();
  } catch {
    backup.persisted = false;
  }
  return backup.persisted;
}

/**
 * Faut-il rappeler de sauvegarder ? 'ios' : iPhone/iPad hors appli installée (Safari peut tout effacer après 7 jours
 * sans visite) ; 'local' : les dessins ne sont que dans ce navigateur ; null : rien à dire.
 */
export function reminder(list: DrawingInfo[], cloudOn: boolean, now = Date.now()): 'ios' | 'local' | null {
  if (cloudOn || !list.length || backup.snoozeUntil > now) return null;
  const newest = Math.max(...list.map((d) => d.updatedAt));
  if (backup.lastExport >= newest) return null; // rien de nouveau depuis la dernière copie
  if (backup.lastExport && now - backup.lastExport < REMIND_AFTER) return null;
  return isIos && !native && !install.installed ? 'ios' : 'local';
}

export function snoozeReminder(days = 7, now = Date.now()): void {
  backup.snoozeUntil = now + days * DAY;
  persist();
}

/** Nom de fichier sans caractères interdits, unique dans l'archive. */
function fileName(base: string, used: Set<string>, ext: string): string {
  const clean = base.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim().slice(0, 60) || 'dessin';
  let name = `${clean}${ext}`;
  for (let i = 2; used.has(name.toLowerCase()); i++) name = `${clean} (${i})${ext}`;
  used.add(name.toLowerCase());
  return name;
}

/** Toute la galerie dans un .zip (un projet .dtproj par dessin, calques compris). */
export async function galleryZip(untitled: string): Promise<{ blob: Blob; count: number }> {
  const used = new Set<string>();
  const entries = [];
  for (const d of await listDrawings()) {
    const data = await loadDrawing(d.id);
    if (!data) continue;
    const file = await projectToFile(data);
    entries.push({ name: fileName(d.name || untitled, used, PROJECT_EXTENSION), data: await blobBytes(file) });
  }
  return { blob: createZip(entries), count: entries.length };
}

export function markExported(now = Date.now()): void {
  backup.lastExport = now;
  backup.snoozeUntil = 0;
  persist();
}

/** Remet dans la galerie les projets d'une sauvegarde .zip ; renvoie le nombre de dessins ajoutés. */
export async function importGalleryZip(file: Blob): Promise<number> {
  let n = 0;
  for (const e of await readZip(file)) {
    if (!e.name.toLowerCase().endsWith(PROJECT_EXTENSION)) continue;
    try {
      const data = await projectFromFile(new Blob([e.data as BlobPart]));
      const base = e.name.split('/').pop()!.slice(0, -PROJECT_EXTENSION.length);
      await addProjectWithThumb(data, base);
      n++;
    } catch {
      /* fichier abîmé : on passe au suivant */
    }
  }
  return n;
}
