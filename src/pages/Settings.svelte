<script lang="ts">
  import { settings, type MotionPreference, type ThemePreference } from '../lib/settings.svelte';
  import { play } from '../lib/sound';
  import { LOCALES } from '../lib/i18n/i18n.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import { href } from '../lib/router.svelte';
  import { screen } from '../lib/screen.svelte';
  import { resolveUi, type UiPreference } from '../lib/device';
  import { notifyPermission, notifySupported, requestNotify } from '../lib/notify';
  import { disablePush, enablePush, pushSupported } from '../lib/push';
  import { auth } from '../social/auth.svelte';
  import { native } from '../lib/platform';
  import InstallApp from '../ui/InstallApp.svelte';
  import { applyOrigin, drawPrefs, GESTURE_ACTIONS } from '../lib/drawPrefs.svelte';
  import { ORIGINS, originProfile, type OriginApp } from '../lib/origins';
  import { isTouchDevice } from '../lib/device';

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

  // Atelier de dessin : appli d'origine, gestes, raccourcis
  let originNote = $state('');
  function pickOrigin(e: Event & { currentTarget: HTMLSelectElement }) {
    const id = e.currentTarget.value as OriginApp;
    applyOrigin(id, isTouchDevice(screen.info));
    const name = originProfile(id)?.name;
    originNote = name ? t('settings.originApplied', { app: name }) : '';
  }
  const TAPS = ['tap2', 'tap3', 'tap4'] as const;
  // Fenêtre des raccourcis chargée à la demande (elle a besoin de la liste des commandes de l'atelier)
  let shortcutDialog = $state<Promise<typeof import('../ui/common/ShortcutDialog.svelte')> | null>(null);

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
    pushNote = null;
    pushBusy = true;
    if (!e.currentTarget.checked) {
      settings.push = false;
      await disablePush();
    } else {
      const r = await enablePush(settings.locale);
      settings.push = r === 'ok';
      if (r !== 'ok') pushNote = t(r === 'denied' ? 'settings.notifyDenied' : r === 'setup' ? 'push.setup' : 'acc.err.network');
    }
    pushBusy = false;
  }
</script>

<main>
  <h1 class="band">{t('settings.title')}</h1>

  <section>
    <h2>{t('settings.app')}</h2>
    <InstallApp />
  </section>

  <section>
    <h2>{t('settings.language')}</h2>
    <div class="choices">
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
    <h2>{t('settings.studio')}</h2>
    <label class="row">{t('settings.origin')}
      <select value={drawPrefs.origin ?? ''} onchange={pickOrigin}>
        {#if !drawPrefs.origin}<option value="" disabled>{t('settings.originNone')}</option>{/if}
        {#each ORIGINS as o (o.id)}<option value={o.id}>{o.name ?? t('origin.none')}</option>{/each}
      </select>
    </label>
    <p class="hint" role="status">{originNote || t('settings.originHint')}</p>
    <h3>{t('settings.gestures')}</h3>
    {#each TAPS as k (k)}
      <label class="row">{t(`g.${k}`)}
        <select bind:value={drawPrefs.gestures[k]}>
          {#each GESTURE_ACTIONS as a (a)}<option value={a}>{t(`g.${a}`)}</option>{/each}
        </select>
      </label>
    {/each}
    <label class="row check"><input type="checkbox" bind:checked={drawPrefs.gestures.longPress} /> {t('g.longPress')}</label>
    <div class="links">
      <button type="button" class="btn" onclick={() => (shortcutDialog = import('../ui/common/ShortcutDialog.svelte'))}>{t('cmd.shortcuts')}…</button>
      <a class="btn" href="#/tools">{t('where.title')}</a>
    </div>
  </section>
  {#if shortcutDialog}
    {#await shortcutDialog then m}<m.default onclose={() => (shortcutDialog = null)} />{/await}
  {/if}

  <section>
    <h2>{t('settings.theme')}</h2>
    <div class="choices">
      {#each themes as th (th)}
        <label class="choice"><input type="radio" name="theme" value={th} bind:group={settings.theme} /> {t(`theme.${th}`)}</label>
      {/each}
    </div>
  </section>

  <section>
    <h2>{t('settings.motion')}</h2>
    <div class="choices">
      {#each motions as m (m)}
        <label class="choice"><input type="radio" name="motion" value={m} bind:group={settings.motion} /> {t(`settings.motion.${m}`)}</label>
      {/each}
    </div>
  </section>

  <section>
    <h2>{t('settings.sound')}</h2>
    <label class="choice"><input type="checkbox" bind:checked={settings.sound} onchange={() => play('pop')} /> {t('settings.soundOn')}</label>
    <p class="hint">{t('settings.offline')}</p>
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
    {#if pushSupported && auth.userId}<p class="hint" role={pushNote ? 'alert' : undefined}>{pushNote ?? t('push.hint')}</p>{/if}
  </section>

  <section>
    <h2>{t('settings.penTest')}</h2>
    <a href="#/pen-test">{t('settings.penTest')} →</a>
  </section>

  <a href={href('home')}>← {t('nav.back')}</a>
</main>

<style>
  main { max-width: 640px; margin: 0 auto; padding: 8px 16px 32px; }
  section { background: var(--surface); border: 2px solid var(--line); border-radius: var(--radius); padding: 16px 20px; margin-bottom: 16px; }
  h2 { margin: 0 0 10px; font-size: 1rem; }
  .choices { display: grid; gap: 8px; }
  .choice { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 12px; background: var(--surface-2); cursor: pointer; }
  .choice.ui span { display: grid; gap: 1px; min-width: 0; }
  .choice.ui small { color: var(--ink-soft); font-size: 0.82rem; }
  .layout { flex: none; width: 48px; height: 32px; color: var(--ink-soft); }
  .hint { margin: 10px 0 0; color: var(--ink-soft); font-size: 0.9rem; }
  h3 { margin: 16px 0 6px; font-size: 0.92rem; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 6px 0; flex-wrap: wrap; }
  .row.check { justify-content: flex-start; gap: 8px; }
  .row select { font: inherit; color: var(--ink); background: var(--surface-2); border: 2px solid var(--line); border-radius: 10px; min-height: 40px; padding: 0 8px; max-width: 100%; }
  .links { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 12px; }
  .btn { font: inherit; font-weight: 600; color: var(--ink); background: var(--surface-2); border: 2px solid var(--line); border-radius: 12px; min-height: 44px; padding: 0 14px; display: inline-flex; align-items: center; text-decoration: none; cursor: pointer; }
</style>
