<script lang="ts">
  import type { Editor } from '../../engine/editor';
  import { t } from '../../lib/i18n/t.svelte';
  import type { FileActions } from '../common/types';
  import { studio } from './studio.svelte';

  /** Fenêtres des options « atelier » (communes aux trois interfaces). */
  let { editor, files }: { editor: Editor; files: FileActions } = $props();

  const MAX_SIDE = 8192;
  const MAX_PIXELS = 4096 * 4096;
  const close = () => (studio.dialog = null);

  // --- Taille de la toile ---
  let width = $state(0);
  let height = $state(0);
  let keepRatio = $state(false);
  let anchor = $state({ x: 0.5, y: 0.5 });
  const ratio = $derived(editor.doc.width / editor.doc.height);
  $effect(() => {
    if (studio.dialog === 'canvasSize') {
      width = editor.doc.width;
      height = editor.doc.height;
      anchor = { x: 0.5, y: 0.5 };
    }
  });
  const sizeValid = $derived(width >= 16 && height >= 16 && width <= MAX_SIDE && height <= MAX_SIDE && width * height <= MAX_PIXELS);
  const shrinks = $derived(width < editor.doc.width || height < editor.doc.height);
  function setW(v: number) {
    width = v;
    if (keepRatio && v > 0) height = Math.round(v / ratio);
  }
  function setH(v: number) {
    height = v;
    if (keepRatio && v > 0) width = Math.round(v * ratio);
  }
  function applySize() {
    if (!sizeValid) return;
    editor.resizeCanvas(width, height, anchor);
    editor.fit();
    close();
  }

  // --- Bordure ---
  let borderSize = $state(6);
  let borderDone = $state<boolean | null>(null);
  $effect(() => {
    if (studio.dialog === 'border') borderDone = null;
  });
  function applyBorder() {
    borderDone = editor.addBorder(borderSize);
    if (borderDone) close();
  }

  // --- Time-lapse ---
  let frames = $state<number | null>(null);
  let exporting = $state(false);
  $effect(() => {
    if (studio.dialog === 'timelapse') {
      frames = null;
      files.timelapse?.count().then((n) => (frames = n));
    }
  });
  async function exportTimelapse() {
    exporting = true;
    try {
      await files.timelapse?.export();
      close();
    } finally {
      exporting = false;
    }
  }
  async function resetTimelapse() {
    if (!confirm(t('tl.resetConfirm'))) return;
    await files.timelapse?.reset();
    frames = 0;
  }
</script>

