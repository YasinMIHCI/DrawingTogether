<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { CLASS_MAX_STUDENTS, type ClassTeacher, drawingFileName } from '../../class/classroom';
  import { base64ToBlob } from '../../net/chunks';
  import { createZip } from '../../lib/zip';
  import { appBase, saveFile } from '../../lib/platform';
  import { ask, showCopy } from '../../lib/dialog.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import QrCode from '../room/QrCode.svelte';

  let { cls, onend }: { cls: ClassTeacher; onend: () => void } = $props();
  let tick = $state(0);
  onMount(() => cls.subscribe(() => tick++));

  const v = $derived((void tick, {
    students: cls.students,
    state: cls.state,
    remaining: cls.remaining,
    locked: cls.room.state.settings.locked,
    reconnecting: cls.room.status === 'reconnecting',
    thumbs: cls.thumbs,
    got: cls.drawings.size,
  }));
  const link = $derived(`${appBase()}#/class/${cls.room.code}`);
  let prompt = $state(untrack(() => cls.state.prompt));
  let showNames = $state(true);
  let copied = $state(false);
  let big = $state(false);

  const clock = (ms: number) => {
    const s = Math.ceil(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  const img = (b64: string) => `data:image/jpeg;base64,${b64}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 2000);
    } catch {
      await showCopy(t('shared.copyManual'), link);
    }
  }

  async function download() {
    const enc = new TextEncoder();
    const entries = await Promise.all(v.students.map(async (p, i) => {
      const d = cls.drawings.get(p.id);
      return d ? { name: drawingFileName(i, p.nickname), data: new Uint8Array(await base64ToBlob(d).arrayBuffer()) } : null;
    }));
    const files = entries.filter((e) => e !== null);
    const day = new Date().toISOString().slice(0, 10);
    if (v.state.prompt) files.push({ name: 'consigne.txt', data: enc.encode(v.state.prompt) });
    await saveFile(createZip(files), `classe-${day}-${cls.room.code}.zip`);
  }

  async function kick(id: string, name: string) {
    if (await ask(t('class.kickAsk', { name }), { ok: t('class.kick'), danger: true })) cls.kick(id);
  }

  async function end() {
    const missing = v.got === 0 && v.students.length > 0;
    if (await ask(t(missing ? 'class.endAskNothing' : 'class.endAsk'), { ok: t('class.end'), danger: true })) {
      cls.setPhase('done');
      setTimeout(onend, 600);
    }
  }
</script>

<section class="teacher">
  {#if v.reconnecting}<p class="banner" role="status">{t('shared.reconnecting')}</p>{/if}

  <header class="card invite">
    <div class="who">
      <p class="label">{t('class.codeLabel')}</p>
      <p class="code">{cls.room.code}</p>
      <p class="muted">{t('class.inviteHint')}</p>
      <div class="row">
        <button class="btn" onclick={copy}>{copied ? t('shared.copied') : t('shared.copyLink')}</button>
        <button class="btn" aria-pressed={big} onclick={() => (big = !big)}>{t('class.showBoard')}</button>
        <button class="btn" aria-pressed={v.locked} onclick={() => cls.room.setLocked(!v.locked)}>{v.locked ? t('class.unlock') : t('class.lock')}</button>
      </div>
    </div>
    <QrCode text={link} size={150} />
  </header>

  <div class="card controls">
    <form class="row" onsubmit={(e) => { e.preventDefault(); cls.setPrompt(prompt); }}>
      <label class="grow"><span class="label">{t('class.prompt')}</span>
        <input type="text" bind:value={prompt} maxlength="200" placeholder={t('class.promptPlaceholder')} /></label>
      <button class="btn primary" disabled={prompt.trim() === v.state.prompt}>{t('class.sendPrompt')}</button>
    </form>
    <div class="row">
      <span class="label">{t('class.timer')}</span>
      {#each [3, 5, 10, 15, 20] as m (m)}<button class="btn small" onclick={() => cls.startTimer(m)}>{m} min</button>{/each}
      {#if v.remaining !== null}
        <b class="clock" role="timer">{clock(v.remaining)}</b>
        <button class="btn small" onclick={() => cls.startTimer(null)}>{t('class.noTimer')}</button>
      {/if}
    </div>
    <div class="row">
      {#if v.state.phase === 'draw'}
        <button class="btn" onclick={() => cls.setPhase('pause')}>⏸ {t('class.pause')}</button>
      {:else}
        <button class="btn primary" onclick={() => cls.setPhase('draw')}>▶ {t('class.resume')}</button>
      {/if}
      <button class="btn" onclick={() => cls.collect()}>{t('class.collect')}</button>
      {#if v.state.collect > 0}
        <span class="muted">{t('class.collected', { n: String(v.got), total: String(v.students.length) })}</span>
        <button class="btn primary" disabled={v.got === 0} onclick={download}>{t('class.download')}</button>
      {/if}
      <span class="grow"></span>
      <button class="btn danger" onclick={end}>{t('class.end')}</button>
    </div>
  </div>

  {#if v.state.spotlight}
    <div class="card spot">
      <img src={img(v.state.spotlight.img)} alt="" />
      <p>{t('class.spotlightOn')}{v.state.spotlight.name ? ` — ${v.state.spotlight.name}` : ''}</p>
      <button class="btn" onclick={() => cls.spotlight(null, false)}>{t('class.spotlightStop')}</button>
    </div>
  {/if}

  <div class="card">
    <div class="row">
      <h2>{t('class.students')} <span class="muted">{v.students.length} / {CLASS_MAX_STUDENTS}</span></h2>
      <span class="grow"></span>
      <label class="check"><input type="checkbox" bind:checked={showNames} /> {t('class.showNames')}</label>
    </div>
    {#if v.students.length === 0}
      <p class="muted empty">{t('class.waiting')}</p>
    {:else}
      <ul class="grid">
        {#each v.students as p (p.id)}
          {@const th = v.thumbs.get(p.id)}
          <li class:got={cls.drawings.has(p.id)}>
            <div class="thumb">{#if th}<img src={img(th)} alt={t('class.drawingOf', { name: p.nickname })} />{/if}</div>
            <div class="name"><span>{p.nickname}</span>{#if cls.drawings.has(p.id)}<span class="ok" title={t('class.received')}>✓</span>{/if}</div>
            <div class="acts">
              <button class="btn small" disabled={!th} onclick={() => cls.spotlight(p.id, showNames)}>{t('class.spotlight')}</button>
              <button class="btn small" onclick={() => kick(p.id, p.nickname)} aria-label={t('class.kickName', { name: p.nickname })}>✕</button>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</section>

{#if big}
  <button class="board" onclick={() => (big = false)} aria-label={t('d.close')}>
    <span class="label">{t('class.boardJoin', { url: appBase().replace(/^https?:\/\//, '') + '#/class' })}</span>
    <span class="bigcode">{cls.room.code}</span>
    <QrCode text={link} size={260} />
  </button>
{/if}

<style>
  .teacher { display: grid; gap: 14px; }
  .banner { margin: 0; padding: 8px 12px; border-radius: 10px; background: #fff3cd; color: #6b5200; }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px; box-shadow: var(--shadow); display: grid; gap: 10px; }
  .invite { grid-template-columns: minmax(0, 1fr) auto; align-items: center; }
  @media (max-width: 560px) { .invite { grid-template-columns: minmax(0, 1fr); } }
  .label { margin: 0; font-size: 0.85rem; font-weight: 600; color: var(--ink-soft); }
  .code { margin: 0; font-size: 2.4rem; font-weight: 800; letter-spacing: 0.18em; }
  .muted { margin: 0; color: var(--ink-soft); }
  .row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
  .grow { flex: 1; min-width: 0; }
  label.grow { display: grid; gap: 4px; min-width: 200px; }
  h2 { margin: 0; font-size: 1.1rem; }
  input[type='text'] { font: inherit; color: var(--ink); padding: 10px 12px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface-2); min-width: 0; }
  .btn { font: inherit; min-height: 44px; padding: 0 14px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); cursor: pointer; }
  .btn.small { min-height: 36px; padding: 0 10px; font-size: 0.9rem; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .btn.danger { color: #b3261e; border-color: #e7b4ae; }
  .btn[aria-pressed='true'] { border-color: var(--accent); color: var(--accent); }
  .btn:disabled { opacity: 0.5; cursor: default; }
  .clock { font-variant-numeric: tabular-nums; font-size: 1.2rem; }
  .check { display: flex; gap: 6px; align-items: center; }
  .empty { text-align: center; padding: 24px 0; }
  .grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 10px; }
  .grid li { border: 2px solid var(--line); border-radius: 12px; padding: 6px; display: grid; gap: 6px; background: var(--surface-2); }
  .grid li.got { border-color: var(--teal); }
  .thumb { aspect-ratio: 4 / 3; background: #fff; border-radius: 8px; overflow: hidden; }
  .thumb img { width: 100%; height: 100%; object-fit: contain; display: block; }
  .name { display: flex; justify-content: space-between; gap: 4px; font-weight: 600; overflow: hidden; }
  .name span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ok { color: var(--teal); }
  .acts { display: flex; gap: 6px; }
  .acts .btn:first-child { flex: 1; }
  .spot { grid-template-columns: 160px minmax(0, 1fr) auto; align-items: center; }
  .spot img { width: 160px; aspect-ratio: 4 / 3; object-fit: contain; background: #fff; border-radius: 8px; }
  .spot p { margin: 0; font-weight: 600; }
  .board { position: fixed; inset: 0; z-index: 50; border: 0; background: var(--surface); color: var(--ink); display: grid; place-content: center; justify-items: center; gap: 18px; cursor: pointer; font: inherit; }
  .board .label { font-size: 1.4rem; }
  .bigcode { font-size: clamp(3rem, 14vw, 9rem); font-weight: 800; letter-spacing: 0.15em; }
</style>
