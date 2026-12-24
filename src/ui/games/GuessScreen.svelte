<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { ranking, type GuessGame, type GuessLine } from '../../games/guess';
  import { hints, pattern } from '../../games/words';
  import { ask } from '../../lib/ask.svelte';
  import { appChrome } from '../../lib/appChrome.svelte';
  import { play } from '../../lib/sound';
  import { recordFound, recordGame } from '../../lib/progress.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import PlayerAvatar from '../../components/PlayerAvatar.svelte';
  import type { Expression } from '../../bouille/render';
  import GuessCanvas from './GuessCanvas.svelte';
  import Timer from './Timer.svelte';

  /** « Devine en direct » : la toile, le mot (ou ses cases), les joueurs avec leurs points, et le fil des propositions. */
  let { game, tick, onleave }: { game: GuessGame; tick: number; onleave: () => void } = $props();

  // Plein écran, et hauteur réelle quand le clavier du téléphone est ouvert (sinon le champ passe dessous)
  let view = $state({ h: 0, top: 0 });
  onMount(() => {
    appChrome.fullscreen = true;
    const vv = window.visualViewport;
    const fit = () => (view = { h: vv?.height ?? window.innerHeight, top: vv?.offsetTop ?? 0 });
    fit();
    vv?.addEventListener('resize', fit);
    vv?.addEventListener('scroll', fit);
    const id = setInterval(() => (now = Date.now()), 500);
    return () => {
      appChrome.fullscreen = false;
      clearInterval(id);
      vv?.removeEventListener('resize', fit);
      vv?.removeEventListener('scroll', fit);
    };
  });
  let now = $state(Date.now());

  const s = $derived.by(() => {
    void tick;
    const st = game.state!;
    const peers = game.room.peers;
    return {
      ...st, key: `${st.id}-${st.turn}`, mine: st.drawer === game.me, found: !!game.mine?.found, host: game.room.isHost, deadline: game.deadline,
      name: st.players.find((p) => p.id === st.drawer)?.nickname ?? '?', lines: game.lines, choices: game.choices, clear: game.word,
      people: ranking(st.players).map((p) => ({ ...p, here: peers.some((q) => q.id === p.id), peer: peers.find((q) => q.id === p.id) })),
    };
  });
  const cells = $derived((void now, s.phase === 'draw' && !s.mine && !s.found ? pattern(s.clear, hints(s.clear, game.elapsed(now)), s.seed) : null));
  const letters = $derived(cells ? s.clear.replace(/[^\p{L}\p{N}]/gu, '').length : 0);
  const total = $derived(s.phase === 'draw' ? s.drawMs : s.phase === 'choose' ? 15000 : 0);

  let guess = $state('');
  let shake = $state(0);
  let input = $state<HTMLInputElement>();
  function send() {
    const r = game.guess(guess);
    if (!r) return;
    guess = '';
    if (r === 'ok') {
      play('start');
      recordFound();
    } else shake++;
    input?.focus({ preventScroll: true });
  }

  // Sons, souvenirs des dessins, fin de partie comptée une fois
  let picture: (() => string) | null = null;
  let album = $state<{ word: string; name: string; src: string }[]>([]);
  let lastStep = '';
  $effect(() => {
    const step = `${s.key}-${s.phase}`;
    if (step === lastStep) return;
    const first = !lastStep;
    lastStep = step;
    untrack(() => {
      if (s.phase === 'choose' && s.turn === 1) album = [];
      if (s.phase === 'choose' && s.mine) play('join');
      if (s.phase === 'draw' && !first) play('pop');
      if (s.phase === 'reveal') {
        play('end');
        if (s.clear && picture) album.push({ word: s.clear, name: s.name, src: picture() });
      }
      if (s.phase === 'end' && !first && game.mine) recordGame(s.people.some((p) => p.id === game.me && p.rank === 1 && p.score > 0));
    });
  });

  // Le fil suit le dernier message
  let feed = $state<HTMLElement>();
  $effect(() => {
    void s.lines;
    if (feed) feed.scrollTop = feed.scrollHeight;
  });
  const say = (l: GuessLine) => (l.kind === 'found' ? t('guess.found', { name: l.name }) : l.kind === 'close' && !l.text ? t('guess.heClose', { name: l.name }) : l.text);
  const mood = (p: { id: string; found: boolean; here: boolean; rank: number }): Expression =>
    !p.here ? 'sad' : s.phase === 'end' ? (p.rank === 1 ? 'happy' : 'neutral') : p.found ? 'happy' : 'neutral';
  async function leave() {
    if (s.phase === 'end' || (await ask(t('guess.leaveConfirm'), 'shared.leave', true))) onleave();
  }