{#if studio.dialog}
  <div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && !exporting && close()}>
    {#if studio.dialog === 'canvasSize'}
      <div class="dialog" role="dialog" aria-label={t('cs.title')}>
        <h2>{t('cs.title')}</h2>
        <p class="note">{t('cs.current', { w: String(editor.doc.width), h: String(editor.doc.height) })}</p>
        <div class="size">
          <label>{t('newdoc.width')}<input type="number" min="16" max={MAX_SIDE} value={width} oninput={(e) => setW(+e.currentTarget.value)} /></label>
          <span>×</span>
          <label>{t('newdoc.height')}<input type="number" min="16" max={MAX_SIDE} value={height} oninput={(e) => setH(+e.currentTarget.value)} /></label>
        </div>
        <label class="check"><input type="checkbox" bind:checked={keepRatio} /> {t('cs.keepRatio')}</label>
        <div class="anchor-row">
          <span>{t('cs.anchor')}</span>
          <div class="anchor" role="radiogroup" aria-label={t('cs.anchor')}>
            {#each [0, 0.5, 1] as ay (ay)}
              {#each [0, 0.5, 1] as ax (ax)}
                <button role="radio" aria-checked={anchor.x === ax && anchor.y === ay} aria-label="{ax},{ay}" onclick={() => (anchor = { x: ax, y: ay })}></button>
              {/each}
            {/each}
          </div>
        </div>
        {#if !sizeValid}<p class="note warn">{t('newdoc.tooBig')}</p>{:else if shrinks}<p class="note warn">{t('cs.crop')}</p>{/if}
        <p class="note">{t('cs.history')}</p>
        <div class="actions">
          <button onclick={close}>{t('newdoc.cancel')}</button>
          <button class="primary" disabled={!sizeValid} onclick={applySize}>{t('cs.apply')}</button>
        </div>
      </div>
    {:else if studio.dialog === 'border'}
      <div class="dialog" role="dialog" aria-label={t('border.title')}>
        <h2>{t('border.title')}</h2>
        <p class="note">{t('border.text')}</p>
        <label class="range">
          <span>{t('border.size')} <b>{borderSize} px</b></span>
          <input type="range" min="1" max="60" bind:value={borderSize} />
        </label>
        <p class="color"><span class="swatch" style:background={editor.color}></span>{t('border.color')}</p>
        {#if borderDone === false}<p class="note warn">{t('border.empty')}</p>{/if}
        <div class="actions">
          <button onclick={close}>{t('newdoc.cancel')}</button>
          <button class="primary" onclick={applyBorder}>{t('border.apply')}</button>
        </div>
      </div>
    {:else if studio.dialog === 'timelapse'}
      <div class="dialog" role="dialog" aria-label={t('tl.title')}>
        <h2>{t('tl.title')}</h2>
        <p class="note">{t('tl.text')}</p>
        {#if !files.timelapse}
          <p class="note warn">{t('tl.unavailable')}</p>
        {:else if frames !== null}
          <p><b>{t('tl.frames', { n: String(frames) })}</b></p>
        {/if}
        <div class="actions">
          {#if files.timelapse && frames}<button class="left" onclick={resetTimelapse} disabled={exporting}>{t('tl.reset')}</button>{/if}
          <button onclick={close} disabled={exporting}>{t('newdoc.cancel')}</button>
          <button class="primary" disabled={!files.timelapse || !frames || exporting} onclick={exportTimelapse}>{exporting ? t('tl.exporting') : t('tl.export')}</button>
        </div>
      </div>
    {:else if studio.dialog === 'help'}
      <div class="dialog" role="dialog" aria-label={t('help.title')}>
        <h2>{t('help.title')}</h2>
        <dl>
          <dt>{t('m.gestures')}</dt><dd>{t('m.gesturesText')}</dd>
          <dt>{t('select.smart')}</dt><dd>{t('select.smartHint')}</dd>
          <dt>{t('layers.clip')}</dt><dd>{t('help.clip')}</dd>
          <dt>{t('layers.alphaLock')}</dt><dd>{t('help.alphaLock')}</dd>
          <dt>{t('ref.title')}</dt><dd>{t('help.reference')}</dd>
          <dt>{t('tl.title')}</dt><dd>{t('help.timelapse')}</dd>
          <dt>{t('view.flip')}</dt><dd>{t('help.flip')}</dd>
        </dl>
        <div class="actions"><button class="primary" onclick={close}>{t('m.close')}</button></div>
      </div>
    {/if}
  </div>
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.4); display: grid; place-items: center; padding: 16px; }
  .dialog { width: min(420px, 100%); max-height: 100%; overflow-y: auto; background: var(--surface); color: var(--ink); border-radius: 14px; padding: 16px; box-shadow: 0 12px 40px rgba(0, 0, 0, 0.3); display: grid; gap: 12px; }
  h2 { margin: 0; font-size: 1.1rem; }
  p { margin: 0; }
  button { font: inherit; color: inherit; border: 1px solid var(--line); background: var(--surface-2); border-radius: 10px; min-height: 40px; padding: 0 12px; cursor: pointer; }
  button:disabled { opacity: 0.4; cursor: default; }
  .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .size { display: flex; align-items: end; gap: 8px; }
  .size label { display: grid; gap: 4px; flex: 1; font-size: 0.85rem; color: var(--ink-soft); }
  input[type='number'] { font: inherit; color: var(--ink); background: var(--surface-2); border: 1px solid var(--line); border-radius: 10px; padding: 8px; min-width: 0; }
  .check { display: flex; align-items: center; gap: 8px; }
  .anchor-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .anchor { display: grid; grid-template-columns: repeat(3, 30px); gap: 4px; }
  .anchor button { min-height: 30px; padding: 0; border-radius: 6px; }
  .anchor [aria-checked='true'] { background: var(--accent); border-color: var(--accent); }
  .note { font-size: 0.85rem; color: var(--ink-soft); }
  .warn { color: var(--accent-text, var(--accent)); font-weight: 600; }
  .range { display: grid; gap: 6px; }
  .range input { width: 100%; accent-color: var(--accent); }
  .color { display: flex; align-items: center; gap: 8px; font-size: 0.9rem; }
  .swatch { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--line); }
  .actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
  .actions .left { margin-right: auto; }
  dl { margin: 0; display: grid; gap: 4px; }
  dt { font-weight: 800; margin-top: 6px; }
  dd { margin: 0; color: var(--ink-soft); font-size: 0.9rem; }
</style>
