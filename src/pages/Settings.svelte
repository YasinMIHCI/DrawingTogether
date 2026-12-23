<script lang="ts">
  import { settings, type MotionPreference, type ThemePreference } from '../lib/settings.svelte';
  import { play } from '../lib/sound';
  import { LOCALES } from '../lib/i18n/i18n.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import { screen } from '../lib/screen.svelte';
  import { resolveUi, type UiPreference } from '../lib/device';
  import { notifyPermission, notifySupported, requestNotify } from '../lib/notify';
  import { disablePush, enablePush, pushSupported } from '../lib/push';
  import { auth } from '../social/auth.svelte';
  import { native } from '../lib/platform';
  import { isIos } from '../lib/install.svelte';
  import InstallApp from '../ui/InstallApp.svelte';

  const options: UiPreference[] = ['auto', 'krita', 'paint', 'mobile'];
  const themes: ThemePreference[] = ['auto', 'light', 'dark'];
  const motions: MotionPreference[] = ['auto', 'full', 'reduce'];
  /** Petits schémas de chaque disposition (toile blanche, outils en gris) */
  const T = 'fill="currentColor" opacity=".45"';
  const LAYOUTS: Record<UiPreference, string> = {
    auto: `<rect x="1" y="1" width="46" height="30" rx="4" fill="none" stroke="currentColor" stroke-width="2" opacity=".45"/><path d="M14 16h20M28 10l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
    krita: `<rect x="1" y="1" width="46" height="30" rx="4" ${T}/><rect x="1" y="1" width="46" height="4" ${T}/><rect x="7" y="7" width="26" height="22" rx="1" fill="#fff"/><rect x="35" y="7" width="10" height="22" rx="1" fill="#fff" opacity=".6"/>`,
    paint: `<rect x="1" y="1" width="46" height="30" rx="4" ${T}/><rect x="4" y="10" width="40" height="19" rx="1" fill="#fff"/>`,
    mobile: `<rect x="14" y="1" width="20" height="30" rx="4" ${T}/><rect x="16" y="4" width="16" height="19" rx="1" fill="#fff"/><circle cx="19" cy="27" r="1.6" fill="#fff"/><circle cx="24" cy="27" r="1.6" fill="#fff"/><circle cx="29" cy="27" r="1.6" fill="#fff"/>`,
  };
  const detected = $derived(resolveUi('auto', screen.info));

  // Notifications du navigateur : on demande l'autorisation au moment où on les active
  const canNotify = notifySupported;
  let notifyNote = $state<string | null>(null);
  // Autorisation retirée depuis (réglages du navigateur ou du téléphone) : on le signale
  if (canNotify && settings.notify) notifyPermission().then((p) => p === 'denied' && (notifyNote = t(native ? 'settings.notifyDeniedApp' : 'settings.notifyDenied')));
  async function toggleNotify(e: Event & { currentTarget: HTMLInputElement }) {
    notifyNote = null;
    if (!e.currentTarget.checked) {
      settings.notify = false;
      return;
    }
    const ok = await requestNotify();
    settings.notify = ok;
    if (!ok) notifyNote = t(native ? 'settings.notifyDeniedApp' : 'settings.notifyDenied');
  }

  // Notifications sur le téléphone même appli fermée (Web Push, compte requis)
  let pushNote = $state<string | null>(null);
  let pushBusy = $state(false);
  async function togglePush(e: Event & { currentTarget: HTMLInputElement }) {
    const box = e.currentTarget;
    pushNote = null;
    pushBusy = true;
    if (!box.checked) {
      settings.push = false;
      await disablePush();
    } else {
      const r = await enablePush(settings.locale);
      settings.push = r === 'ok';
      if (r !== 'ok') {
        box.checked = false;
        pushNote = t(r === 'denied' ? 'settings.notifyDenied' : r === 'setup' ? 'push.setup' : 'acc.err.network');
      }
    }
    pushBusy = false;
  }
</script>

<main>
  <h1 class="band">{t('settings.title')}</h1>

  <section>
    <h2>{t('settings.theme')}</h2>
    <div class="choices line" role="radiogroup" aria-label={t('settings.theme')}>
      {#each themes as th (th)}
        <label class="choice"><input type="radio" name="theme" value={th} bind:group={settings.theme} /> {t(`theme.${th}`)}</label>
      {/each}
    </div>
  </section>

  <section>
    <h2>{t('settings.language')}</h2>
    <div class="choices line" role="radiogroup" aria-label={t('settings.language')}>
      {#each LOCALES as l (l.id)}
        <label class="choice"><input type="radio" name="locale" value={l.id} bind:group={settings.locale} /> {l.label}</label>
      {/each}
    </div>
  </section>

  <section>
    <h2>{t('settings.ui')}</h2>
    <div class="choices">
      {#each options as o (o)}
        <label class="choice ui"><input type="radio" name="ui" value={o} bind:group={settings.ui} />
          <svg class="layout" viewBox="0 0 48 32" aria-hidden="true">{@html LAYOUTS[o]}</svg>
          <span><b>{t(`settings.ui.${o}`)}</b><small>{t(`settings.ui.${o}.desc`)}</small></span></label>
      {/each}
    </div>
    <p class="hint">{t('settings.ui.detected', { style: t(`settings.ui.${detected}`) })}</p>
  </section>

  <section>
    <h2>{t('settings.messages')}</h2>
    <div class="choices">
      <label class="choice"><input type="checkbox" checked={settings.notify} disabled={!canNotify} onchange={toggleNotify} /> {t(native ? 'settings.notifyApp' : 'settings.notify')}</label>
      <label class="choice"><input type="checkbox" bind:checked={settings.bubbles} /> {t('settings.bubbles')}</label>
      {#if pushSupported && auth.userId}
        <label class="choice"><input type="checkbox" checked={settings.push} disabled={pushBusy} onchange={togglePush} /> {t('push.toggle')}</label>
      {/if}
    </div>
    <p class="hint" role={notifyNote ? 'alert' : undefined}>{!canNotify ? t('settings.notifyUnsupported') : (notifyNote ?? t('settings.notifyHint'))}</p>
    {#if pushSupported && auth.userId}<p class="hint" role={pushNote ? 'alert' : undefined}>{pushNote ?? t('push.hint')}</p>
    {:else if auth.userId && native}<p class="hint">{t('push.native')}</p>
    {:else if auth.userId && isIos}<p class="hint">{t('push.ios')}</p>{/if}
  </section>

  <section>
    <h2>{t('settings.sound')}</h2>
    <label class="choice"><input type="checkbox" bind:checked={settings.sound} onchange={() => play('pop')} /> {t('settings.soundOn')}</label>
    <p class="hint">{t('settings.offline')}</p>
  </section>

  <section>
    <h2>{t('settings.motion')}</h2>
    <div class="choices line" role="radiogroup" aria-label={t('settings.motion')}>
      {#each motions as m (m)}
        <label class="choice"><input type="radio" name="motion" value={m} bind:group={settings.motion} /> {t(`settings.motion.${m}`)}</label>
      {/each}
    </div>
  </section>

  <section>
    <h2>{t('settings.penTest')}</h2>
    <a class="go" href="#/pen-test">{t('settings.penTest')} →</a>
  </section>

  <section>
    <h2>{t('settings.app')}</h2>
    <InstallApp />
  </section>
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 8px 16px 32px; }
  section { background: var(--surface); border: 2px solid var(--line); border-radius: var(--radius); padding: 16px 20px; margin-bottom: 16px; }
  h2 { margin: 0 0 10px; font-size: 1rem; }
  .choices { display: grid; gap: 8px; }
  .choice { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: var(--surface-2); cursor: pointer; }
  .choice { min-height: 46px; }
  .choice:has(input:checked) { box-shadow: inset 0 0 0 2px var(--accent); }
  .choice input { flex: none; width: 20px; height: 20px; margin: 0; accent-color: var(--accent); }
  /* Choix courts : côte à côte */
  .line .choice { gap: 8px; padding: 8px 9px; }
  .line { grid-template-columns: repeat(auto-fit, minmax(118px, 1fr)); }
  .go { display: inline-flex; align-items: center; min-height: 44px; font-weight: 700; color: var(--accent-text); }
  .choice.ui span { display: grid; gap: 1px; min-width: 0; }
  .choice.ui small { color: var(--ink-soft); font-size: 0.82rem; }
  .layout { flex: none; width: 48px; height: 32px; color: var(--ink-soft); }
  .hint { margin: 10px 0 0; color: var(--ink-soft); font-size: 0.9rem; }
</style>
