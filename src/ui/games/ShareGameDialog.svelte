<script lang="ts">
  import { onDestroy } from 'svelte';
  import { GIF_H, GIF_W, VIDEO_H, VIDEO_W, slidesToGif, slidesToVideo, videoFormat, type Slide } from '../../games/share';
  import { canShareFile, saveFile, shareFile } from '../../lib/platform';
  import { timestampedName } from '../../lib/download';
  import { modal } from '../../lib/modal';
  import { t } from '../../lib/i18n/t.svelte';

  /**
   * Partager la partie en vidéo (Instagram, TikTok…) ou en GIF animé.
   * `build` fabrique les diapositives à la taille demandée.
   */
  let { build, baseName, onclose }: {
    build: (o: { names: boolean; W: number; H: number; loops: number }) => Promise<Slide[]>;
    baseName: string;
    onclose: () => void;
  } = $props();

  const fmt = videoFormat();
  let kind = $state<'video' | 'gif'>(fmt ? 'video' : 'gif');
  let names = $state(true);
  let busy = $state(false);
  let progress = $state(0);
  let error = $state<string | null>(null);
  let result = $state.raw<{ blob: Blob; name: string; url: string } | null>(null);
  const shareable = $derived(result ? canShareFile(new File([result.blob], result.name, { type: result.blob.type })) : false);

  async function make() {
    busy = true;
    error = null;
    progress = 0;
    try {
      if (kind === 'video') {
        const slides = await build({ names, W: VIDEO_W, H: VIDEO_H, loops: 3 });
        const v = await slidesToVideo(slides, (p) => (progress = p));
        set(v.blob, timestampedName(baseName, `.${v.ext}`));
      } else {
        const slides = await build({ names, W: GIF_W, H: GIF_H, loops: 1 });
        set(await slidesToGif(slides), timestampedName(baseName, '.gif'));
      }
    } catch {
      error = t('gshare.error');
    }
    busy = false;
  }
  function set(blob: Blob, name: string) {
    if (result) URL.revokeObjectURL(result.url);
    result = { blob, name, url: URL.createObjectURL(blob) };
  }
  onDestroy(() => result && URL.revokeObjectURL(result.url));
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && !busy && onclose()}>
  <div class="dialog" role="dialog" aria-label={t('gshare.title')} use:modal={() => !busy && onclose()}>
    <h2>{t('gshare.title')}</h2>
    {#if result}
      {#if result.blob.type.startsWith('video/')}
        <!-- svelte-ignore a11y_media_has_caption -->
        <video src={result.url} controls autoplay muted loop playsinline></video>
      {:else}
        <img src={result.url} alt={t('gshare.gif')} />
      {/if}
      <div class="row">
        <button class="btn" onclick={() => (result = null)}>{t('gshare.again')}</button>
        <button class="btn" onclick={() => result && saveFile(result.blob, result.name)}>{t('gshare.save')}</button>
        {#if shareable}
          <button class="btn primary" onclick={() => result && shareFile(result.blob, result.name)}>{t('gshare.share')}</button>
        {/if}
      </div>
    {:else}
      <div class="kinds" role="radiogroup" aria-label={t('gshare.title')}>
        {#if fmt}
          <button role="radio" aria-checked={kind === 'video'} onclick={() => (kind = 'video')} disabled={busy}>
            <span aria-hidden="true">🎬</span><b>{t('gshare.video')}</b><small>{fmt.ext === 'mp4' ? t('gshare.videoHint') : t('gshare.webmHint')}</small>
          </button>
        {/if}
        <button role="radio" aria-checked={kind === 'gif'} onclick={() => (kind = 'gif')} disabled={busy}>
          <span aria-hidden="true">🎞️</span><b>{t('gshare.gif')}</b><small>{t('gshare.gifHint')}</small>
        </button>
      </div>
      <label class="opt"><input type="checkbox" bind:checked={names} disabled={busy} /> {t('gshare.names')}</label>
      {#if busy}
        <progress max="1" value={kind === 'video' ? progress : undefined}></progress>
        <p class="muted">{kind === 'video' ? t('gshare.recording') : t('gshare.making')}</p>
      {/if}
      {#if error}<p class="error">{error}</p>{/if}
      <div class="row">
        <button class="btn" onclick={onclose} disabled={busy}>{t('acc.cancel')}</button>
        <button class="btn primary" onclick={make} disabled={busy}>{t('gshare.make')}</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.45); display: grid; place-items: center; padding: 12px; }
  .dialog { background: var(--bg); border-radius: 20px; padding: 16px; width: min(460px, 100%); max-height: 100%; overflow: auto; display: grid; gap: 12px; }
  h2 { margin: 0; }
  .kinds { display: grid; gap: 8px; }
  .kinds button {
    display: grid; grid-template-columns: auto 1fr; column-gap: 10px; align-items: center; text-align: left; font: inherit; cursor: pointer;
    padding: 10px 12px; border: 2px solid var(--line); border-radius: 14px; background: var(--surface); color: var(--ink);
  }
  .kinds button span { grid-row: span 2; font-size: 1.6rem; }
  .kinds small { color: var(--ink-soft); }
  .kinds [aria-checked='true'] { border-color: var(--green-bright); background: var(--green-soft); }
  .opt { display: flex; align-items: center; gap: 8px; cursor: pointer; }
  .opt input { width: 18px; height: 18px; }
  progress { width: 100%; }
  video, img { width: 100%; max-height: 60vh; object-fit: contain; border-radius: 12px; background: #000; }
  .row { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; }
  .btn { font: inherit; min-height: 44px; padding: 0 16px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); cursor: pointer; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .muted { color: var(--ink-soft); margin: 0; }
  .error { color: var(--danger, #c0392b); margin: 0; }
</style>
