<script lang="ts">
  import { APK_URL, installState, isAndroid, promptInstall } from '../lib/install.svelte';
  import { t } from '../lib/i18n/t.svelte';

  /** Installer DrawingTogether sur l'appareil : bouton, ou marche à suivre selon le navigateur. */
  const state = $derived(installState());
</script>

<div class="install">
  {#if state === 'app'}
    <p class="ok">✓ {t('install.inApp')}</p>
  {:else if state === 'installed'}
    <p class="ok">✓ {t('install.done')}</p>
  {:else if state === 'prompt'}
    <button class="btn primary" onclick={promptInstall}>📲 {t('install.button')}</button>
    <p class="hint">{t('install.promptHint')}</p>
  {:else if state === 'ios'}
    <ol>
      <li>{t('install.ios1')} <span class="key" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 3v12M7 8l5-5 5 5M5 12v8h14v-8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></span></li>
      <li>{t('install.ios2')}</li>
      <li>{t('install.ios3')}</li>
    </ol>
  {:else if state === 'ios-other'}
    <p>{t('install.iosOther')}</p>
  {:else}
    <p>{isAndroid ? t('install.androidManual') : t('install.manual')}</p>
  {/if}

  {#if isAndroid && state !== 'app'}
    <p class="apk"><a href={APK_URL}>⬇ {t('install.apk')}</a><br /><small>{t('install.apkHint')}</small></p>
  {/if}
</div>

<style>
  .install { display: grid; gap: 8px; }
  .install p, .install ol { margin: 0; }
  .install ol { padding-left: 1.3em; display: grid; gap: 6px; }
  .ok { font-weight: 700; color: var(--accent); }
  .hint, small { color: var(--ink-soft); font-size: 0.9rem; }
  .key { display: inline-grid; place-items: center; width: 26px; height: 26px; vertical-align: middle; border-radius: 6px; background: var(--surface-2); color: #2f7bf6; }
  .apk { padding-top: 6px; border-top: 2px solid var(--line); }
  .btn { justify-self: start; }
</style>
