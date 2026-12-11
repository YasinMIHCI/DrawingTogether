<script lang="ts">
  import { postImage, postMedia } from '../../social/api';
  import { t } from '../../lib/i18n/t.svelte';

  /** Vidéo publiée : son aperçu d'abord, la vidéo n'est chargée que si on appuie sur « Lire ». */
  let { poster, video, alt = '', width, height }: { poster: string; video: string; alt?: string; width: number; height: number } = $props();
  let posterUrl = $state<string | null>(null);
  let src = $state<string | null>(null);
  let failed = $state(false);
  let loading = $state(false);
  $effect(() => {
    postImage(poster).then((u) => (posterUrl = u)).catch(() => {});
  });

  async function play() {
    loading = true;
    try {
      src = await postMedia(video);
    } catch {
      failed = true;
    }
    loading = false;
  }
</script>

<div class="frame" style:aspect-ratio="{width} / {height}">
  {#if src && !failed}
    <!-- svelte-ignore a11y_media_has_caption -->
    <video {src} poster={posterUrl ?? undefined} controls autoplay playsinline onerror={() => (failed = true)}></video>
  {:else}
    {#if posterUrl}<img src={posterUrl} {alt} />{/if}
    {#if failed}
      <p class="err">{t('feed.video.error')}</p>
    {:else}
      <button class="play" onclick={play} disabled={loading} aria-label={t('feed.video.play')} title={t('feed.video.play')}>
        <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor" /></svg>
      </button>
    {/if}
  {/if}
</div>

<style>
  .frame { position: relative; width: 100%; max-height: 70vh; background: #000; border-radius: 10px; overflow: hidden; display: grid; place-items: center; }
  img, video { width: 100%; height: 100%; object-fit: contain; display: block; grid-area: 1 / 1; }
  .play {
    grid-area: 1 / 1; width: 64px; height: 64px; border-radius: 50%; border: 0; cursor: pointer;
    background: rgba(0, 0, 0, 0.6); color: #fff; display: grid; place-items: center; box-shadow: 0 2px 12px rgba(0, 0, 0, 0.35);
  }
  .play:hover { background: rgba(0, 0, 0, 0.75); }
  .play:disabled { opacity: 0.6; cursor: progress; }
  .err { grid-area: 1 / 1; align-self: end; margin: 0 0 10px; padding: 6px 12px; border-radius: 10px; background: rgba(0, 0, 0, 0.7); color: #fff; font-size: 0.9rem; }
</style>
