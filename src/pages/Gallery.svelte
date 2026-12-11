<script lang="ts">
  import { onMount } from 'svelte';
  import { projectFromFile, PROJECT_EXTENSION } from '../engine/project';
  import {
    addProject, addProjectWithThumb, deleteDrawing, duplicateDrawing, listDrawings, loadThumb, newDrawingId, renameDrawing, type DrawingInfo,
  } from '../lib/gallery';
  import { pickFile } from '../lib/download';
  import { href } from '../lib/router.svelte';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import { auth } from '../social/auth.svelte';
  import ShareDialog from '../ui/social/ShareDialog.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import { cloud, startCloudGallery, syncGallery } from '../lib/cloudGallery.svelte';
  import { relativeTime } from '../lib/time';
  import { ask, tell } from '../lib/dialog.svelte';
  import Icon from '../ui/common/Icon.svelte';
  import { galleryZip, importGalleryZip, markExported, protectStorage, reminder, snoozeReminder } from '../lib/backup.svelte';
  import { saveFile } from '../lib/platform';
  import { isPsd } from '../lib/psdFile';

  let sharing = $state<string | null>(null);
  let shared = $state(false);

  let list = $state<DrawingInfo[] | null>(null);
  let thumbs = $state<Record<string, string>>({});
  let renaming = $state<string | null>(null);

  async function refresh() {
    list = await listDrawings();
    for (const d of list) {
      if (thumbs[d.id]) URL.revokeObjectURL(thumbs[d.id]);
      const b = await loadThumb(d.id);
      if (b) thumbs[d.id] = URL.createObjectURL(b);
    }
  }
  async function sync() {
    startCloudGallery();
    await syncGallery();
    if (cloud.received || !cloud.error) refresh();
  }
  async function toggleCloud() {
    settings.cloudGallery = !settings.cloudGallery;
    if (settings.cloudGallery) await sync();
  }
  onMount(() => {
    refresh().then(() => {
      if (settings.cloudGallery && auth.userId) sync();
      if (list?.length) protectStorage();
    });
    return () => Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u));
  });

  const name = (d: DrawingInfo) => d.name || t('gallery.untitled');
  const date = (ms: number) => new Date(ms).toLocaleString(settings.locale, { dateStyle: 'medium', timeStyle: 'short' });

  async function publish(id: string) {
    if (!auth.userId) {
      if (await ask(t('file.shareNeedAccount'), { ok: t('acc.signin') })) location.hash = href('account');
      return;
    }
    sharing = id;
  }

  /** Importer : projet .dtproj ou fichier Photoshop .psd (ouvert), sauvegarde .zip de la galerie (tout est ajouté). */
  async function importFile() {
    const f = await pickFile(`${PROJECT_EXTENSION},.psd,.zip,application/json,application/zip,image/vnd.adobe.photoshop`);
    if (!f) return;
    try {
      if (isPsd(f)) {
        const { psdToProject } = await import('../engine/psd');
        const r = await psdToProject(f);
        if (r.scaledFrom) await tell(t('psd.scaled', { w: String(r.scaledFrom.width), h: String(r.scaledFrom.height), W: String(r.data.width), H: String(r.data.height) }));
        const id = await addProjectWithThumb(r.data, f.name.replace(/\.[^.]+$/, ''));
        location.hash = `${href('draw')}/${id}`;
        return;
      }
      if (/\.zip$/i.test(f.name) || f.type === 'application/zip') {
        const n = await importGalleryZip(f);
        if (!n) throw new Error('empty');
        await refresh();
        await tell(t('gallery.imported', { n: String(n) }));
        return;
      }
      const id = await addProject(await projectFromFile(f), f.name.replace(/\.[^.]+$/, ''));
      location.hash = `${href('draw')}/${id}`;
    } catch {
      await tell(t(isPsd(f) ? 'psd.openError' : 'file.openError'));
    }
  }

  // Protéger la galerie : copie .zip de tous les dessins, rappel tant qu'il n'y en a pas de récente
  let zipping = $state(false);
  const remind = $derived(list ? reminder(list, !!auth.userId && settings.cloudGallery) : null);
  async function downloadAll() {
    zipping = true;
    try {
      const { blob, count } = await galleryZip(t('gallery.untitled'));
      const day = new Date().toISOString().slice(0, 10);
      await saveFile(blob, `DrawingTogether-${day}.zip`);
      markExported();
      protectStorage(true);
      await tell(t('backup.done', { n: String(count) }));
    } catch {
      await tell(t('backup.failed'));
    } finally {
      zipping = false;
    }
  }
</script>

