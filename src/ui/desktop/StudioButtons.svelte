<script lang="ts">
  import { t } from '../../lib/i18n/t.svelte';
  import Icon from '../common/Icon.svelte';
  import { formatKeys, type Command } from './commands';

  /** Options d'atelier toujours visibles (bureau) : symétrie, grille, référence, miroir, time-lapse, taille de la toile, aide. */
  let { commands, tick, labels = false }: { commands: Record<string, Command>; tick: number; labels?: boolean } = $props();
  const ids = ['view.symX', 'view.grid', 'view.reference', 'view.flip', 'file.timelapse', 'image.canvasSize', 'help.studio'];
  const items = $derived(
    (void tick,
    ids.map((id) => {
      const c = commands[id];
      return {
        c,
        tip: c.keys ? `${t(c.label)} (${formatKeys(c.keys[0])})` : t(c.label),
        on: c.checked?.(),
        off: c.enabled ? !c.enabled() : false,
      };
    })),
  );
</script>

<div class="studio" class:labels role="toolbar" aria-label={t('p.studio')}>
  {#each items as it (it.c.id)}
    <button class={labels ? 'lbl' : 'd-ibtn'} aria-pressed={it.on} disabled={it.off} onclick={it.c.run} title={it.tip} aria-label={t(it.c.label)}>
      <Icon name={it.c.icon!} size={labels ? 16 : 18} />{#if labels}{t(it.c.label)}{/if}
    </button>
  {/each}
</div>

<style>
  .studio { display: flex; align-items: center; gap: 2px; padding: 0 4px; }
  /* Ruban (Paint) : deux colonnes avec le nom de chaque option */
  .labels { display: grid; grid-template-rows: repeat(3, auto); grid-auto-flow: column; gap: 2px 6px; }
  .lbl { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 8px; border-radius: 4px; white-space: nowrap; cursor: pointer; font: inherit; color: inherit; background: none; border: 0; }
  .lbl:hover { background: var(--d-hover); }
  .lbl:disabled { opacity: 0.4; cursor: default; }
  .studio [aria-pressed='true'] { background: var(--d-accent-soft); color: var(--d-accent); }
</style>
