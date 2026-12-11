<script lang="ts">
  import { ORIGINS, originProfile, type OriginApp } from '../../lib/origins';
  import { applyOrigin, drawPrefs, gestureHint } from '../../lib/drawPrefs.svelte';
  import { screen, uiStyle } from '../../lib/screen.svelte';
  import { isTouchDevice } from '../../lib/device';
  import { t } from '../../lib/i18n/t.svelte';
  import { modal } from '../../lib/modal';
  import { commandCatalog, formatKeys } from '../desktop/commands';
  import { openDialog } from '../studio/studio.svelte';

  /** Premier passage dans l'atelier : « Tu viens de quelle appli ? », puis ce qui a été réglé. */
  let { onclose }: { onclose: () => void } = $props();

  let chosen = $state<OriginApp | null>(null);
  const touchDevice = $derived(isTouchDevice(screen.info));

  function choose(id: OriginApp) {
    applyOrigin(id, touchDevice);
    chosen = id;
  }
  function skip() {
    drawPrefs.asked = true;
    onclose();
  }

  // Quelques raccourcis utiles, tels qu'ils sont maintenant
  const SHOWN = ['tool.brush', 'tool.eraser', 'tool.eyedropper', 'tool.fill', 'tool.transform', 'tool.select', 'view.flip'];
  const keyList = $derived.by(() => {
    void drawPrefs.origin;
    const cmds = commandCatalog();
    return SHOWN.map((id) => cmds[id])
      .filter((c) => c?.keys?.length)
      .map((c) => `${formatKeys(c.keys![0])} ${t(c.label).toLowerCase()}`)
      .join(' · ');
  });
  const appName = (id: OriginApp) => originProfile(id)?.name ?? t('origin.none');
</script>

<div class="bg" role="presentation">
  <div class="card" role="dialog" aria-modal="true" aria-labelledby="origin-title" use:modal={chosen ? onclose : skip}>
    {#if !chosen}
      <h2 id="origin-title">{t('origin.title')}</h2>
      <p class="text">{t('origin.text')}</p>
      <div class="grid">
        {#each ORIGINS as o (o.id)}
          <button type="button" class:wide={o.id === 'none'} onclick={() => choose(o.id)}>{appName(o.id)}</button>
        {/each}
      </div>
      <button type="button" class="link" onclick={skip}>{t('origin.skip')}</button>
    {:else}
      <h2 id="origin-title">{chosen === 'none' ? t('origin.doneNone') : t('origin.done', { app: appName(chosen) })}</h2>
      <ul>
        <li>{t('origin.ui', { ui: t(`settings.ui.${uiStyle()}`) })}</li>
        {#if touchDevice}
          <li>{t('origin.gestures', { list: gestureHint() })}</li>
        {:else if keyList}
          <li>{t('origin.keys', { list: keyList })}</li>
        {/if}
      </ul>
      <div class="acts">
        <button type="button" onclick={() => (onclose(), openDialog('where'))}>{t('where.title')}</button>
        <!-- svelte-ignore a11y_autofocus -->
        <button type="button" class="primary" onclick={onclose} autofocus>{t('origin.go')}</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .bg { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, 0.45); }
  .card { width: min(460px, 100%); max-height: 100%; overflow-y: auto; background: var(--surface); color: var(--ink); border-radius: 16px; padding: 20px; box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35); display: grid; gap: 14px; }
  h2 { margin: 0; font-size: 1.25rem; }
  .text { margin: 0; color: var(--ink-soft); }
  .grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .grid button, .acts button { font: inherit; font-weight: 600; color: var(--ink); background: var(--surface-2); border: 2px solid var(--line); border-radius: 12px; min-height: 48px; padding: 6px 10px; cursor: pointer; }
  .grid button:hover, .grid button:focus-visible { border-color: var(--accent); }
  .grid .wide { grid-column: 1 / -1; }
  .link { justify-self: center; font: inherit; color: var(--ink-soft); background: none; border: 0; text-decoration: underline; cursor: pointer; min-height: 40px; padding: 0 12px; }
  ul { margin: 0; padding-left: 20px; display: grid; gap: 6px; color: var(--ink); }
  .acts { display: flex; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .acts .primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); }
</style>
