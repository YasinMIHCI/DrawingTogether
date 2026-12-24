<script lang="ts">
  import { untrack } from 'svelte';
  import { fade } from 'svelte/transition';
  import Sidebar from './components/Sidebar.svelte';
  import MessageBubbles from './components/MessageBubbles.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import AskHost from './components/AskHost.svelte';
  import RewardPop from './ui/bouille/RewardPop.svelte';
  import { listDrawings } from './lib/gallery';
  import { seedProgress } from './lib/progress.svelte';
  import NavIcon from './components/NavIcon.svelte';
  import Home from './pages/Home.svelte';
  import { href, parentRoute, router, type Route } from './lib/router.svelte';
  import { t } from './lib/i18n/t.svelte';
  import type { Key } from './lib/i18n/i18n.svelte';
  import { settings } from './lib/settings.svelte';
  import { uiStyle } from './lib/screen.svelte';
  import { appChrome } from './lib/appChrome.svelte';
  import { reducedMotion } from './lib/motion.svelte';
  import { auth, initAuth } from './social/auth.svelte';
  import { startSocial } from './social/store.svelte';
  import { swipeNav } from './lib/swipeNav';
  import { initScroll } from './lib/scroll';

  initAuth();
  initScroll();
  listDrawings().then((l) => seedProgress(l.map((d) => d.id))).catch(() => {});
  // Compteurs et messages en direct une fois connecté (Supabase n'est chargé que si un compte existe)
  $effect(() => {
    if (!auth.ready) return;
    void auth.userId;
    startSocial();
    // Galerie sauvegardée dans le compte : chargée seulement si l'option est activée
    if (auth.userId && untrack(() => settings.push)) import('./lib/push').then((m) => m.refreshPush(untrack(() => settings.locale)));
    if (auth.userId && settings.cloudGallery) import('./lib/cloudGallery.svelte').then((m) => m.startCloudGallery());
  });

  // Pages chargées à la demande : l'accueil s'affiche plus vite
  const pages = {
    draw: () => import('./pages/Draw.svelte'),
    shared: () => import('./pages/Shared.svelte'),
    games: () => import('./pages/Games.svelte'),
    gallery: () => import('./pages/Gallery.svelte'),
    settings: () => import('./pages/Settings.svelte'),
    'pen-test': () => import('./pages/PenTest.svelte'),
    account: () => import('./pages/Account.svelte'),
    friends: () => import('./pages/Friends.svelte'),
    messages: () => import('./pages/Messages.svelte'),
    feed: () => import('./pages/Feed.svelte'),
    u: () => import('./pages/Profile.svelte'),
    bouille: () => import('./pages/Bouille.svelte'),
    notifications: () => import('./pages/Notifications.svelte'),
    post: () => import('./pages/Post.svelte'),
    communities: () => import('./pages/Communities.svelte'),
    c: () => import('./pages/Community.svelte'),
    moderation: () => import('./pages/Moderation.svelte'),
    week: () => import('./pages/Week.svelte'),
  } as const;
  // Téléphone : glisser de côté pour passer d'un onglet du bas à l'autre (Accueil, Fil, Messages, Moi)
  const swipeTabs = {
    current() {
      const r = router.route;
      if (r === 'home') return 0;
      if (r === 'feed') return 1;
      if (r === 'messages' && !router.param) return 2;
      if (r === 'account' || (r === 'u' && !!auth.profile && router.param === auth.profile.username)) return 3;
      return -1;
    },
    target(i: number) {
      const me = auth.profile ? `#/u/${auth.profile.username}` : '#/account';
      return ['#/', '#/feed', '#/messages', me][i] ?? null;
    },
  };
  const chrome = $derived(router.route !== 'draw' && !appChrome.fullscreen);
  const loader = $derived(router.route === 'home' ? null : pages[router.route]());

  // Téléphone : lien vers la page du dessus (l'ordinateur a « Retour » dans la barre de gauche)
  const TABS: Route[] = ['home', 'feed', 'messages', 'account', 'bouille', 'draw'];
  const up = $derived(TABS.includes(router.route) || (router.route === 'u' && router.param === auth.profile?.username) ? null : parentRoute(router.route, router.param));
  const UP_LABEL: Partial<Record<Route, Key>> = { home: 'nav.home', feed: 'nav.feed', communities: 'nav.communities', friends: 'nav.friends', settings: 'nav.settings' };

  // Lecteurs d'écran et clavier : une nouvelle page est annoncée et la lecture reprend à son début
  let pageEl = $state<HTMLElement>();
  let first = true;
  $effect(() => {
    void router.route;
    void router.param;
    if (first) return void (first = false);
    if (router.route !== 'draw' && (!document.activeElement || document.activeElement === document.body || document.activeElement.closest('nav'))) pageEl?.focus({ preventScroll: true });
  });

  // Titre de l'onglet : la page en cours, puis le nom du site (historique, onglets, lecteurs d'écran)
  const TITLES: Partial<Record<Route, Key>> = {
    draw: 'home.draw.title', shared: 'home.shared.title', games: 'home.games.title', gallery: 'home.gallery.title', settings: 'nav.settings',
    account: 'nav.account', friends: 'nav.friends', messages: 'nav.messages', feed: 'nav.feed', post: 'nav.feed', bouille: 'bou.title',
    notifications: 'nav.notifications', communities: 'nav.communities', c: 'nav.communities', moderation: 'nav.moderation', week: 'ch.thisWeek',
  };
  $effect(() => {
    const key = TITLES[router.route];
    const page = router.route === 'u' && router.param ? `@${router.param}` : key ? t(key) : '';
    document.title = page ? `${page} · ${t('app.name')}` : t('app.name');
  });

  $effect(() => {
    const root = document.documentElement;
    root.lang = settings.locale;
    root.dataset.ui = uiStyle();
    if (settings.theme === 'auto') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
    root.dataset.motion = reducedMotion() ? 'reduce' : 'full';
  });
