<script lang="ts">
  import { daysLeft, streakOf, themeName, themeOf, weekKey } from '../social/challenges';
  import { progress } from '../lib/progress.svelte';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';

  /**
   * Bandeau « Dessin de la semaine » : le thème, la série en cours, et si c'est déjà fait.
   * `sign` : petit panneau posé dans un coin de la place de l'accueil.
   */
  let { sign = false }: { sign?: boolean } = $props();
  const week = weekKey();
  const theme = themeOf(week);
  const done = $derived(progress.weeks.includes(week));
  const streak = $derived(streakOf(progress.weeks));
  const days = daysLeft();
</script>

<a class="week" class:sign class:done href="#/week">
  <span class="icon" aria-hidden="true">{theme.icon}</span>
  <span class="txt">
    <small>{t('ch.thisWeek')}</small>
    <b>{themeName(theme, settings.locale)}</b>
    {#if !sign}<span class="soft">{done ? t('week.doneShort') : t(days === 1 ? 'week.lastDay' : 'week.left', { n: String(days) })}</span>{/if}
  </span>
  {#if streak > 1}<span class="streak" title={t('week.streak', { n: String(streak) })}><i aria-hidden="true">🔥</i>{streak}<span class="sr-only"> {t('week.streak', { n: String(streak) })}</span></span>{/if}
  {#if sign}{#if done}<span class="tick"><i aria-hidden="true">✓</i><span class="sr-only">{t('week.doneShort')}</span></span>{/if}
  {:else}<span class="go">{done ? '✓' : t('nav.draw')}</span>{/if}
</a>

<style>
  .week {
    display: flex; align-items: center; gap: 12px; padding: 10px 14px; border-radius: 18px 15px 19px 14px; border: 2.5px solid var(--outline); box-shadow: 0 3px 0 var(--outline);
    background: #ffe9a8; color: #2f2008; text-decoration: none;
  }
  .week:hover { filter: brightness(1.03); }
  .week:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--outline); }
  .icon { font-size: 2.1rem; line-height: 1; flex: none; }
  .txt { flex: 1; min-width: 0; display: grid; line-height: 1.2; }
  .txt small { font-weight: 700; font-size: 0.78rem; color: #6b4a00; }
  .txt b { font: 800 1.15rem/1.2 var(--font-title); }
  .soft { font-size: 0.84rem; color: #6b4a00; }
  .streak { display: inline-flex; align-items: center; gap: 2px; font: 800 1.2rem/1 var(--font-title); }
  .streak i { font-style: normal; font-size: 1.1rem; }
  .go { flex: none; min-width: 40px; display: grid; place-items: center; padding: 10px 16px; border-radius: 13px; background: #2d821f; color: #fff; font-weight: 800; }
  .done .go { padding: 10px; }
  .sign { position: absolute; z-index: 7000; left: 14px; bottom: 14px; max-width: min(300px, calc(100% - 134px)); min-height: 50px; padding: 5px 12px 6px 8px; gap: 8px; border-radius: 14px 12px 15px 11px; transition: transform 0.15s; }
  .sign:hover { transform: rotate(-1deg) scale(1.03); }
  .sign .icon { font-size: 1.7rem; }
  .sign .txt small { font-size: 0.72rem; }
  .sign .txt b { font-size: 0.98rem; line-height: 1.12; }
  .sign .streak { font-size: 1rem; }
  .tick { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border-radius: 50%; background: #2d821f; color: #fff; font-weight: 800; font-size: 0.8rem; }
  .tick i { font-style: normal; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
