<script lang="ts" module>
  // Position et taille gardées quand on ferme puis rouvre la fenêtre
  const box = { x: 12, y: 70, w: 220 };
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import type { Editor } from '../../engine/editor';
  import { rgbToHex } from '../../engine/color';
  import { listDrawings, loadThumb, drawingImage, type DrawingInfo } from '../../lib/gallery';
  import { pickFile } from '../../lib/download';
  import { t } from '../../lib/i18n/t.svelte';
  import Icon from '../common/Icon.svelte';
  import { setReference, studio } from './studio.svelte';

  /** Image de référence : petite fenêtre flottante qu'on déplace, agrandit, et où l'on peut prendre une couleur. */
  let { editor }: { editor: Editor } = $props();

  let x = $state(box.x);
  let y = $state(box.y);
  let w = $state(box.w);
  let picking = $state(false);
  let img = $state<HTMLImageElement | null>(null);
  let drawings = $state<(DrawingInfo & { thumb: string | null })[]>([]);
  let loading = $state(false);

  onMount(() => {
    // Les dessins de la galerie, pour les choisir comme référence
    let urls: string[] = [];
    listDrawings().then(async (list) => {
      const items = await Promise.all(
        list.slice(0, 12).map(async (d) => {
          const b = await loadThumb(d.id);
          const thumb = b ? URL.createObjectURL(b) : null;
          if (thumb) urls.push(thumb);
          return { ...d, thumb };
        }),
      );
      drawings = items;
    });
    keepInside();
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  });

  function keepInside() {
    x = Math.max(0, Math.min(x, innerWidth - 80));
    y = Math.max(0, Math.min(y, innerHeight - 60));
    w = Math.max(120, Math.min(w, innerWidth - 8));
    Object.assign(box, { x, y, w });
  }

  // Déplacer (en-tête) ou agrandir (coin) avec le doigt, la souris ou le stylet
  function drag(e: PointerEvent, mode: 'move' | 'size') {
    if ((e.target as HTMLElement).closest('button') && mode === 'move') return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    const sx = e.clientX;
    const sy = e.clientY;
    const start = { x, y, w };
    const move = (ev: PointerEvent) => {
      if (mode === 'move') {
        x = start.x + ev.clientX - sx;
        y = start.y + ev.clientY - sy;
      } else {
        w = start.w + ev.clientX - sx;
      }
      keepInside();
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  }

  async function chooseFile() {
    const f = await pickFile('image/*');
    if (f) setReference(f);
  }

  async function chooseDrawing(id: string) {
    loading = true;
    try {
      const r = await drawingImage(id);
      if (r) setReference(r.png);
    } finally {
      loading = false;
    }
  }

  // Pipette : la couleur sous le doigt devient la couleur du pinceau
  let sample: CanvasRenderingContext2D | null = null;
  function pick(e: MouseEvent) {
    if (!picking || !img) return;
    const r = img.getBoundingClientRect();
    const px = Math.floor(((e.clientX - r.left) / r.width) * img.naturalWidth);
    const py = Math.floor(((e.clientY - r.top) / r.height) * img.naturalHeight);
    if (!sample || sample.canvas.width !== img.naturalWidth || sample.canvas.height !== img.naturalHeight) {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      sample = c.getContext('2d', { willReadFrequently: true });
      sample?.drawImage(img, 0, 0);
    }
    const d = sample?.getImageData(px, py, 1, 1).data;
    if (d && d[3] > 0) editor.setColor(rgbToHex(d[0], d[1], d[2]));
  }
  $effect(() => {
    void studio.reference;
    sample = null;
  });
</script>

<div class="ref" style:left="{x}px" style:top="{y}px" style:width="{w}px" role="dialog" aria-label={t('ref.title')}>
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <header onpointerdown={(e) => drag(e, 'move')}>
    <span class="title">{t('ref.title')}</span>
    {#if studio.reference}
      <button class:on={picking} aria-pressed={picking} onclick={() => (picking = !picking)} title={t('ref.pick')} aria-label={t('ref.pick')}><Icon name="eyedropper" size={18} /></button>
      <button onclick={chooseFile} title={t('ref.change')} aria-label={t('ref.change')}><Icon name="open" size={18} /></button>
    {/if}
    <button onclick={() => (studio.referenceOpen = false)} title={t('m.close')} aria-label={t('m.close')}><Icon name="close" size={18} /></button>
  </header>
  {#if studio.reference}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
    <img bind:this={img} src={studio.reference} alt={t('ref.title')} class:picking onclick={pick} draggable="false" />
    {#if picking}<p class="hint">{t('ref.pickHint')}</p>{/if}
    <span class="grip" onpointerdown={(e) => drag(e, 'size')} aria-hidden="true"></span>
  {:else}
    <div class="empty">
      <button class="choose" onclick={chooseFile}><Icon name="image" size={18} /> {t('ref.choose')}</button>
      {#if drawings.length}
        <p>{t('ref.fromGallery')}</p>
        <div class="grid">
          {#each drawings as d (d.id)}
            <button onclick={() => chooseDrawing(d.id)} disabled={loading} aria-label={d.name || t('file.gallery')}>
              {#if d.thumb}<img src={d.thumb} alt="" />{/if}
            </button>
          {/each}
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .ref {
    position: fixed; z-index: 40; display: grid; background: #fff; color: #222; border-radius: 12px; overflow: hidden;
    box-shadow: 0 6px 24px rgba(0, 0, 0, 0.3); border: 1px solid rgba(0, 0, 0, 0.15); font-size: 0.85rem; touch-action: none;
  }
  header { display: flex; align-items: center; gap: 2px; padding: 2px 4px 2px 10px; background: #f0f1f4; cursor: move; user-select: none; }
  .title { flex: 1; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  header button { width: 34px; height: 34px; display: grid; place-items: center; border: 0; background: none; color: inherit; border-radius: 8px; cursor: pointer; }
  header button:hover { background: rgba(0, 0, 0, 0.07); }
  header button.on { background: #2d821f; color: #fff; }
  img { display: block; width: 100%; height: auto; user-select: none; -webkit-user-drag: none; }
  img.picking { cursor: crosshair; }
  .hint { margin: 0; padding: 4px 8px; background: #2d821f; color: #fff; font-weight: 600; }
  .grip {
    position: absolute; right: 0; bottom: 0; width: 26px; height: 26px; cursor: nwse-resize;
    background: linear-gradient(135deg, transparent 50%, rgba(0, 0, 0, 0.35) 50% 58%, transparent 58% 70%, rgba(0, 0, 0, 0.35) 70% 78%, transparent 78%);
  }
  .empty { padding: 10px; display: grid; gap: 8px; }
  .empty p { margin: 0; color: #666; }
  .choose { display: inline-flex; align-items: center; justify-content: center; gap: 6px; min-height: 40px; border-radius: 10px; border: 0; background: #2d821f; color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; max-height: 210px; overflow-y: auto; }
  .grid button { padding: 0; border: 1px solid #ddd; border-radius: 8px; overflow: hidden; background: #fafafa; aspect-ratio: 1; cursor: pointer; }
  .grid img { width: 100%; height: 100%; object-fit: cover; }
</style>