<main>
  <h1 class="band">{t('gallery.title')}</h1>
  <header>
    <div>
      <p class="muted">{t('gallery.intro')}</p>
    </div>
    <div class="actions">
      <a class="btn primary" href="{href('draw')}/{newDrawingId()}">＋ {t('gallery.new')}</a>
      <button class="btn" onclick={importFile} title={t('gallery.importHint')}>{t('gallery.import')}</button>
      {#if list?.length}<button class="btn" onclick={downloadAll} disabled={zipping}>{zipping ? t('backup.working') : t('gallery.exportAll')}</button>{/if}
    </div>
  </header>
  {#if remind}
    <section class="remind" role="status">
      <span class="ico" aria-hidden="true">{remind === 'ios' ? '📱' : '💾'}</span>
      <p>{remind === 'ios' ? t('backup.ios') : t('backup.local')}</p>
      <div class="acts">
        <button class="btn primary" onclick={downloadAll} disabled={zipping}>{t('backup.download')}</button>
        {#if auth.userId}<button class="btn" onclick={toggleCloud}>{t('backup.cloud')}</button>
        {:else}<a class="btn" href={href('account')}>{t('backup.cloudAccount')}</a>{/if}
        <button class="btn ghost" onclick={() => snoozeReminder()}>{t('backup.later')}</button>
      </div>
    </section>
  {/if}
  {#if auth.userId}
    <section class="cloud" aria-live="polite">
      <button class="switch" role="switch" aria-checked={settings.cloudGallery} onclick={toggleCloud}>
        <span class="ico" aria-hidden="true">☁️</span>
        <span class="txt"><b>{t('cloud.title')}</b><small>{t('cloud.hint')}</small></span>
        <i class="sw" aria-hidden="true"></i>
      </button>
      {#if settings.cloudGallery}
        <p class="status small">
          {#if cloud.busy}{t('cloud.syncing')}
          {:else if cloud.error === 'setup'}⚠️ {t('cloud.setup')}
          {:else if cloud.error}⚠️ {t('cloud.offline')}
          {:else if cloud.last}✓ {t('cloud.synced', { when: relativeTime(new Date(cloud.last).toISOString(), settings.locale) })}{/if}
          {#if !cloud.busy}<button class="mini" onclick={sync}>{t('cloud.now')}</button>{/if}
        </p>
      {/if}
    </section>
  {/if}

  {#if list && !list.length}
    <EmptyState text={t('gallery.empty')} expr="happy">
      <a class="btn primary" href="{href('draw')}/{newDrawingId()}">＋ {t('gallery.new')}</a>
    </EmptyState>
  {:else if list}
    <ul class="grid">
      {#each list as d (d.id)}
        <li class="card">
          <a class="thumb" href="{href('draw')}/{d.id}" aria-label="{t('gallery.open')} {name(d)}">
            {#if thumbs[d.id]}<img src={thumbs[d.id]} alt="" />{/if}
          </a>
          {#if renaming === d.id}
            <form onsubmit={async (e) => { e.preventDefault(); await renameDrawing(d.id, (e.currentTarget.elements[0] as HTMLInputElement).value); renaming = null; refresh(); }}>
              <!-- svelte-ignore a11y_autofocus -->
              <input type="text" value={d.name} maxlength="60" autofocus aria-label={t('gallery.rename')} onblur={(e) => e.currentTarget.form?.requestSubmit()} />
            </form>
          {:else}
            <strong class="name">{name(d)}</strong>
          {/if}
          <span class="muted small">{d.width} × {d.height} · {t('gallery.edited', { date: date(d.updatedAt) })}</span>
          <div class="main-acts">
            <a class="mini open" href="{href('draw')}/{d.id}"><span aria-hidden="true">✏️</span>{t('gallery.continue')}</a>
            <button class="mini pub" onclick={() => publish(d.id)}>{t('gallery.share')}</button>
          </div>
          <div class="row">
            <button class="mini" onclick={() => (renaming = d.id)} aria-label={t('gallery.rename')} title={t('gallery.rename')}><Icon name="edit" size={15} /><span class="lbl">{t('gallery.rename')}</span></button>
            <button class="mini" onclick={async () => { await duplicateDrawing(d.id, t('gallery.copy')); refresh(); }} aria-label={t('gallery.duplicate')} title={t('gallery.duplicate')}><Icon name="duplicate" size={15} /><span class="lbl">{t('gallery.duplicate')}</span></button>
            <button class="mini danger" onclick={async () => { if (await ask(t('gallery.deleteConfirm', { name: name(d) }), { ok: t('gallery.delete'), danger: true })) { await deleteDrawing(d.id); refresh(); } }} aria-label={t('gallery.delete')} title={t('gallery.delete')}><Icon name="trash" size={15} /><span class="lbl">{t('gallery.delete')}</span></button>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
  {#if shared}<p class="toast" role="status">{t('feed.shared')}</p>{/if}
</main>

{#if sharing}
  <ShareDialog drawingId={sharing} onclose={() => (sharing = null)} ondone={() => { shared = true; setTimeout(() => (shared = false), 2500); }} />
{/if}

<style>
  .cloud { display: grid; gap: 6px; margin-bottom: 14px; padding: 10px 12px; border: 2px solid var(--line); border-radius: 16px; background: var(--surface); }
  .switch { display: flex; align-items: center; gap: 12px; width: 100%; font: inherit; text-align: left; border: 0; background: none; color: var(--ink); cursor: pointer; padding: 0; }
  .switch .ico { font-size: 1.5rem; }
  .switch .txt { flex: 1; display: grid; }
  .switch small { color: var(--ink-soft); }
  .sw { position: relative; width: 42px; height: 24px; border-radius: 12px; background: var(--line); flex: none; transition: background 0.15s; }
  .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3); transition: translate 0.15s; }
  [aria-checked='true'] .sw { background: var(--green-bright, #2a8a4a); }
  [aria-checked='true'] .sw::after { translate: 18px 0; }
  .status { margin: 0; display: flex; align-items: center; gap: 10px; flex-wrap: wrap; color: var(--ink-soft); }
  main { max-width: 1040px; margin: 0 auto; padding: 8px 16px 40px; display: grid; gap: 16px; }
  header { display: flex; flex-wrap: wrap; gap: 12px; align-items: end; justify-content: space-between; }
  h1 { margin: 0; }
  .muted { color: var(--ink-soft); margin: 0; }
  .small { font-size: 0.82rem; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  .btn { font: inherit; display: inline-flex; align-items: center; min-height: 44px; padding: 0 16px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); text-decoration: none; cursor: pointer; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(min(240px, 100%), 1fr)); gap: 14px; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 10px; display: grid; gap: 6px; box-shadow: var(--shadow); }
  .thumb { display: grid; place-items: center; aspect-ratio: 4 / 3; background: repeating-conic-gradient(#e7e2d8 0% 25%, #f6f2ea 0% 50%) 0 0 / 16px 16px; border-radius: 10px; overflow: hidden; }
  .thumb img { max-width: 100%; max-height: 100%; display: block; }
  .name { word-break: break-word; }
  input { font: inherit; color: var(--ink); padding: 6px 8px; border: 2px solid var(--line); border-radius: 8px; background: var(--surface-2); width: 100%; }
  .row { display: flex; flex-wrap: wrap; gap: 4px; }
  .row .mini { display: inline-flex; align-items: center; gap: 4px; }
  .main-acts { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .main-acts .mini { display: inline-flex; align-items: center; justify-content: center; gap: 4px; min-height: 36px; font-size: 0.9rem; font-weight: 700; text-decoration: none; white-space: nowrap; }
  .mini.pub { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
  .mini { font: inherit; font-size: 0.8rem; padding: 4px 8px; border-radius: 8px; border: 1px solid var(--line); background: var(--surface-2); color: var(--ink); cursor: pointer; }
  .toast { position: fixed; bottom: calc(20px + var(--tab-h)); left: 50%; transform: translateX(-50%); margin: 0; padding: 10px 16px; border-radius: 12px; background: var(--ink); color: var(--bg); }
  .danger { color: var(--danger); }
  .remind { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; align-items: center; padding: 12px 14px; border-radius: 16px;
    background: var(--surface); border: 2px solid var(--amber, #e3a21a); }
  .remind .ico { font-size: 1.6rem; }
  .remind p { margin: 0; }
  .remind .acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
  .btn.ghost { border-color: transparent; background: none; }
  .btn:disabled { opacity: 0.6; cursor: default; }
  /* Téléphone : deux dessins par ligne, boutons empilés */
  @media (max-width: 520px) {
    main { padding-inline: 12px; }
    .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .card { padding: 8px; gap: 5px; }
    .name { font-size: 0.92rem; }
    .main-acts { grid-template-columns: 1fr; }
    /* Renommer, dupliquer, supprimer : icônes seules (nom lu par aria-label et en info-bulle) */
    .row { display: grid; grid-template-columns: repeat(3, 1fr); }
    .row .mini { justify-content: center; min-height: 34px; padding: 4px; }
    .row .lbl { display: none; }
  }
</style>
