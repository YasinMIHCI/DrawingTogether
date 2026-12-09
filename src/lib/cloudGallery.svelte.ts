import { getSupabase } from '../net/supabase';
import { auth } from '../social/auth.svelte';
import { projectFromFile, projectToFile } from '../engine/project';
import { drawingInfo, listDrawings, loadDrawing, loadThumb, onGalleryChange, putDrawing, removeLocalDrawing, type DrawingInfo } from './gallery';
import { settings } from './settings.svelte';

/**
 * Sauvegarde de la galerie dans le compte (social-9.sql) : chaque dessin est envoyé (fichier projet + vignette)
 * et les dessins faits sur un autre appareil arrivent ici. Le plus récent gagne ; une suppression suit partout.
 * Rien n'est envoyé tant que l'option n'est pas activée dans la galerie.
 */
interface Row {
  id: string;
  name: string;
  width: number;
  height: number;
  updated_at: string;
  deleted: boolean;
}

export const cloud = $state({
  busy: false,
  /** Dernière synchronisation réussie (ms) */
  last: 0,
  /** 'setup' : la base n'est pas encore prête (social-9.sql) ; 'network' : pas de connexion */
  error: null as null | 'setup' | 'network',
  /** Dessins reçus d'un autre appareil lors de la dernière synchronisation */
  received: 0,
});

const PENDING = 'dt.cloud.deleted';
const BUCKET = 'gallery';
const ms = (iso: string) => new Date(iso).getTime();

function pendingDeletes(): string[] {
  try {
    return JSON.parse(localStorage.getItem(PENDING) ?? '[]');
  } catch {
    return [];
  }
}
function setPendingDeletes(ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(PENDING, JSON.stringify([...new Set(ids)]));
    else localStorage.removeItem(PENDING);
  } catch {
    /* rien */
  }
}

const enabled = () => settings.cloudGallery && !!auth.userId;
const path = (id: string, ext: 'json' | 'png') => `${auth.userId}/${id}.${ext}`;

async function upload(d: DrawingInfo): Promise<void> {
  const client = await getSupabase();
  const data = await loadDrawing(d.id);
  if (!data) return;
  const file = await projectToFile(data);
  const up = await client.storage.from(BUCKET).upload(path(d.id, 'json'), file, { contentType: 'application/json', upsert: true });
  if (up.error) throw new Error(up.error.message);
  const thumb = await loadThumb(d.id);
  if (thumb) await client.storage.from(BUCKET).upload(path(d.id, 'png'), thumb, { contentType: 'image/png', upsert: true });
  const r = await client.from('gallery_items').upsert({
    id: d.id, owner_id: auth.userId, name: d.name.slice(0, 120), width: d.width, height: d.height,
    updated_at: new Date(d.updatedAt).toISOString(), deleted: false,
  });
  if (r.error) throw new Error(r.error.message);
}

async function download(r: Row, createdAt?: number): Promise<void> {
  const client = await getSupabase();
  const f = await client.storage.from(BUCKET).download(path(r.id, 'json'));
  if (f.error || !f.data) throw new Error(f.error?.message ?? 'download');
  const data = await projectFromFile(f.data);
  const th = await client.storage.from(BUCKET).download(path(r.id, 'png'));
  const at = ms(r.updated_at);
  await putDrawing({ id: r.id, name: r.name, width: r.width, height: r.height, createdAt: createdAt ?? at, updatedAt: at }, data, th.data ?? null);
}

async function markDeleted(ids: string[]): Promise<void> {
  if (!ids.length) return;
  const client = await getSupabase();
  const r = await client.from('gallery_items').update({ deleted: true, updated_at: new Date().toISOString() }).in('id', ids);
  if (r.error) throw new Error(r.error.message);
  await client.storage.from(BUCKET).remove(ids.flatMap((id) => [path(id, 'json'), path(id, 'png')]));
}

let running: Promise<void> | null = null;

/** Synchronise toute la galerie avec le compte. */
export function syncGallery(): Promise<void> {
  if (!enabled()) return Promise.resolve();
  running ??= run().finally(() => (running = null));
  return running;
}

async function run(): Promise<void> {
  cloud.busy = true;
  cloud.error = null;
  cloud.received = 0;
  try {
    // 1. Les suppressions faites ici pendant qu'on était hors ligne
    const pending = pendingDeletes();
    await markDeleted(pending);
    setPendingDeletes([]);

    const client = await getSupabase();
    const r = await client.from('gallery_items').select('id, name, width, height, updated_at, deleted');
    if (r.error) throw Object.assign(new Error(r.error.message), { setup: /gallery_items|relation|schema cache/i.test(r.error.message) });
    const remote = new Map((r.data as Row[]).map((x) => [x.id, x]));
    const local = await listDrawings();
    const localIds = new Set(local.map((d) => d.id));

    for (const d of local) {
      const x = remote.get(d.id);
      if (!x) await upload(d);
      else if (x.deleted) {
        // Supprimé ailleurs après la dernière modification faite ici
        if (ms(x.updated_at) >= d.updatedAt) await removeLocalDrawing(d.id);
        else await upload(d);
      } else if (d.updatedAt > ms(x.updated_at)) await upload(d);
      else if (ms(x.updated_at) > d.updatedAt) {
        await download(x, d.createdAt);
        cloud.received++;
      } else if (x.name !== d.name) await upload(d);
    }
    for (const x of remote.values()) {
      if (x.deleted || localIds.has(x.id)) continue;
      await download(x);
      cloud.received++;
    }
    cloud.last = Date.now();
  } catch (e) {
    cloud.error = (e as { setup?: boolean }).setup ? 'setup' : 'network';
  } finally {
    cloud.busy = false;
  }
}

// Envoi d'un dessin modifié, regroupé (l'atelier enregistre souvent)
const timers = new Map<string, ReturnType<typeof setTimeout>>();
function scheduleUpload(id: string) {
  clearTimeout(timers.get(id));
  timers.set(id, setTimeout(async () => {
    timers.delete(id);
    if (!enabled()) return;
    const d = await drawingInfo(id);
    if (!d) return;
    await upload(d).catch(() => (cloud.error = 'network'));
  }, 20000));
}

let started = false;
/** À appeler une fois au démarrage de l'appli. */
export function startCloudGallery(): void {
  if (started) return;
  started = true;
  onGalleryChange((id, kind) => {
    if (!enabled()) return;
    if (kind === 'save') return scheduleUpload(id);
    clearTimeout(timers.get(id));
    setPendingDeletes([...pendingDeletes(), id]);
    syncGallery();
  });
  // En quittant l'appli : on envoie tout de suite ce qui attendait
  addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !timers.size || !enabled()) return;
    for (const [id, t] of timers) {
      clearTimeout(t);
      timers.delete(id);
      drawingInfo(id).then((d) => d && upload(d)).catch(() => {});
    }
  });
}