</script>

{#snippet person(p: (typeof s.people)[number], size: number)}
  <PlayerAvatar avatar={p.avatar} url={p.peer?.avatarUrl} bouille={p.peer?.bouille} {size} expr={mood(p)} />
{/snippet}

<section class="guess" class:drawing={s.mine && s.phase === 'draw'} style:height={view.h ? `${view.h}px` : '100%'} style:top="{view.top}px">
  {#if s.phase === 'end'}
    <div class="end">
      <h2>{t('guess.end')}</h2>
      <ol class="podium">
        {#each s.people.slice(0, 3) as p, i (p.id)}
          <li class="p{i + 1} r{p.rank}">
            {@render person(p, p.rank === 1 ? 92 : 72)}
            <b>{p.nickname}</b>
            <span class="step"><i>{p.rank}</i>{t('guess.points', { n: String(p.score) })}</span>
          </li>
        {/each}
      </ol>
      {#if s.people.length > 3}
        <ol class="rest" start="4">
          {#each s.people.slice(3) as p (p.id)}<li><i>{p.rank}</i>{@render person(p, 34)}<b>{p.nickname}</b><span>{t('guess.points', { n: String(p.score) })}</span></li>{/each}
        </ol>
      {/if}
      {#if album.length}
        <h3>{t('guess.drawings')}</h3>
        <ul class="album">
          {#each album as a, i (i)}<li><img src={a.src} alt={a.word} /><b>{a.word}</b><small>{a.name}</small></li>{/each}
        </ul>
      {/if}
      <div class="row">
        <button class="btn" onclick={leave}>{t('shared.leave')}</button>
        {#if s.host}<button class="btn primary" onclick={() => game.stop()}>{t('games.backToLobby')}</button>
        {:else}<p class="soft">{t('guess.waitHost')}</p>{/if}
      </div>
    </div>
  {:else}
    <header>
      <button class="btn quit" onclick={leave} aria-label={t('shared.leave')} title={t('shared.leave')}>×</button>
      <div class="word">
        <small>{t('games.round', { r: String(s.turn), n: String(s.total) })}{#if cells}&nbsp;· {t('guess.nLetters', { n: String(letters) })}{:else if s.phase === 'draw' && s.mine}<span class="wide">&nbsp;· {t('guess.draw')}</span>{:else if s.phase === 'reveal'}&nbsp;· {t('guess.wordWas')}{/if}</small>
        {#if s.phase === 'draw'}
          {#if cells}
            <span class="cells" role="img" aria-label={t('guess.letters', { n: String(letters) })}>
              {#each cells as c, i (i)}<i class:gap={c === ' '} class:open={c !== '_'}>{c === '_' ? '' : c}</i>{/each}
            </span>
          {:else}<strong>{s.clear}</strong>{/if}
        {:else}<strong>{s.phase === 'choose' ? (s.mine ? t('guess.choose') : t('guess.choosing', { name: s.name })) : s.clear || '…'}</strong>{/if}
      </div>
      {#if total}{#key `${s.key}-${s.phase}`}<Timer deadline={s.deadline} {total} />{/key}{/if}
      {#if s.phase === 'draw' && s.mine}<button class="btn" onclick={() => game.skip()}>{t('guess.skip')}</button>
      {:else if s.host && s.phase !== 'choose'}<button class="btn" onclick={() => game.next()}>{t('games.next')}</button>{/if}
    </header>

    <ul class="people" aria-label={t('shared.players')}>
      {#each s.people as p (p.id)}
        <li class:found={p.found} class:pen={p.id === s.drawer} class:away={!p.here}>
          <span class="av">{@render person(p, 34)}{#if p.id === s.drawer}<i title={t('guess.draw')}>✏️</i>{:else if p.found}<i class="ok" title={t('guess.gotIt')}>✓</i>{/if}</span>
          <span class="who"><b>{p.nickname}</b><small>{p.score}{#if p.gain && s.phase !== 'choose'}<em>+{p.gain}</em>{/if}</small></span>
        </li>
      {/each}
    </ul>

    <div class="stage">
      {#if s.phase !== 'choose'}
        {#key s.key}{#if s.clear}<GuessCanvas room={game.room} turnKey={s.key} drawer={s.drawer} onpicture={(f) => (picture = f)} />{/if}{/key}
      {/if}
      {#if s.phase === 'choose'}
        <div class="over">
          {#if s.mine}
            <h2>{t('guess.choose')}</h2>
            <div class="choices">
              {#each s.choices as w, i (w)}<button onclick={() => game.pick(i)}><small>{t(`guess.level${i + 1}` as Key)}</small>{w}</button>{/each}
            </div>
          {:else}
            {#each s.people.filter((p) => p.id === s.drawer) as p (p.id)}{@render person(p, 96)}{/each}
            <h2>{t('guess.choosing', { name: s.name })}</h2>
            <p class="soft">{t('guess.ready')}</p>
          {/if}
        </div>
      {:else if s.phase === 'reveal'}
        <p class="why" role="status">{#if s.clear}<span class="sr-only">{t('guess.wordWas')} {s.clear}. </span>{/if}{t(`guess.why.${s.why ?? 'time'}` as Key, { name: s.name })}{#if game.mine?.gain}<b>+{game.mine.gain}</b>{/if}</p>
      {/if}
    </div>

    <div class="talk">
      <div class="feed" bind:this={feed} role="log" aria-live="polite">
        {#each s.lines as l, i (l.at + '-' + i)}
          <p class={l.kind}>{#if l.kind !== 'found' && l.text}<b>{l.name}</b>{/if} {say(l)}{#if l.kind === 'close' && l.text}<em>{t('guess.close')}</em>{/if}</p>
        {:else}
          <p class="soft">{s.mine ? t('guess.hintDraw') : t('guess.hintGuess')}</p>
        {/each}
      </div>
      {#if !s.mine}
        {#if s.found && s.phase === 'draw'}
          <p class="gotit">🎉 {t('guess.gotIt')}</p>
        {:else}
          {#key shake}
            <form class:shake={shake > 0} onsubmit={(e) => { e.preventDefault(); send(); }}>
              <!-- svelte-ignore a11y_autofocus -->
              <input bind:this={input} bind:value={guess} maxlength="60" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="send"
                disabled={s.phase !== 'draw'} placeholder={t('guess.placeholder')} aria-label={t('guess.placeholder')} autofocus={shake > 0} />
              <button class="btn primary" disabled={s.phase !== 'draw' || !guess.trim()}>{t('guess.send')}</button>
            </form>
          {/key}
        {/if}
      {/if}
    </div>
  {/if}
</section>

<style>
  .guess {
    position: fixed; left: 0; right: 0; display: grid; gap: 8px 10px; padding: max(8px, env(safe-area-inset-top)) 8px max(8px, env(safe-area-inset-bottom)); background: var(--bg);
    grid-template: 'head head' auto 'people stage' minmax(0, 1fr) 'people talk' auto / 200px minmax(0, 1fr);
  }
  header { grid-area: head; display: flex; align-items: center; gap: 10px; min-width: 0; }
  header :global(.timer) { width: 180px; min-width: 84px; flex: none; }
  .word { flex: 1; min-width: 0; display: grid; justify-items: center; gap: 2px; text-align: center; }
  .word small { color: var(--ink-soft); font-weight: 700; font-size: 0.8rem; }
  .word strong { font: 800 1.35rem/1.15 var(--font-title); color: var(--accent-text); overflow-wrap: anywhere; }
  .cells { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px; }
  .cells i { width: 0.95em; height: 1.35em; display: grid; place-items: center; border-bottom: 3px solid var(--ink); font: 800 1.35rem/1 var(--font-title); text-transform: uppercase; }
  .cells .open { color: var(--accent-text); }
  .cells .gap { border: 0; width: 0.5em; }

  .btn { font: inherit; font-weight: 700; min-height: 42px; padding: 0 14px; border-radius: 12px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); cursor: pointer; flex: none; }
  .btn.primary { background: var(--accent); border-color: var(--outline); color: var(--accent-ink); box-shadow: 0 2px 0 var(--outline); }
  .btn:disabled { background: var(--surface-2); border-color: var(--line); color: var(--ink-soft); box-shadow: none; cursor: default; }
  .quit { width: 42px; padding: 0; font-size: 1.4rem; }
  .soft { margin: 0; color: var(--ink-soft); }

  .people { grid-area: people; list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; overflow: auto; min-width: 0; }
  .people li { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border-radius: 14px; border: 2px solid var(--line); background: var(--surface); min-width: 0; }
  .people .found { background: var(--green-soft); border-color: var(--green-bright); }
  .people .pen { border-color: var(--sun); }
  .people .away { opacity: 0.5; }
  .av { position: relative; flex: none; }
  .av i { position: absolute; right: -6px; bottom: -4px; font-style: normal; font-size: 0.85rem; }
  .av .ok { display: grid; place-items: center; width: 17px; height: 17px; border-radius: 50%; background: var(--accent); color: var(--accent-ink); font-size: 0.7rem; font-weight: 800; }
  .who { display: grid; min-width: 0; line-height: 1.2; }
  .who b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 0.92rem; }
  .who small { font-variant-numeric: tabular-nums; color: var(--ink-soft); font-weight: 700; }
  .who em { font-style: normal; color: var(--accent-text); margin-left: 6px; }

  .stage { grid-area: stage; position: relative; min-height: 0; min-width: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr); }
  .over { position: absolute; inset: 0; display: grid; align-content: center; justify-items: center; gap: 12px; padding: 16px; text-align: center; border-radius: 14px; background: var(--surface); border: 2px solid var(--line); overflow: auto; }
  .over h2 { margin: 0; font-size: 1.3rem; }
  .over p { margin: 0; font-weight: 700; }
  .why { position: absolute; left: 50%; bottom: 12px; transform: translateX(-50%); margin: 0; width: max-content; max-width: calc(100% - 16px); display: flex; align-items: center; gap: 12px; padding: 10px 18px; border-radius: 16px; background: var(--surface); border: 2.5px solid var(--outline); box-shadow: 0 4px 0 var(--outline); font: 800 1.15rem/1.2 var(--font-title); text-align: center; animation: up 0.25s ease-out; }
  .why b { font-size: 1.5rem; color: var(--accent-text); }
  @keyframes up { from { opacity: 0; transform: translate(-50%, 14px); } }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .choices { display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; }
  .choices button { display: grid; gap: 2px; min-width: 150px; min-height: 68px; padding: 10px 18px; font: 800 1.15rem/1.2 var(--font-title); color: var(--ink); background: var(--surface-2); border: 2.5px solid var(--outline); border-radius: 16px; box-shadow: 0 3px 0 var(--outline); cursor: pointer; }
  .choices button:hover { background: var(--green-soft); }
  .choices small { font: 700 0.78rem/1.2 system-ui, sans-serif; color: var(--ink-soft); }

  .talk { grid-area: talk; display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; min-width: 0; }
  .feed { height: 92px; overflow-y: auto; display: grid; align-content: start; gap: 2px; padding: 8px 12px; border-radius: 14px; background: var(--surface); border: 2px solid var(--line); font-size: 0.95rem; }
  .feed p { margin: 0; overflow-wrap: anywhere; }
  .feed .found { color: var(--accent-text); font-weight: 800; }
  .feed .close em { font-style: normal; font-weight: 800; color: var(--blue-text); margin-left: 8px; }
  form { display: flex; gap: 8px; }
  form input { flex: 1; min-width: 0; font: inherit; font-size: 1.05rem; color: var(--ink); min-height: 46px; padding: 0 14px; border: 2px solid var(--line); border-radius: 14px; background: var(--surface); }
  .shake { animation: shake 0.28s ease-in-out; }
  @keyframes shake { 25% { transform: translateX(-5px); } 75% { transform: translateX(5px); } }
  .gotit { margin: 0; min-height: 46px; display: grid; place-items: center; border-radius: 14px; background: var(--green-soft); color: var(--accent-text); font-weight: 800; }

  /* Téléphone : joueurs en bandeau, toile dessous */
  @media (max-width: 700px) {
    .guess { grid-template: 'head' auto 'people' auto 'stage' minmax(0, 1fr) 'talk' auto / minmax(0, 1fr); gap: 6px; }
    header { gap: 6px; }
    header :global(.timer) { width: 74px; min-width: 0; }
    .word strong { font-size: 1.15rem; }
    .cells i { font-size: 1.1rem; }
    .people { flex-direction: row; overflow-x: auto; scrollbar-width: none; }
    .people li { flex: 0 0 auto; max-width: 128px; padding: 4px 8px 4px 5px; }
    .feed { height: 74px; }
    .drawing .feed { height: 46px; }
    .wide { display: none; }
    .cells { gap: 3px; }
  }
  /* Clavier ouvert ou téléphone couché : la place va à la toile */
  @media (max-height: 480px) { .feed { height: 40px; } }

  .end { grid-area: 1 / 1 / -1 / -1; overflow: auto; display: grid; grid-template-columns: minmax(0, 1fr); align-content: start; justify-items: center; gap: 16px; padding: 16px 8px 24px; }
  .end h2, .end h3 { margin: 0; }
  .end h2 { font-size: 1.6rem; }
  .podium { list-style: none; margin: 0; padding: 0; display: flex; align-items: flex-end; justify-content: center; gap: 10px; }
  .podium li { display: grid; grid-template-columns: minmax(0, 1fr); justify-items: center; gap: 6px; width: min(29vw, 150px); }
  .podium b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .p1 { order: 2; } .p2 { order: 1; } .p3 { order: 3; }
  .step { width: 100%; display: grid; justify-items: center; align-content: start; gap: 2px; padding-top: 10px; border: 2.5px solid var(--outline); border-radius: 14px 14px 0 0; background: #c98d55; color: #2a1a14; font-weight: 800; }
  .step i { font: 800 1.7rem/1 var(--font-title); }
  .r1 .step { height: 116px; background: #ffd257; } .r2 .step { height: 88px; background: #d5dde3; } .r3 .step { height: 72px; background: #e0a878; }
  .rest { list-style: none; margin: 0; padding: 0; display: grid; gap: 6px; width: min(100%, 420px); }
  .rest li { display: flex; align-items: center; gap: 10px; padding: 6px 12px; border-radius: 14px; background: var(--surface); border: 2px solid var(--line); }
  .rest b { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .rest i { font-style: normal; font-weight: 800; color: var(--ink-soft); }
  .album { list-style: none; margin: 0; padding: 0; width: min(100%, 900px); display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
  .album li { display: grid; gap: 2px; padding: 8px; border-radius: 14px; background: var(--surface); border: 2px solid var(--line); text-align: center; }
  .album img { width: 100%; aspect-ratio: 4 / 3; border-radius: 8px; background: #fff; }
  .album small { color: var(--ink-soft); }
  .row { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: center; }
</style>
