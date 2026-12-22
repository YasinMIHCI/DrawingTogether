<script lang="ts">
  import { href, parentRoute, router, type Route } from '../lib/router.svelte';
  import { modal } from '../lib/modal';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import type { Key } from '../lib/i18n/i18n.svelte';
  import { auth } from '../social/auth.svelte';
  import { social } from '../social/store.svelte';
  import Avatar from './Avatar.svelte';
  import { parseBouille } from '../bouille/model';
  import BouilleImg from './BouilleImg.svelte';
  import NavIcon, { type NavIconName } from './NavIcon.svelte';

  const meHref = $derived(auth.profile ? `#/u/${auth.profile.username}` : href('account'));
  const meOn = $derived(router.route === 'account' || router.route === 'bouille' || (router.route === 'u' && router.param === auth.profile?.username));
  const url = $derived(auth.profile?.avatar_url ?? settings.avatarUrl);
  const mine = $derived(settings.bouille ? parseBouille(settings.bouille) : null);

  /** Barre de navigation à gauche (ordinateur, tablette et téléphone). */
  const items: { route: Route; label: Key; icon: NavIconName; badge?: () => number; also?: Route[] }[] = [
    { route: 'home', label: 'nav.home', icon: 'home', also: ['draw'] },
    { route: 'shared', label: 'nav.shared', icon: 'shared' },
    { route: 'games', label: 'home.games.title', icon: 'games' },
    { route: 'feed', label: 'nav.feed', icon: 'feed' },
    { route: 'communities', label: 'nav.communities', icon: 'communities', also: ['c'] },
    { route: 'friends', label: 'nav.friends', icon: 'friends', badge: () => social.requests },
    { route: 'messages', label: 'nav.messages', icon: 'messages', badge: () => social.unread },
    { route: 'notifications', label: 'nav.notifications', icon: 'notifications', badge: () => social.notifications, also: ['post'] },
    { route: 'gallery', label: 'nav.gallery', icon: 'gallery' },
    { route: 'settings', label: 'nav.settings', icon: 'settings', also: ['pen-test'] },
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
  function back() {
    location.hash = href(parentRoute(router.route, router.param));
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
    <NavIcon name="draw" size={30} />
    <span class="label">{t('nav.draw')}</span>
  </a>
  <div class="list">
    {#each items as i (i.route)}
      {@const n = i.badge?.() ?? 0}
      <a class="item" class:on={active(i)} href={href(i.route)} aria-current={active(i) ? 'page' : undefined} data-tip={TIP[i.route]}>
        <span class="ico">
          <NavIcon name={i.icon} size={32} />
          {#if n}<span class="dot">{n > 99 ? '99+' : n}</span>{/if}
        </span>
        <span class="label">{t(i.label)}</span>
      </a>
    {/each}
    {#if mod}
      <a class="item" class:on={router.route === 'moderation'} href={href('moderation')}>
        <span class="ico"><NavIcon name="moderation" size={32} /></span>
        <span class="label">{t('nav.moderation')}</span>
      </a>
    {/if}
  </div>
  <button class="item back" onclick={back} disabled={router.route === 'home'}>
    <span class="ico"><NavIcon name="back" size={30} /></span>
    <span class="label">{t('nav.back')}</span>
  </button>
</nav>

{#snippet icon(name: NavIconName, n = 0)}
  <span class="ico">
    <NavIcon {name} size={28} />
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
        <span class="plus"><NavIcon name="draw" size={30} /></span>
        <span class="label">{t('nav.draw')}</span>
      </a>
    {/if}
  {/each}
  <a class="tab" class:on={meOn && !moreOpen} href={meHref} aria-current={meOn ? 'page' : undefined}>
    <span class="ico me-ico">{#if mine}<span class="bq small"><BouilleImg bouille={mine} view="head" w={28} h={28} /></span>{:else}<Avatar id={settings.avatar} {url} size={28} />{/if}</span>
    <span class="label">{auth.profile ? t('nav.me') : t('nav.account')}</span>
  </a>
  <button type="button" class="tab" class:on={moreOn || moreOpen} aria-expanded={moreOpen} aria-controls="more-sheet" onclick={() => (moreOpen = !moreOpen)}>
    {@render icon('more', moreOpen ? 0 : moreBadge)}
    <span class="label">{t('nav.more')}</span>
  </button>
</nav>
{#if moreOpen}
  <button type="button" class="sheet-bg" tabindex="-1" aria-hidden="true" onclick={() => (moreOpen = false)}></button>
  <div class="sheet" id="more-sheet" role="dialog" aria-label={t('nav.more')} use:modal={() => (moreOpen = false)}>
    {#each more as i (i.route)}
      <a class="cell" class:on={active(i)} href={href(i.route)} aria-current={active(i) ? 'page' : undefined}>
        {@render icon(i.icon, i.badge?.() ?? 0)}
        <span class="label">{t(i.label)}</span>
      </a>
    {/each}
    {#if mod}
      <a class="cell" class:on={router.route === 'moderation'} href={href('moderation')}>
        {@render icon('moderation')}
        <span class="label">{t('nav.moderation')}</span>
      </a>
    {/if}
  </div>
{/if}

<style>
  .side {
    position: fixed; left: 0; top: 0; bottom: 0; width: var(--side-w);
    display: flex; flex-direction: column;
    background: var(--surface); border-right: 2px solid var(--line);
    padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom);
    overflow: hidden auto; scrollbar-width: none;
  }
  .list { flex: 1; display: flex; flex-direction: column; }
  .item {
    position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px;
    flex: 1 0 58px; max-height: 84px; padding: 4px; text-decoration: none; color: var(--ink-soft);
    margin: 1px 8px; border: 0; border-radius: 14px; background: none; font: inherit; cursor: pointer; text-align: center;
  }
  .item:hover { background: var(--surface-2); }
  .item.on { color: var(--accent-text); background: var(--green-soft); }
  .item:hover :global(.navicon), .tab:active :global(.navicon) { transform: rotate(-6deg) scale(1.08); }
  .bq { display: block; width: 40px; height: 40px; background: #f4efe2; border-radius: 11px; }
  .bq :global(svg) { width: 100%; height: 100%; }
  .ico { position: relative; display: grid; place-items: center; }
  .label { font-size: 0.74rem; font-weight: 700; line-height: 1.15; }
  .cta .label, .list .label { font-family: var(--font-title); }
  .me { flex: none; min-height: 80px; }
  .sheet { outline: none; }
  .dot { position: absolute; top: -6px; right: -12px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: #e0352b; color: #fff; font-size: 0.72rem; font-weight: 800; display: grid; place-items: center; box-shadow: 0 0 0 2px var(--surface); }
  /* « Dessiner » : l'action principale du site, toujours visible */
  .cta {
    display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; margin: 10px 10px 8px; min-height: 64px;
    border: 2.5px solid var(--outline); border-radius: 18px 14px 19px 13px; background: var(--accent); color: var(--accent-ink); text-decoration: none; box-shadow: 0 3px 0 var(--outline);
  }
  .cta:hover { filter: brightness(1.08); }
  .cta:active { transform: translateY(2px); box-shadow: 0 1px 0 var(--outline); }
  .cta .label { font-size: 0.8rem; font-weight: 800; }
  .back { flex: none; min-height: 60px; margin-bottom: 8px; }
  .back:disabled { opacity: 0.45; cursor: default; background: none; }

  /* Grand écran : libellés à côté des icônes */
  @media (min-width: 1100px) {
    .item { flex-direction: row; justify-content: flex-start; gap: 12px; flex: 0 1 54px; min-height: 44px; padding: 3px 12px; }
    .label { font-size: 1rem; }
    .me { flex: none; min-height: 70px; }
    .back { min-height: 52px; }
    .cta { flex-direction: row; gap: 10px; min-height: 52px; margin: 12px 14px 10px; }
    .cta .label { font-size: 1.05rem; }
  }
  /* Tablette couchée, petite fenêtre : tout le menu tient sans défiler */
  @media (max-width: 1099px) and (max-height: 860px) {
    .side :global(.navicon) { width: 24px; height: 24px; }
    .label { font-size: 0.69rem; white-space: nowrap; letter-spacing: -0.01em; }
    .item { flex-basis: 46px; gap: 1px; padding: 2px; }
    .me { min-height: 64px; }
    .cta { flex: none; min-height: 50px; margin: 4px 10px; }
    .back { min-height: 46px; margin-bottom: 4px; }
  }
  /* Téléphone : onglets en bas à la place de la barre latérale */
  .tabs, .sheet, .sheet-bg { display: none; }
  @media (max-width: 640px) {
    .side { display: none; }
    .tabs {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 50; display: grid; grid-template-columns: repeat(6, minmax(min-content, 1fr));
      height: var(--tab-h); padding-bottom: env(safe-area-inset-bottom);
      background: var(--surface); border-top: 2px solid var(--line);
    }
    .tab {
      position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; min-width: 0;
      color: var(--ink-soft); text-decoration: none; border: 0; background: none; font: inherit; cursor: pointer; padding: 4px 1px;
      -webkit-tap-highlight-color: transparent;
    }
    .tab .label { font-size: 0.75rem; letter-spacing: -0.02em; white-space: nowrap; }
    .tab.on { color: var(--accent-text); }
    .tab.on .ico::after { content: ''; position: absolute; inset: -4px -12px; border-radius: 14px; background: var(--green-soft); z-index: -1; }
    .ico { z-index: 0; }
    .me-ico { width: 28px; height: 28px; }
    .bq.small { width: 28px; height: 28px; border-radius: 8px; }
    .tab .dot { top: -6px; right: -14px; }
    .tab.draw { color: var(--accent-text); }
    .plus {
      display: grid; place-items: center; width: 48px; height: 48px; margin-top: -20px; border: 2.5px solid var(--outline); border-radius: 50%;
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
