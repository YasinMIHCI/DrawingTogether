<script lang="ts">
  import { applyUpdate, update } from '../lib/update.svelte';
  import { t } from '../lib/i18n/t.svelte';

  /** Bandeau « Nouvelle version » en haut de l'écran, sur toutes les pages (atelier compris). */
  let busy = $state(false);
</script>

{#if update.ready && !update.dismissed}
  <div class="upd" role="alert">
    <span class="ico" aria-hidden="true">✨</span>
    <span class="txt"><b>{t('update.title')}</b><small>{t('update.text')}</small></span>
    <button class="go" disabled={busy} onclick={() => ((busy = true), applyUpdate())}>{t('update.reload')}</button>
    <button class="x" onclick={() => (update.dismissed = true)} aria-label={t('update.later')} title={t('update.later')}>×</button>
  </div>
{/if}

<style>
  .upd {
    position: fixed; z-index: 1000; top: max(10px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%);
    width: max-content; max-width: calc(100vw - 20px); display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 14px;
    border-radius: 16px; background: #1f2023; color: #fff; box-shadow: 0 8px 28px rgba(0, 0, 0, 0.3);
    font: 600 0.92rem/1.25 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; animation: drop 0.25s ease-out;
  }
  .ico { font-size: 1.3rem; }
  .txt { display: grid; min-width: 0; }
  .txt small { font-weight: 500; opacity: 0.8; font-size: 0.8rem; }
  .go { font: inherit; font-weight: 800; border: 0; border-radius: 12px; padding: 9px 16px; background: #5cc43a; color: #10240a; cursor: pointer; white-space: nowrap; }
  .go:hover { filter: brightness(1.08); }
  .go:disabled { opacity: 0.7; cursor: default; }
  .x { font: inherit; font-size: 1.3rem; line-height: 1; border: 0; background: none; color: #fff; opacity: 0.7; cursor: pointer; padding: 4px 6px; }
  .x:hover { opacity: 1; }
  @keyframes drop { from { opacity: 0; transform: translate(-50%, -12px); } }
</style>
