<script lang="ts">
  import { onMount } from 'svelte';
  import type { ClassStudent } from '../../class/classroom';
  import type { Editor } from '../../engine/editor';
  import { exportImage } from '../../engine/project';
  import { saveClassDrawing } from '../../class/classSession';
  import { blobToBase64 } from '../../net/chunks';
  import { saveFile } from '../../lib/platform';
  import { appChrome } from '../../lib/appChrome.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import SimpleEditor from '../games/SimpleEditor.svelte';

  let { cls, editor, onleave }: { cls: ClassStudent; editor: Editor; onleave: () => void } = $props();
  let tick = $state(0);
  let now = $state(Date.now());

  onMount(() => {
    appChrome.fullscreen = true;
    const offs = [
      cls.subscribe(() => tick++),
      // Chaque trait (ou annulation) : vignette au prof et copie de secours dans l'onglet
      editor.subscribePixels(() => {
        cls.drawingChanged();
        clearTimeout(backup);
        backup = setTimeout(async () => saveClassDrawing(cls.room.code, await blobToBase64(await exportImage(editor.doc, 'png'))), 1500);
      }),
    ];
    let backup: ReturnType<typeof setTimeout> | undefined;
    const clock = setInterval(() => (now = Date.now()), 500);
    return () => {
      appChrome.fullscreen = false;
      clearInterval(clock);
      clearTimeout(backup);
      for (const off of offs) off();
    };
  });

  const v = $derived((void tick, void now, {
    state: cls.state,
    remaining: cls.remaining,
    teacherHere: cls.teacherHere,
    sending: cls.sending,
    sent: cls.state !== null && cls.sent > 0 && cls.sent === cls.state.collect && !cls.sending,
    status: cls.room.status,
  }));
  const phase = $derived(v.state?.phase ?? 'draw');
  const clock = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  async function keep() {
    const day = new Date().toISOString().slice(0, 10);
    await saveFile(await exportImage(editor.doc, 'png'), `dessin-${day}.png`);
  }
</script>

<section class="student">
  <header>
    <div class="consigne">
      <span class="me">{cls.room.me.nickname}</span>
      {#if v.state?.prompt}<strong>{v.state.prompt}</strong>{:else}<span class="muted">{t('class.freeDraw')}</span>{/if}
    </div>
    {#if v.remaining !== null && phase === 'draw'}<b class="clock" class:low={v.remaining < 30_000} role="timer">{clock(v.remaining)}</b>{/if}
    {#if v.sending}<span class="pill">{t('class.sending')}</span>{:else if v.sent}<span class="pill ok">{t('class.sent')}</span>{/if}
    <button class="btn" onclick={keep} title={t('class.keepHint')}>{t('class.keep')}</button>
  </header>

  {#if v.status === 'reconnecting'}<p class="banner" role="status">{t('shared.reconnecting')}</p>
  {:else if !v.teacherHere && phase !== 'done'}<p class="banner" role="status">{t('class.teacherAway')}</p>{/if}

  <div class="board">
    <SimpleEditor {editor} />
    {#if v.state?.spotlight}
      <div class="overlay spot" role="dialog" aria-label={t('class.spotlightOn')}>
        <img src="data:image/jpeg;base64,{v.state.spotlight.img}" alt="" />
        <p>{v.state.spotlight.id === cls.room.me.id ? t('class.spotlightMine') : v.state.spotlight.name ?? t('class.spotlightAnon')}</p>
      </div>
    {:else if phase === 'pause'}
      <div class="overlay" role="status"><p class="big">⏸</p><p>{t('class.paused')}</p></div>
    {:else if phase === 'done'}
      <div class="overlay" role="status">
        <p class="big">🎨</p><p>{t('class.over')}</p>
        <div class="row"><button class="btn primary" onclick={keep}>{t('class.keep')}</button><button class="btn" onclick={onleave}>{t('class.leave')}</button></div>
      </div>
    {/if}
  </div>
</section>

<style>
  .student { position: fixed; inset: 0; display: flex; flex-direction: column; gap: 8px; padding: max(8px, env(safe-area-inset-top)) 10px max(8px, env(safe-area-inset-bottom)); background: var(--bg); }
  header { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .consigne { flex: 1; min-width: 0; display: flex; gap: 10px; align-items: baseline; flex-wrap: wrap; }
  .consigne strong { font-size: 1.15rem; }
  .me { font-size: 0.85rem; padding: 2px 8px; border-radius: 999px; background: var(--surface-2); border: 1px solid var(--line); }
  .muted { color: var(--ink-soft); }
  .clock { font-variant-numeric: tabular-nums; font-size: 1.3rem; }
  .clock.low { color: var(--accent); }
  .pill { font-size: 0.85rem; padding: 4px 10px; border-radius: 999px; background: var(--surface-2); }
  .pill.ok { background: #d8f3e6; color: #19613f; }
  .banner { margin: 0; padding: 6px 12px; border-radius: 10px; background: #fff3cd; color: #6b5200; }
  .board { position: relative; flex: 1; min-height: 0; }
  .overlay { position: absolute; inset: 0; z-index: 5; border-radius: 14px; background: color-mix(in srgb, var(--surface) 92%, transparent); display: grid; place-content: center; justify-items: center; gap: 10px; text-align: center; padding: 20px; font-size: 1.2rem; }
  .overlay p { margin: 0; }
  .big { font-size: 3rem; }
  .spot img { max-width: min(90vw, 900px); max-height: 65vh; background: #fff; border-radius: 12px; box-shadow: var(--shadow); }
  .spot p { font-weight: 700; }
  .row { display: flex; gap: 8px; flex-wrap: wrap; justify-content: center; }
  .btn { font: inherit; min-height: 44px; padding: 0 14px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); cursor: pointer; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
</style>
