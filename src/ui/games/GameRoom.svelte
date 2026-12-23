<script lang="ts">
  import { onDestroy, onMount, untrack } from 'svelte';
  import type { Room } from '../../net/room';
  import { Game } from '../../games/game';
  import { GuessGame } from '../../games/guess';
  import { getMode, stepTime } from '../../games/modes';
  import { settings } from '../../lib/settings.svelte';
  import { recordGame } from '../../lib/progress.svelte';
  import { toast } from '../../lib/ask.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import RoomLobby from '../room/RoomLobby.svelte';
  import ModePicker from './ModePicker.svelte';
  import WriteStep from './WriteStep.svelte';
  import DrawStep from './DrawStep.svelte';
  import Waiting from './Waiting.svelte';
  import Album from './Album.svelte';
  import GuessScreen from './GuessScreen.svelte';
  import { play } from '../../lib/sound';

  let { room, onleave }: { room: Room; onleave: () => void } = $props();
  const game = untrack(() => new Game(room));
  /** « Devine en direct » a son propre moteur (l'hôte lance l'un ou l'autre selon le mode choisi) */
  const guess = untrack(() => new GuessGame(room, () => settings.locale));
  let tick = $state(0);
  onMount(() => {
    const a = game.subscribe(() => tick++);
    const b = room.subscribe(() => tick++);
    const c = guess.subscribe(() => tick++);
    return () => (a(), b(), c());
  });
  onDestroy(() => (game.dispose(), guess.dispose()));
  function start() {
    if (!getMode(game.config.mode).live) return game.start();
    if (room.peers.length < 2) return toast(t('guess.needTwo'), true);
    guess.start(game.config);
  }

  // Sons : début de tour (si on a quelque chose à faire), fin de partie
  let lastStep = '';
  $effect(() => {
    const step = `${s.id}-${s.phase}-${s.round}`;
    if (step === lastStep) return;
    lastStep = step;
    if (s.phase === 'play' && s.task && !s.submitted) play('start');
    else if (s.phase === 'album') {
      play('end');
      if (!s.spectator) untrack(() => recordGame());
    }
  });

  const s = $derived.by(() => {
    void tick;
    const st = game.state;
    const task = game.task();
    return {
      phase: st?.phase ?? 'lobby', task, submitted: game.hasSubmitted(), spectator: !!st && st.phase !== 'lobby' && game.myIndex < 0,
      host: room.isHost, players: room.peers.length, round: st?.round ?? 0, id: st?.id ?? '',
      guessing: !!guess.state,
      total: task ? stepTime(st!.config, task.kind) * 1000 : 0,
    };
  });
</script>

{#if s.guessing}
  <GuessScreen game={guess} {tick} {onleave} />
{:else if s.phase === 'lobby'}
  <RoomLobby {room} {onleave} canvasInfo={false} primaryLabel={t('games.start')} onopen={s.host ? start : undefined}>
    {#snippet extra()}<ModePicker {game} {tick} players={s.players} />{/snippet}
  </RoomLobby>
{:else if s.phase === 'album'}
  <Album {game} {tick} />
{:else if s.spectator}
  <p class="card">{t('games.spectator')}</p>
  <Waiting {game} {tick} total={0} />
{:else if s.task && !s.submitted}
  {#key `${s.id}-${s.round}`}
    {#if s.task.kind === 'write'}
      <WriteStep {game} task={s.task} total={s.total} />
    {:else}
      <DrawStep {game} task={s.task} total={s.total} />
    {/if}
  {/key}
{:else}
  <Waiting {game} {tick} total={s.total} />
{/if}

<style>
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px; text-align: center; }
</style>
