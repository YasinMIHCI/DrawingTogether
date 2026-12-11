<script lang="ts">
  import { fade } from 'svelte/transition';
  import Sidebar from './components/Sidebar.svelte';
  import MessageBubbles from './components/MessageBubbles.svelte';
  import UpdateBanner from './components/UpdateBanner.svelte';
  import DialogHost from './components/DialogHost.svelte';
  import Home from './pages/Home.svelte';
  import { router, type Route } from './lib/router.svelte';
  import { t } from './lib/i18n/t.svelte';
  import type { Key } from './lib/i18n/i18n.svelte';
  import { settings } from './lib/settings.svelte';
  import { uiStyle } from './lib/screen.svelte';
  import { appChrome } from './lib/appChrome.svelte';
  import { reducedMotion } from './lib/motion.svelte';
  import { auth, initAuth } from './social/auth.svelte';
  import { startSocial } from './social/store.svelte';
  import { swipeNav } from './lib/swipeNav';

  initAuth();
  // Compteurs et messages en direct une fois connecté (Supabase n'est chargé que si un compte existe)
  $effect(() => {
    if (!auth.ready) return;
    void auth.userId;
    startSocial();
    // Galerie sauvegardée dans le compte : chargée seulement si l'option est activée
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
    tools: () => import('./pages/Tools.svelte'),
    class: () => import('./pages/Classroom.svelte'),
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

  // Titre de l'onglet : la page en cours, puis le nom du site (historique, onglets, lecteurs d'écran)
  const TITLES: Partial<Record<Route, Key>> = {
    draw: 'home.draw.title', shared: 'home.shared.title', games: 'home.games.title', gallery: 'home.gallery.title', settings: 'nav.settings',
    account: 'nav.account', friends: 'nav.friends', messages: 'nav.messages', feed: 'nav.feed', post: 'post.title', bouille: 'bou.title',
    notifications: 'nav.notifications', communities: 'nav.communities', c: 'nav.communities', moderation: 'nav.moderation',
    'pen-test': 'pen.title', tools: 'where.title', class: 'class.title',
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

{#if chrome}<Sidebar />{/if}
{#key router.route === 'draw' || router.route === 'u' || router.route === 'post' || router.route === 'c' ? `${router.route}/${router.param}` : router.route}
  <div class="page" class:chrome class:tiled-bg={chrome} use:swipeNav={swipeTabs} in:fade={{ duration: reducedMotion() ? 0 : 160 }}>
    {#if loader}
      {#await loader then mod}
        <mod.default />
      {:catch}
        <!-- Hors ligne, ou fichiers remplacés par une nouvelle version du site : plutôt qu'une page blanche -->
        <div class="load-failed" role="alert">
          <p>{t('load.failed')}</p>
          <button type="button" onclick={() => location.reload()}>{t('load.retry')}</button>
        </div>
      {/await}
    {:else}
      <Home />
    {/if}
  </div>
{/key}
{#if auth.userId}<MessageBubbles />{/if}
<UpdateBanner />
<DialogHost />

<style>
  .page { display: block; }
  .load-failed { max-width: 420px; margin: 40px auto; padding: 20px; display: grid; gap: 12px; justify-items: center; text-align: center; border-radius: var(--radius); background: var(--surface); box-shadow: var(--shadow); }
  .load-failed p { margin: 0; }
  .load-failed button { font: inherit; font-weight: 700; min-height: 44px; padding: 0 18px; border: 0; border-radius: 12px; background: var(--accent); color: var(--accent-ink); cursor: pointer; }
  .page.chrome { margin-left: var(--side-w); min-height: 100dvh; padding-top: max(12px, env(safe-area-inset-top)); padding-bottom: var(--tab-h); }
</style>
