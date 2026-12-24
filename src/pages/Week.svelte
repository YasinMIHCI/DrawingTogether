<script lang="ts">
  import { onMount } from 'svelte';
  import { bestStreak, daysLeft, recentWeeks, streakOf, themeName, themeOf, weekKey } from '../social/challenges';
  import { progress, setWeekly } from '../lib/progress.svelte';
  import { drawingInfo, loadThumb, newDrawingId } from '../lib/gallery';
  import { settings } from '../lib/settings.svelte';
  import { href } from '../lib/router.svelte';
  import { ask } from '../lib/ask.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import { auth } from '../social/auth.svelte';
  import Sticker from '../ui/common/Sticker.svelte';
  import ShareDialog from '../ui/social/ShareDialog.svelte';
  import RewardNext from '../ui/bouille/RewardNext.svelte';

  /** « Dessin de la semaine » : un thème, un dessin, une série de semaines. Sans compte ; publier reste facultatif. */
  const week = weekKey();
  const theme = themeOf(week);
  const weeks = recentWeeks(8);
  const done = $derived(progress.weeks.includes(week));
  const streak = $derived(streakOf(progress.weeks));
  const best = $derived(bestStreak(progress.weeks));
  const days = daysLeft();
  /** Images des dessins encore dans la galerie, par semaine */
  let thumbs = $state<Record<string, string>>({});
  let alive = $state<Record<string, boolean>>({});
  let sharing = $state(false);
  let shared = $state(false);

  onMount(() => {
    let gone = false;
    for (const w of weeks) {
      const id = progress.weekly[w];
      if (!id) continue;
      drawingInfo(id).then(async (d) => {
        const b = d && (await loadThumb(id));
        if (gone || !d) return;
        alive[w] = true;
        if (b) thumbs[w] = URL.createObjectURL(b);
      });
    }
    return () => {
      gone = true;
      Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u));
    };
  });

  function draw() {
    let id = progress.weekly[week];
    if (!id || !alive[week]) {
      id = newDrawingId();
      setWeekly(id);
    }
    location.hash = `${href('draw')}/${id}`;
  }
  async function publish() {
    if (!auth.userId) {
      if (await ask(t('file.shareNeedAccount'), 'acc.signin')) location.hash = href('account');
      return;
    }
    sharing = true;
  }
</script>

