<script lang="ts">
  import { decodeShare } from '../../bouille/library';
  import { renderBouille } from '../../bouille/render';
  import { t } from '../../lib/i18n/t.svelte';

  /** Aperçu d'une Bouille partagée dans un message (lien #/bouille/B1…) : sa tête et un bouton pour l'ouvrir. */
  let { code }: { code: string } = $props();
  let svg = $state<string | null>(null);
  $effect(() => {
    let alive = true;
    decodeShare(code).then((b) => alive && (svg = b ? renderBouille(b, { view: 'head' }) : null));
    return () => (alive = false);
  });
</script>

{#if svg}
  <a class="bcard" href="#/bouille/{code}">
    <span class="face">{@html svg}</span>
    <span class="txt"><b>{t('msg.bouilleShared')}</b><span>{t('msg.bouilleOpen')}</span></span>
  </a>
{/if}

<style>
  .bcard { display: flex; align-items: center; gap: 10px; padding: 8px 12px 8px 8px; border-radius: 16px; background: var(--surface-2); color: inherit; text-decoration: none; border: 2px solid var(--line); margin-top: 4px; }
  .bcard:hover { border-color: var(--accent); }
  .face { width: 64px; height: 64px; display: block; flex: none; }
  .face :global(svg) { width: 100%; height: 100%; }
  .txt { display: grid; gap: 2px; font-size: 0.85rem; }
  .txt span { color: var(--accent); font-weight: 800; }
</style>
