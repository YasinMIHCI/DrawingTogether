<script lang="ts">
  import { href, router, type Route } from '../lib/router.svelte';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import type { Key } from '../lib/i18n/i18n.svelte';
  import { auth } from '../social/auth.svelte';
  import { social } from '../social/store.svelte';
  import Avatar from './Avatar.svelte';
  import { parseBouille } from '../bouille/model';
  import BouilleImg from './BouilleImg.svelte';

  const meHref = $derived(auth.profile ? `#/u/${auth.profile.username}` : href('account'));
  const meOn = $derived(router.route === 'account' || router.route === 'bouille' || (router.route === 'u' && router.param === auth.profile?.username));
  const url = $derived(auth.profile?.avatar_url ?? settings.avatarUrl);
  const mine = $derived(settings.bouille ? parseBouille(settings.bouille) : null);

  /** Barre de navigation à gauche (ordinateur, tablette et téléphone). */
  const items: { route: Route; label: Key; icon: string; badge?: () => number; also?: Route[] }[] = [
    { route: 'home', label: 'nav.home', icon: 'M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z', also: ['draw', 'shared', 'games', 'class'] },
    { route: 'feed', label: 'nav.feed', icon: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 10.5a1 1 0 1 0 0-.01M15.5 10.5a1 1 0 1 0 0-.01M8 14.5c2 2 6 2 8 0' },
    { route: 'communities', label: 'nav.communities', icon: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 13a3 3 0 1 0 0-.01M3 19c0-2.5 2.2-4 5-4M21 19c0-2.5-2.2-4-5-4M7 21c0-2.8 2.2-4.5 5-4.5s5 1.7 5 4.5', also: ['c'] },
    { route: 'friends', label: 'nav.friends', icon: 'M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5.5 6.5-5.5S15 16.5 15 20M16 4.5a3.2 3.2 0 0 1 0 6.3M17.5 14.6c2.6.5 4.5 2.4 4.5 5.4', badge: () => social.requests, },
    { route: 'messages', label: 'nav.messages', icon: 'M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3.5 6.5 12 13l8.5-6.5', badge: () => social.unread },
    { route: 'notifications', label: 'nav.notifications', icon: 'M6 4h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-5l-4 3v-3H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 8.5h8M8 12h5', badge: () => social.notifications, also: ['post'] },
    { route: 'gallery', label: 'nav.gallery', icon: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z' },
    { route: 'settings', label: 'nav.settings', icon: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM19.4 13a7.5 7.5 0 0 0 0-2l2-1.6-2-3.4-2.4 1a7 7 0 0 0-1.7-1L15 3.5h-4l-.4 2.5a7 7 0 0 0-1.7 1l-2.4-1-2 3.4 2 1.6a7.5 7.5 0 0 0 0 2l-2 1.6 2 3.4 2.4-1a7 7 0 0 0 1.7 1l.4 2.5h4l.4-2.5a7 7 0 0 0 1.7-1l2.4 1 2-3.4z', also: ['pen-test'] },
  ];
  // Lien « Modération » pour les modérateurs seulement
  let mod = $state(false);
  $effect(() => {
    if (auth.userId) import('../social/api').then((a) => a.isModerator()).then((m) => (mod = m));
    else mod = false;
  });
  const active = (i: (typeof items)[number]) => router.route === i.route || !!i.also?.includes(router.route);

  // Téléphone : barre d'onglets en bas (Accueil, Fil, Messages, Moi, Plus) ; le reste dans le panneau « Plus »
  const TABS: Route[] = ['home', 'feed', 'messages'];
  const tabs = $derived(items.filter((i) => TABS.includes(i.route)));
  const more = $derived(items.filter((i) => !TABS.includes(i.route)));
  const moreBadge = $derived(more.reduce((n, i) => n + (i.badge?.() ?? 0), 0));
  const moreOn = $derived(more.some(active) || router.route === 'moderation');
  let moreOpen = $state(false);
  $effect(() => {
    void router.route;
    moreOpen = false;
  });
  $effect(() => {
    if (!moreOpen) return;
    const key = (e: KeyboardEvent) => e.key === 'Escape' && (moreOpen = false);
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  /**
   * « Retour » remonte d'un niveau dans le site (publication → fil, salon → salons, conversation → messages…)
   * au lieu de rejouer l'historique du navigateur, qui pouvait faire sortir du site.
   */
  function parent(): string {
    const r = router.route;
    if (r === 'post') return href('feed');
    if (r === 'c') return href('communities');
    if (r === 'u') return href('friends');
    if (r === 'pen-test') return href('settings');
    if (r === 'messages' && router.param) return href('messages');
    return href('home');
  }
  function back() {
    location.hash = parent();
  }
  // Premiers pas : les bulles d'aide se posent sur ces liens
  const TIP: Record<string, string | undefined> = { feed: 'publish', friends: 'friends' };
</script>

<nav class="side" aria-label={t('nav.menu')}>
  <a class="item me" class:on={meOn} href={meHref} aria-current={meOn ? 'page' : undefined}>
    <span class="avatar-frame">{#if mine}<span class="bq"><BouilleImg bouille={mine} view="head" w={40} h={40} /></span>{:else}<Avatar id={settings.avatar} {url} size={40} />{/if}</span>
    <span class="label">{auth.profile ? t('nav.profile') : t('nav.signin')}</span>
  </a>
  <a class="cta" href={href('draw')} data-tip="draw">
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 4l5 5L9 20H4v-5zM13 6l5 5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    <span class="label">{t('nav.draw')}</span>
  </a>
  <div class="list">
    {#each items as i (i.route)}
      {@const n = i.badge?.() ?? 0}
      <a class="item" class:on={active(i)} href={href(i.route)} aria-current={active(i) ? 'page' : undefined} data-tip={TIP[i.route]}>
        <span class="ico">
          <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d={i.icon} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
          {#if n}<span class="dot">{n > 99 ? '99+' : n}</span>{/if}
        </span>
        <span class="label">{t(i.label)}</span>
      </a>
    {/each}
    {#if mod}
      <a class="item" class:on={router.route === 'moderation'} href={href('moderation')}>
        <span class="ico"><svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        <span class="label">{t('nav.moderation')}</span>
      </a>
    {/if}
  </div>
  <button class="item back" onclick={back} disabled={router.route === 'home'}>
    <span class="ico"><svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
    <span class="label">{t('nav.back')}</span>
  </button>
</nav>

{#snippet icon(path: string, n = 0)}
  <span class="ico">
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={path} fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    {#if n}<span class="dot">{n > 99 ? '99+' : n}</span>{/if}
  </span>
{/snippet}

<nav class="tabs" aria-label={t('nav.menu')}>
  {#each tabs as i, n (i.route)}
    <a class="tab" class:on={active(i) && !moreOpen} href={href(i.route)} aria-current={active(i) ? 'page' : undefined} data-tip={TIP[i.route]}>
      {@render icon(i.icon, i.badge?.() ?? 0)}
      <span class="label">{t(i.label)}</span>
    </a>
    {#if n === 1}
      <a class="tab draw" href={href('draw')} data-tip="draw">
        <span class="plus"><svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 4l5 5L9 20H4v-5zM13 6l5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg></span>
        <span class="label">{t('nav.draw')}</span>
      </a>
    {/if}
  {/each}
  <a class="tab" class:on={meOn && !moreOpen} href={meHref} aria-current={meOn ? 'page' : undefined}>
    <span class="ico me-ico">{#if mine}<span class="bq small"><BouilleImg bouille={mine} view="head" w={28} h={28} /></span>{:else}<Avatar id={settings.avatar} {url} size={28} />{/if}</span>
    <span class="label">{auth.profile ? t('nav.me') : t('nav.signin')}</span>
  </a>
  <button type="button" class="tab" class:on={moreOn || moreOpen} aria-expanded={moreOpen} aria-controls="more-sheet" onclick={() => (moreOpen = !moreOpen)}>
    {@render icon('M5 12h.01M12 12h.01M19 12h.01', moreOpen ? 0 : moreBadge)}
    <span class="label">{t('nav.more')}</span>
  </button>
</nav>
{#if moreOpen}
  <button type="button" class="sheet-bg" tabindex="-1" aria-hidden="true" onclick={() => (moreOpen = false)}></button>
  <div class="sheet" id="more-sheet" role="dialog" aria-label={t('nav.more')}>
    {#each more as i (i.route)}
      <a class="cell" class:on={active(i)} href={href(i.route)} aria-current={active(i) ? 'page' : undefined}>
        {@render icon(i.icon, i.badge?.() ?? 0)}
        <span class="label">{t(i.label)}</span>
      </a>
    {/each}
    {#if mod}
      <a class="cell" class:on={router.route === 'moderation'} href={href('moderation')}>
        {@render icon('M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6zM9 12l2 2 4-4')}
        <span class="label">{t('nav.moderation')}</span>
      </a>
    {/if}
  </div>
{/if}

<style>
  .side {
    position: fixed; left: 0; top: 0; bottom: 0; width: var(--side-w);
    display: flex; flex-direction: column;
    background: var(--surface); border-radius: 0 26px 26px 0;
    box-shadow: 2px 0 0 var(--line), 4px 0 18px rgba(0, 0, 0, 0.08);
    padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);
    overflow: hidden auto; scrollbar-width: none;
  }
  .list { flex: 1; display: flex; flex-direction: column; }
  .item {
    position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    min-height: 84px; padding: 8px 4px; text-decoration: none; color: var(--ink-soft);
    border: 0; border-bottom: 1px solid var(--line); background: none; font: inherit; cursor: pointer; text-align: center;
  }
  .item:hover { background: var(--surface-2); }
  .item.on { color: var(--accent-text); background: var(--green-soft); }
  .item.on::before { content: ''; position: absolute; left: 0; top: 14px; bottom: 14px; width: 4px; border-radius: 0 4px 4px 0; background: var(--green-bright); }
  .bq { display: block; width: 40px; height: 40px; background: #f4efe2; border-radius: 11px; }
  .bq :global(svg) { width: 100%; height: 100%; }
  .ico { position: relative; display: grid; place-items: center; }
  .label { font-size: 0.74rem; font-weight: 700; line-height: 1.15; }
  .me { min-height: 96px; }
  .dot { position: absolute; top: -6px; right: -12px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #e0352b; color: #fff; font-size: 0.72rem; font-weight: 800; display: grid; place-items: center; box-shadow: 0 0 0 2px var(--surface); }
  /* « Dessiner » : l'action principale du site, toujours visible */
  .cta {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; margin: 10px 10px 8px; min-height: 64px;
    border-radius: 16px; background: var(--accent); color: var(--accent-ink); text-decoration: none; box-shadow: 0 3px 0 rgba(0, 0, 0, 0.18);
  }
  .cta:hover { filter: brightness(1.08); }
  .cta:active { transform: translateY(2px); box-shadow: 0 1px 0 rgba(0, 0, 0, 0.18); }
  .cta .label { font-size: 0.8rem; font-weight: 800; }
  .back { border-bottom: 0; background: #4a4f55; color: #fff; min-height: 76px; }
  .back:hover { background: #3c4146; }
  .back:disabled { opacity: 1; color: #9aa0a6; cursor: default; }

  /* Grand écran : libellés à côté des icônes */
  @media (min-width: 1100px) {
    .item { flex-direction: row; justify-content: flex-start; gap: 12px; min-height: 60px; padding: 8px 18px; }
    .label { font-size: 0.95rem; }
    .me { min-height: 76px; }
    .back { min-height: 60px; }
    .cta { flex-direction: row; gap: 10px; min-height: 52px; margin: 12px 14px 10px; }
    .cta .label { font-size: 1.05rem; }
  }
  /* Téléphone : onglets en bas à la place de la barre latérale */
  .tabs, .sheet, .sheet-bg { display: none; }
  @media (max-width: 640px) {
    .side { display: none; }
    .tabs {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: grid; grid-template-columns: repeat(6, 1fr);
      height: var(--tab-h); padding-bottom: env(safe-area-inset-bottom);
      background: var(--surface); border-radius: 20px 20px 0 0; box-shadow: 0 -1px 0 var(--line), 0 -4px 18px rgba(0, 0, 0, 0.08);
    }
    .tab {
      position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0;
      color: var(--ink-soft); text-decoration: none; border: 0; background: none; font: inherit; cursor: pointer; padding: 4px 2px;
      -webkit-tap-highlight-color: transparent;
    }
    .tab .label { font-size: 0.66rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tab.on { color: var(--accent-text); }
    .tab.on .ico::after { content: ''; position: absolute; inset: -4px -12px; border-radius: 14px; background: var(--green-soft); z-index: -1; }
    .ico { z-index: 0; }
    .me-ico { width: 28px; height: 28px; }
    .bq.small { width: 28px; height: 28px; border-radius: 8px; }
    .tab .dot { top: -6px; right: -14px; }
    .tab.draw { color: var(--accent-text); }
    .plus {
      display: grid; place-items: center; width: 46px; height: 46px; margin-top: -18px; border-radius: 50%;
      background: var(--accent); color: var(--accent-ink); box-shadow: 0 0 0 4px var(--surface), 0 4px 10px rgba(0, 0, 0, 0.2);
    }
    .tab.draw .label { font-weight: 800; }
    .sheet-bg { display: block; position: fixed; inset: 0; z-index: 48; border: 0; padding: 0; background: rgba(0, 0, 0, 0.3); }
    .sheet {
      position: fixed; left: 8px; right: 8px; bottom: calc(var(--tab-h) + 8px); z-index: 49; display: grid; grid-template-columns: repeat(3, 1fr);
      gap: 6px; padding: 10px; border-radius: 20px; background: var(--surface); box-shadow: 0 8px 30px rgba(0, 0, 0, 0.2);
      animation: up 0.18s ease-out;
    }
    .cell {
      position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; min-height: 76px;
      border-radius: 14px; color: var(--ink); text-decoration: none; background: var(--surface-2);
    }
    .cell .label { font-size: 0.8rem; font-weight: 700; }
    .cell.on { color: var(--accent-text); background: var(--green-soft); }
  }
  @keyframes up { from { opacity: 0; transform: translateY(12px); } }
</style>