</script>

{#if chrome}
  <button type="button" class="skip" onclick={() => pageEl?.focus()}>{t('nav.skip')}</button>
  <Sidebar />
{/if}
{#key router.route === 'draw' || router.route === 'u' || router.route === 'post' || router.route === 'c' ? `${router.route}/${router.param}` : router.route}
  <div class="page" bind:this={pageEl} tabindex="-1" class:chrome class:tiled-bg={chrome} use:swipeNav={swipeTabs} in:fade={{ duration: reducedMotion() ? 0 : 160 }}>
    {#if chrome && up}<a class="up" href={href(up)}><NavIcon name="back" size={20} /> {t(UP_LABEL[up] ?? 'nav.back')}</a>{/if}
    {#if loader}
      {#await loader}
        <p class="wait" role="status"><i aria-hidden="true"></i><span>{t('page.loading')}</span></p>
      {:then mod}
        <mod.default />
      {:catch}
        <div class="failed" role="alert">
          <p>{t('page.failed')}</p>
          <!-- Recharger : le navigateur garde l'échec en mémoire, et une mise à jour du site change les fichiers -->
          <button type="button" class="btn primary" onclick={() => location.reload()}>{t('page.retry')}</button>
        </div>
      {/await}
    {:else}
      <Home />
    {/if}
  </div>
{/key}
{#if auth.userId}<MessageBubbles />{/if}
<UpdateBanner />
<RewardPop />
<AskHost />

<style>
  .page { display: block; outline: none; }
  .skip { position: fixed; left: 12px; top: 12px; z-index: 100; padding: 12px 18px; border: 2.5px solid var(--outline); border-radius: 12px; background: var(--surface); color: var(--ink); font-weight: 700; }
  .skip:not(:focus-visible) { opacity: 0; pointer-events: none; }
  .up { display: none; }
  @media (max-width: 640px) {
    .up { display: inline-flex; align-items: center; gap: 6px; min-height: 44px; margin: -4px 0 0 12px; padding: 0 12px 0 6px; color: var(--ink-soft); font-weight: 700; text-decoration: none; }
  }
  /* Rien pendant le premier quart de seconde : la plupart des pages arrivent avant */
  .wait { display: grid; justify-items: center; gap: 12px; margin: 0; padding: 22vh 16px 0; color: var(--ink-soft); font-weight: 700; animation: appear 0.2s 0.25s both; }
  .wait i { width: 38px; height: 38px; border-radius: 50%; border: 5px solid var(--line); border-top-color: var(--accent); animation: spin 0.9s linear infinite; }
  @keyframes appear { from { opacity: 0; } }
  @keyframes spin { to { rotate: 1turn; } }
  .failed { display: grid; justify-items: center; gap: 14px; padding: 20vh 16px 0; text-align: center; }
  .failed p { margin: 0; max-width: 36ch; font-weight: 600; }
  .failed .btn { min-height: 46px; padding: 0 20px; border: 2px solid var(--outline); border-radius: 12px; background: var(--accent); color: var(--accent-ink); font-weight: 700; box-shadow: 0 2px 0 var(--outline); cursor: pointer; }
  .page.chrome { margin-left: var(--side-w); min-height: 100dvh; padding-top: max(12px, env(safe-area-inset-top)); padding-bottom: var(--tab-h); }
</style>
