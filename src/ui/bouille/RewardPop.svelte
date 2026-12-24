<script lang="ts">
  import { fly } from 'svelte/transition';
  import { withHat } from '../../bouille/wear';
  import { renderBouille } from '../../bouille/render';
  import { news } from '../../lib/progress.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { appChrome } from '../../lib/appChrome.svelte';
  import { reducedMotion } from '../../lib/motion.svelte';
  import { router } from '../../lib/router.svelte';
  import { play } from '../../lib/sound';
  import { t } from '../../lib/i18n/t.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';

  /** « Nouvel accessoire ! » : attend que le joueur ait fini de dessiner ou de jouer, une annonce à la fois. */
  const hat = $derived(router.route === 'draw' || router.route === 'bouille' || appChrome.fullscreen ? null : (news.hats[0] ?? null));
  const next = () => (news.hats = news.hats.slice(1));
  // Déjà dans l'éditeur de Bouille : l'onglet montre le nouvel accessoire, rien à annoncer
  $effect(() => {
    if (router.route === 'bouille' && news.hats.length) news.hats = [];
  });
  $effect(() => {
    if (hat !== null) play('start');
  });
</script>

{#if hat !== null}
  <div class="pop" role="status" transition:fly={{ y: 40, duration: reducedMotion() ? 0 : 260 }}>
    <span class="face" aria-hidden="true">{@html renderBouille(withHat(settings.bouille, hat), { view: 'head', expr: 'happy' })}</span>
    <span class="txt"><small>{t('rw.new')}</small><b>{t(`rw.hat.${hat}` as Key)}</b></span>
    <a class="go" href="#/bouille/hat" onclick={next}>{t('rw.try')}</a>
    <button class="x" onclick={next} aria-label={t('m.close')}>×</button>
  </div>
{/if}

<style>
  .pop {
    position: fixed; z-index: 90; left: 50%; bottom: calc(var(--tab-h) + max(18px, env(safe-area-inset-bottom))); translate: -50% 0; width: max-content; max-width: calc(100vw - 20px);
    display: flex; align-items: center; gap: 12px; padding: 10px 10px 10px 12px; border-radius: 20px 17px 21px 16px; border: 2.5px solid var(--outline); box-shadow: 0 4px 0 var(--outline), 0 12px 34px rgba(0, 0, 0, 0.25);
    background: #ffe9a8; color: #2f2008;
  }
  .face { width: 64px; height: 64px; flex: none; border-radius: 14px; background: #fffaf0; }
  .txt { display: grid; line-height: 1.2; min-width: 0; }
  .txt small { font-weight: 700; color: #6b4a00; }
  .txt b { font: 800 1.2rem/1.15 var(--font-title); }
  .go { flex: none; padding: 11px 16px; border-radius: 13px; background: #2d821f; color: #fff; font-weight: 800; text-decoration: none; }
  .x { flex: none; width: 36px; height: 40px; border: 0; background: none; color: inherit; font: inherit; font-size: 1.4rem; line-height: 1; cursor: pointer; }
</style>
