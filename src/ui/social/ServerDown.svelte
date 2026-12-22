<script lang="ts">
  import { auth, retryAuth } from '../../social/auth.svelte';
  import { t } from '../../lib/i18n/t.svelte';

  let busy = $state(false);
  async function retry() {
    busy = true;
    await retryAuth();
    busy = false;
  }
</script>

<!-- Compte enregistré sur l'appareil, mais serveur des comptes injoignable -->
{#if auth.down}
  <section class="card down" role="status">
    <h2>{t('acc.down.title')}</h2>
    <p>{t('acc.down.text')}</p>
    <button class="btn primary" onclick={retry} disabled={busy}>{busy ? t('acc.down.busy') : t('page.retry')}</button>
  </section>
{/if}

<style>
  .down { display: grid; gap: 10px; justify-items: start; margin: 0 0 14px; padding: 16px; border: 2px solid var(--line); border-radius: 16px; background: var(--surface); }
  h2, p { margin: 0; }
  h2 { font-size: 1.15rem; }
  p { color: var(--ink-soft); }
  button { min-height: 44px; padding: 0 18px; border: 2px solid var(--outline, var(--ink)); border-radius: 12px; background: var(--accent); color: var(--accent-ink, #fff); font: inherit; font-weight: 700; cursor: pointer; }
  button:disabled { opacity: 0.6; cursor: default; }
</style>
