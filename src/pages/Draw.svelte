<script lang="ts">
  import { onMount } from 'svelte';
  import { Editor } from '../engine/editor';
  import { exportImage, fitProject, PROJECT_EXTENSION, projectFromFile, projectToFile, saveProject, type ProjectData } from '../engine/project';
  import { screen } from '../lib/screen.svelte';
  import { addProject, lastDrawing, loadDrawing, newDrawingId, saveDrawing } from '../lib/gallery';
  import { href, router } from '../lib/router.svelte';
  import { pickFile, timestampedName } from '../lib/download';
  import { saveFile } from '../lib/platform';
  import { t } from '../lib/i18n/t.svelte';
  import EditorView from '../ui/EditorView.svelte';
  import NewDocDialog from '../ui/common/NewDocDialog.svelte';
  import type { FileActions } from '../ui/common/types';
  import ShareDialog from '../ui/social/ShareDialog.svelte';
  import { auth } from '../social/auth.svelte';
  import { TimelapseRecorder } from '../lib/timelapse';
  import { ask, tell } from '../lib/dialog.svelte';
  import { protectStorage } from '../lib/backup.svelte';
  import { drawPrefs } from '../lib/drawPrefs.svelte';
  import OriginPicker from '../ui/common/OriginPicker.svelte';
  import { isPsd, savePsd } from '../lib/psdFile';

  const touch = screen.info.coarse;
  /** Dessin ouvert : #/draw/<id> ; sans id, le dernier dessin, sinon un nouveau. */
  const drawingId = router.param || lastDrawing() || newDrawingId();
  if (router.param !== drawingId) history.replaceState(null, '', `${href('draw')}/${drawingId}`);

  let editor = $state.raw<Editor | null>(null);
  let showNew = $state(false);
  let sharing = $state(false);
  let status = $state('');

  function makeEditor(width: number, height: number): Editor {
    // Historique : au moins deux calques entiers sur ordinateur (grandes toiles), sans dépasser 1 Go
    const layerBytes = width * height * 4;
    const historyBytes = touch ? 96 * 2 ** 20 : Math.min(2 ** 30, Math.max(384 * 2 ** 20, 2 * layerBytes));
    return new Editor({ width, height, historyBytes });
  }

  async function restore(data: ProjectData | undefined): Promise<Editor> {
    if (data?.width && data.layers?.length) {
      try {
        // Fait sur un appareil plus puissant : réduit pour tenir ici
        const full = { w: data.width, h: data.height };
        data = await fitProject(data);
        if (data.width !== full.w) setTimeout(() => flash(t('draw.scaledDown', { w: String(full.w), h: String(full.h), W: String(data!.width), H: String(data!.height) })), 600);
        const e = makeEditor(data.width, data.height);
        await e.loadProject(data);
        return e;
      } catch {
        /* sauvegarde illisible : on repart d'un dessin vide */
      }
    }
    // Taille par défaut selon l'orientation de l'écran
    const portrait = screen.info.height > screen.info.width;
    return makeEditor(portrait ? 1080 : 1920, portrait ? 1920 : 1080);
  }

  let askOrigin = $state(!drawPrefs.asked);

  onMount(() => {
    loadDrawing(drawingId).then(async (data) => (editor = await restore(data)));
  });

  // Sauvegarde automatique 1,5 s après le dernier changement
  $effect(() => {
    const ed = editor;
    if (!ed) return;
    let saved = ed.history.version;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const unsub = ed.subscribe(() => {
      if (ed.history.version === saved) return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        saved = ed.history.version;
        if (await saveDrawing(drawingId, ed.doc)) {
          flash(t('file.saved'));
          protectStorage();
        }
      }, 1500);
    });
    return () => {
      unsub();
      clearTimeout(timer);
    };
  });

  // Time-lapse : une image après chaque action, gardée avec le dessin
  let recorder: TimelapseRecorder | null = null;
  $effect(() => {
    const ed = editor;
    if (!ed) return;
    const rec = new TimelapseRecorder(drawingId, () => ed.doc);
    recorder = rec;
    let version = ed.history.version;
    const unsub = ed.subscribe(() => {
      if (ed.history.version === version) return;
      version = ed.history.version;
      rec.changed();
    });
    return () => {
      unsub();
      rec.dispose();
      recorder = null;
    };
  });

  let flashTimer: ReturnType<typeof setTimeout> | undefined;
  function flash(msg: string) {
    status = msg;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => (status = ''), 2000);
  }

  /** Nouveau dessin : il s'ajoute à la galerie (l'actuel y reste). */
  async function newDocument(w: number, h: number, bg: string | null) {
    showNew = false;
    const e = makeEditor(w, h);
    e.setBackground(bg);
    const id = newDrawingId();
    await saveDrawing(id, e.doc);
    location.hash = `${href('draw')}/${id}`;
  }

  /** Projet .dtproj ou fichier Photoshop .psd (calques séparés) : ajouté à la galerie puis ouvert. */
  async function openProjectFile(file: File) {
    const psd = isPsd(file);
    try {
      let data: ProjectData;
      if (psd) {
        const { psdToProject } = await import('../engine/psd');
        const r = await psdToProject(file);
        data = r.data;
        if (r.scaledFrom) await tell(t('psd.scaled', { w: String(r.scaledFrom.width), h: String(r.scaledFrom.height), W: String(data.width), H: String(data.height) }));
      } else {
        data = await projectFromFile(file);
      }
      const id = await addProject(data, file.name.replace(/\.[^.]+$/, ''));
      location.hash = `${href('draw')}/${id}`;
    } catch {
      await tell(t(psd ? 'psd.openError' : 'file.openError'));
    }
  }

  async function importImageFile(file: Blob) {
    if (!editor) return;
    try {
      const bmp = await createImageBitmap(file);
      editor.importImage(bmp, bmp.width, bmp.height);
    } catch {
      await tell(t('file.importError'));
    }
  }

  const files: FileActions = {
    newDoc: () => (showNew = true),
    async open() {
      const f = await pickFile(`${PROJECT_EXTENSION},.psd,application/json,image/vnd.adobe.photoshop`);
      if (f) await openProjectFile(f);
    },
    async save() {
      if (!editor) return;
      await saveFile(await projectToFile(await saveProject(editor.doc)), timestampedName('dessin', PROJECT_EXTENSION));
    },
    async importImage() {
      const f = await pickFile('image/*');
      if (f) await importImageFile(f);
    },
    async exportImage(type) {
      if (!editor) return;
      if (type === 'psd') return void (await savePsd(editor, 'dessin'));
      await saveFile(await exportImage(editor.doc, type), timestampedName('dessin', type === 'png' ? '.png' : '.jpg'));
    },
    timelapse: {
      count: async () => (await recorder?.count()) ?? 0,
      async export() {
        const gif = await recorder?.toGif();
        if (gif) await saveFile(gif, timestampedName('timelapse', '.gif'));
      },
      reset: async () => recorder?.reset(),
    },
    async share() {
      if (!editor) return;
      if (!auth.userId) {
        if (await ask(t('file.shareNeedAccount'), { ok: t('acc.signin') })) location.hash = href('account');
        return;
      }
      // Enregistre d'abord la dernière version, puis ouvre la fenêtre de publication
      await saveDrawing(drawingId, editor.doc);
      await recorder?.save();
      sharing = true;
    },
  };

  // Coller une image depuis le presse-papiers du système, sinon le presse-papiers interne
  function onPaste(e: ClipboardEvent) {
    const target = e.target as HTMLElement | null;
    if (target && /^(INPUT|TEXTAREA)$/.test(target.tagName)) return;
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    e.preventDefault();
    if (file) importImageFile(file);
    else editor?.paste();
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer?.files?.[0];
    if (!file) return;
    if (file.name.endsWith(PROJECT_EXTENSION) || isPsd(file)) openProjectFile(file);
    else if (file.type.startsWith('image/')) importImageFile(file);
  }

</script>

<svelte:window onpaste={onPaste} />

<div class="draw" role="application" aria-labelledby="draw-title" ondragover={(e) => e.preventDefault()} ondrop={onDrop}>
  <h1 id="draw-title" class="sr-only">{t('home.draw.title')}</h1>
  {#if editor}
    {#key editor}
      <EditorView {editor} {files} {status} />
    {/key}
  {/if}
  {#if sharing}
    <ShareDialog {drawingId} onclose={() => (sharing = false)} ondone={() => flash(t('feed.shared'))} />
  {/if}
  {#if showNew}
    <NewDocDialog oncreate={newDocument} oncancel={() => (showNew = false)} />
  {/if}
  <!-- Premier passage : « Tu viens de quelle appli ? » (interface, raccourcis, gestes) -->
  {#if editor && askOrigin}
    <OriginPicker onclose={() => (askOrigin = false)} />
  {/if}
</div>

<style>
  .draw { position: fixed; inset: 0; overflow: hidden; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
