<script lang="ts">
  import { amount, nextReward, REWARDS, isUnlocked } from '../../bouille/rewards';
  import { withHat } from '../../bouille/wear';
  import { renderBouille } from '../../bouille/render';
  import { progress } from '../../lib/progress.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';

  /** Le prochain accessoire de Bouille à gagner, essayé sur la sienne, avec l'avancement. */
  const next = $derived(nextReward(progress));
  const got = $derived(REWARDS.filter((r) => isUnlocked(progress, r.hat)).length);
  const have = $derived(next ? Math.min(next.n, amount(progress, next.goal)) : 0);
</script>

<a class="next" href="#/bouille/hat">
  {#if next}
    <span class="face" aria-hidden="true">{@html renderBouille(withHat(settings.bouille, next.hat), { view: 'head', expr: 'happy' })}</span>
    <span class="txt">
      <small>{t('rw.next')} · {t('rw.count', { n: String(got), total: String(REWARDS.length) })}</small>
      <b>{t(`rw.hat.${next.hat}` as Key)}</b>
      <span>{t(`rw.goal.${next.goal}${next.n === 1 ? '1' : ''}` as Key, { n: String(next.n) })}</span>
      <span class="bar"><i style:width="{(have / next.n) * 100}%"></i></span>
    </span>
    <span class="n">{have} / {next.n}</span>
  {:else}
    <span class="txt"><b>{t('rw.all')}</b></span>
  {/if}
</a>

<style>
  .next { display: flex; align-items: center; gap: 14px; padding: 12px 16px; border-radius: var(--radius); background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow); color: inherit; text-decoration: none; }
  .next:hover { background: var(--surface-2); }
  .face { width: 74px; height: 74px; flex: none; border-radius: 16px; background: #f4efe2; }
  .txt { flex: 1; min-width: 0; display: grid; gap: 2px; line-height: 1.25; }
  .txt small, .txt > span { color: var(--ink-soft); }
  .txt small { font-weight: 700; }
  .txt b { font: 800 1.15rem/1.2 var(--font-title); }
  .bar { display: block; height: 9px; margin-top: 5px; border-radius: 5px; background: var(--line); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--green-bright); border-radius: 5px; }
  .n { font: 800 1.1rem/1 var(--font-title); font-variant-numeric: tabular-nums; }
</style>