<main>
  <h1 class="band">{t('ch.thisWeek')}<Sticker name="trophy" size={66} /></h1>

  <section class="theme">
    <span class="icon" aria-hidden="true">{theme.icon}</span>
    <div class="txt">
      <h2>{themeName(theme, settings.locale)}</h2>
      <p>{done ? t('week.done') : t('week.intro')}</p>
      <p class="soft">{t(days === 1 ? 'week.lastDay' : 'week.left', { n: String(days) })}</p>
    </div>
    {#if thumbs[week]}<button class="pic" onclick={draw} aria-label={t('week.continue')}><img src={thumbs[week]} alt="" /></button>{/if}
    <div class="row">
      <button class="btn primary" onclick={draw}>{alive[week] ? t('week.continue') : t('week.draw')}</button>
      {#if alive[week] && done}<button class="btn" onclick={publish}>{shared ? `✓ ${t('week.shared')}` : t('week.publish')}</button>{/if}
      <a class="btn" href="#/c/defis">{t('week.others')}</a>
    </div>
  </section>

  <section class="card">
    <div class="streaks">
      <p class="big"><i aria-hidden="true">🔥</i><b>{streak}</b><span>{t(streak > 1 ? 'week.inARow' : 'week.inARow1')}</span></p>
      {#if best > streak}<p class="soft">{t('week.best', { n: String(best) })}</p>{/if}
      {#if streak && !done}<p class="keep">{t('week.keep')}</p>{/if}
    </div>
    <ol class="past" aria-label={t('week.history')}>
      {#each [...weeks].reverse() as w (w)}
        {@const th = themeOf(w)}
        {@const ok = progress.weeks.includes(w)}
        <li class:ok class:now={w === week}>
          {#snippet inside()}
            <span class="shot">{#if thumbs[w]}<img src={thumbs[w]} alt="" />{:else}<i aria-hidden="true">{th.icon}</i>{/if}{#if ok}<b class="tick" aria-hidden="true">✓</b>{/if}</span>
            <small>{w === week ? t('week.now') : themeName(th, settings.locale)}</small>
            <span class="sr-only">{ok ? t('week.doneShort') : t('week.missed')}</span>
          {/snippet}
          {#if alive[w]}<a href="{href('draw')}/{progress.weekly[w]}">{@render inside()}</a>{:else}<div>{@render inside()}</div>{/if}
        </li>
      {/each}
    </ol>
  </section>

  <RewardNext />
</main>

{#if sharing}<ShareDialog drawingId={progress.weekly[week]} challenge={week} community="defis" onclose={() => (sharing = false)} ondone={() => (shared = true)} />{/if}

<style>
  main { max-width: 760px; margin: 0 auto; padding: 8px 16px 40px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
  h1 { margin: 0; }
  p { margin: 0; }
  .soft { color: var(--ink-soft); }
  .past li { min-width: 0; }
  .past li > * { grid-template-columns: minmax(0, 1fr); }
  .theme { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 14px 18px; padding: 20px; border: 2.5px solid var(--outline); border-radius: 22px 18px 24px 17px; background: #ffe9a8; color: #2f2008; box-shadow: 0 4px 0 var(--outline); }
  .theme .soft { color: #6b4a00; font-weight: 700; margin-top: 4px; }
  .icon { font-size: clamp(3rem, 14vw, 4.6rem); line-height: 1; }
  h2 { margin: 0 0 4px; font: 800 clamp(1.4rem, 5.5vw, 1.9rem)/1.1 var(--font-title); }
  .pic { width: 130px; padding: 5px; border: 2.5px solid var(--outline); border-radius: 12px; background: #fff; cursor: pointer; transform: rotate(2deg); }
  .pic img { display: block; width: 100%; max-height: 130px; object-fit: contain; }
  .row { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 10px; }
  .btn { display: inline-flex; align-items: center; justify-content: center; font: inherit; font-weight: 700; min-height: 46px; padding: 0 18px; border-radius: 13px; border: 2px solid var(--outline); background: #fffdf8; color: #2f2620; text-decoration: none; cursor: pointer; }
  .btn.primary { background: #2d821f; color: #fff; box-shadow: 0 2px 0 var(--outline); }
  .card { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 16px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); }
  .streaks { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; }
  .big { display: flex; align-items: center; gap: 8px; font-weight: 700; }
  .big i { font-style: normal; font-size: 1.7rem; }
  .big b { font: 800 2rem/1 var(--font-title); }
  .keep { color: var(--accent-text); font-weight: 700; }
  .past { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; }
  .past li > * { display: grid; gap: 4px; justify-items: center; text-align: center; color: inherit; text-decoration: none; }
  .past small { font-size: 0.72rem; line-height: 1.15; color: var(--ink-soft); display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow: hidden; }
  .shot { position: relative; width: 100%; aspect-ratio: 1; display: grid; place-items: center; border-radius: 14px; border: 2px dashed var(--line); background: var(--surface-2); }
  .shot > i { font-style: normal; font-size: 1.5rem; opacity: 0.45; filter: grayscale(0.7); }
  .shot img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 11px; background: #fff; }
  .ok .shot { border: 2px solid var(--green-bright); background: var(--green-soft); }
  .ok .shot > i { opacity: 1; filter: none; }
  .now small { color: var(--accent-text); font-weight: 800; }
  .now:not(.ok) .shot { border-color: var(--sun); }
  .tick { position: absolute; right: -5px; bottom: -5px; width: 20px; height: 20px; display: grid; place-items: center; border-radius: 50%; background: var(--accent); color: var(--accent-ink); font-size: 0.75rem; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  @media (max-width: 560px) {
    .theme { grid-template-columns: auto minmax(0, 1fr); padding: 16px; }
    .pic { grid-column: 1 / -1; width: 190px; justify-self: center; }
    .pic img { max-height: 180px; }
    .row .btn { flex: 1 1 auto; }
    .past { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  }
</style>
