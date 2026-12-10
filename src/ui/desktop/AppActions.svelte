<script lang="ts">
  import { t } from '../../lib/i18n/t.svelte';
  import Icon from '../common/Icon.svelte';
  import { formatKeys, type Command } from './commands';

  /**
   * Actions principales de l'atelier, toujours visibles en haut à droite (bureau) : télécharger l'image,
   * mes dessins, et « Publier » bien en évidence (avant, il fallait passer par Fichier → Publier).
   */
  let { commands }: { commands: Record<string, Command> } = $props();
  const tip = (id: string) => {
    const c = commands[id];
    return c.keys ? `${t(c.label)} (${formatKeys(c.keys[0])})` : t(c.label);
  };
  const canShare = $derived(commands['file.share'].enabled?.() ?? true);
</script>

<div class="acts">
  <button class="d-appbtn" onclick={() => commands['file.exportPng'].run()} title={tip('file.exportPng')} aria-label={t('d.download')}><Icon name="export" size={16} /><span class="txt">{t('d.download')}</span></button>
  <button class="d-appbtn" onclick={() => commands['file.gallery'].run()} title={t('file.gallery')} aria-label={t('file.gallery')}><Icon name="image" size={16} /><span class="txt">{t('file.gallery')}</span></button>
  {#if canShare}
    <button class="d-publish" onclick={() => commands['file.share'].run()} title={tip('file.share')}><Icon name="share" size={16} />{t('feed.publish')}</button>
  {/if}
</div>

<style>
  .acts { display: flex; align-items: center; gap: 4px; padding: 0 6px; white-space: nowrap; margin-left: auto; }
  /* Fenêtre moyenne : icônes seules (le nom reste en info-bulle) pour que les menus gardent leur place */
  @media (max-width: 1200px) { .txt { display: none; } }
</style>
