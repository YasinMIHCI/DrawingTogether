<script lang="ts">
  import { t } from '../../lib/i18n/t.svelte';
  import { modal } from '../../lib/modal';
  import { commandCatalog } from '../desktop/commands';
  import ShortcutEditor from './ShortcutEditor.svelte';

  /** Réglage des raccourcis hors de l'atelier (page Préférences). */
  let { onclose }: { onclose: () => void } = $props();
  const commands = commandCatalog();
</script>

<div class="bg" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="card" role="dialog" aria-label={t('cmd.shortcuts')} use:modal={onclose}>
    <h2>{t('cmd.shortcuts')}</h2>
    <ShortcutEditor {commands} />
    <div class="acts"><button type="button" class="primary" onclick={onclose}>{t('d.close')}</button></div>
  </div>
</div>

<style>
  .bg { position: fixed; inset: 0; z-index: 70; display: grid; place-items: center; padding: 16px; background: rgba(0, 0, 0, 0.45); }
  .card { width: min(620px, 100%); max-height: 100%; overflow-y: auto; background: var(--surface); color: var(--ink); border-radius: 16px; padding: 18px; box-shadow: 0 16px 48px rgba(0, 0, 0, 0.35); display: grid; gap: 10px; }
  h2 { margin: 0; font-size: 1.15rem; }
  .acts { display: flex; justify-content: flex-end; }
  .primary { font: inherit; font-weight: 700; min-height: 44px; padding: 0 18px; border: 0; border-radius: 12px; background: var(--accent); color: var(--accent-ink); cursor: pointer; }
</style>
