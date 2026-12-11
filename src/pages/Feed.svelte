<script lang="ts">
  import { feed, friendState, type Post } from '../social/api';
  import { auth } from '../social/auth.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import { href } from '../lib/router.svelte';
  import RequireAccount from '../ui/social/RequireAccount.svelte';
  import SocialAside from '../ui/social/SocialAside.svelte';
  import PostCard from '../ui/social/PostCard.svelte';
  import ShareDialog, { type ShareMode } from '../ui/social/ShareDialog.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import PlayerAvatar from '../components/PlayerAvatar.svelte';
  import { dayKey, themeName, themeOf, weekKey } from '../social/challenges';
  import { settings } from '../lib/settings.svelte';
  import { hasIncoming, takeIncoming, type Incoming } from '../lib/shareTarget';
  import { tell } from '../lib/dialog.svelte';
  const theme = themeOf(weekKey());
  const daily = themeOf(dayKey());

  const PAGE = 20;
  type Tab = 'global' | 'friends';
  let posts = $state<Post[] | null>(null);
  let more = $state(false);
  let error = $state<string | null>(null);
  /** Fenêtre de publication ouverte, sur ce mode (texte, petit dessin, dessin de la galerie) */
  let sharing = $state<ShareMode | null>(null);
  const tab = $derived<Tab>(settings.feedTab === 'friends' ? 'friends' : 'global');

  // « Global » : tout ce que je peux voir (publications publiques, salons, amis) ; « Amis » : mes publications et celles de mes amis
  let owners: string[] | null = null;
  let request = 0;
  async function refresh() {
    const n = ++request;
    const which = tab;
    error = null;
    try {
      if (which === 'friends') owners ??= [auth.userId!, ...(await friendState()).friends.map((f) => f.id)];
      const list = await feed({ limit: PAGE, ...(which === 'friends' ? { owners: owners! } : {}) });
      if (n !== request) return;
      posts = list;
      more = list.length === PAGE;
    } catch {
      if (n === request) error = t('acc.err.setupMissing');
    }
  }
  async function loadMore() {
    const n = request;
    const list = await feed({ limit: PAGE, before: posts?.at(-1)?.created_at, ...(tab === 'friends' ? { owners: owners! } : {}) });
    if (n !== request) return;
    posts = [...(posts ?? []), ...list];
    more = list.length === PAGE;
  }
  function setTab(next: Tab) {
    if (next === tab) return;
    settings.feedTab = next;
    posts = null;
    scrollTo({ top: 0 });
  }
  $effect(() => {
    void tab;
    if (auth.userId) refresh();
  });

  // Le bouton flottant « Publier » n'apparaît qu'une fois la zone de publication du haut sortie de l'écran
  let composer = $state<HTMLElement | null>(null);
  let composerVisible = $state(true);
  $effect(() => {
    if (!composer) return;
    const io = new IntersectionObserver(([e]) => (composerVisible = e.isIntersecting));
    io.observe(composer);
    return () => io.disconnect();
  });
  // Image, vidéo ou texte reçus du bouton « Partager » d'une autre appli (gardés jusqu'à la connexion)
  let incoming = $state.raw<Incoming | null>(null);
  let hashTick = $state(0);
  $effect(() => {
    const on = () => hashTick++;
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  });
  $effect(() => {
    void hashTick;
    if (!auth.userId || !hasIncoming()) return;
    history.replaceState(null, '', '#/feed');
    takeIncoming()
      .then((x) => {
        if (x) incoming = x;
        else tell(t('share.empty'));
      })
      .catch(() => tell(t('share.empty')));
  });
  const myBouille = $derived(settings.bouille ?? null);
  const myAvatar = $derived(auth.profile?.avatar_url ?? settings.avatarUrl);
</script>

<div class="withside">
<main class="soc">
  <h1 class="band">{t('feed.title')}</h1>
  <a class="challenge narrow-only" href="#/c/defis">⚡ {t('ch.feedBannerDay', { theme: `${daily.icon} ${themeName(daily, settings.locale)}` })} · 🏆 {theme.icon} {themeName(theme, settings.locale)} <span>→ {t('ch.participate')}</span></a>
  <RequireAccount topic="feed">
    <div class="tabs" role="tablist" aria-label={t('feed.tabs')}>
      <button role="tab" id="tab-global" aria-selected={tab === 'global'} aria-controls="feed-list" onclick={() => setTab('global')}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2" /><path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>
        <span><b>{t('feed.tab.global')}</b><small>{t('feed.tab.globalHint')}</small></span>
      </button>
      <button role="tab" id="tab-friends" aria-selected={tab === 'friends'} aria-controls="feed-list" onclick={() => setTab('friends')}>
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M8.5 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2 20c0-3.5 3-5.5 6.5-5.5S15 16.5 15 20M16 4.5a3.2 3.2 0 0 1 0 6.3M17.5 14.6c2.6.5 4.5 2.4 4.5 5.4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
        <span><b>{t('feed.tab.friends')}</b><small>{t('feed.tab.friendsHint')}</small></span>
      </button>
    </div>

    <section class="composer card" bind:this={composer} aria-label={t('feed.publish')}>
      <div class="ask">
        <PlayerAvatar url={myAvatar} bouille={myBouille} size={44} />
        <button class="field" onclick={() => (sharing = 'text')}>{t('feed.textPlaceholder')}</button>
      </div>
      <div class="quick">
        <button onclick={() => (sharing = 'draw')}><span aria-hidden="true">✏️</span>{t('feed.quick.draw')}</button>
        <button onclick={() => (sharing = 'gallery')}><span aria-hidden="true">🖼️</span>{t('feed.quick.gallery')}</button>
        <button onclick={() => (sharing = 'file')}><span aria-hidden="true">📎</span>{t('feed.quick.file')}</button>
        <a href={href('draw')}><span aria-hidden="true">🎨</span>{t('feed.quick.studio')}</a>
        <button class="go" onclick={() => (sharing = 'text')}>{t('feed.publish')}</button>
      </div>
    </section>

    {#if error}<p class="error">{error}</p>{/if}
    <div class="list" id="feed-list" role="tabpanel" aria-labelledby={tab === 'global' ? 'tab-global' : 'tab-friends'}>
      {#if posts === null && !error}<p class="muted loading">…</p>{/if}
      {#if posts && !posts.length}
        {#if tab === 'friends'}
          <EmptyState text={t('feed.empty.friends')}>
            <div class="row">
              <button class="btn primary" onclick={() => setTab('global')}>{t('feed.seeGlobal')}</button>
              <a class="btn" href={href('friends')}>{t('feed.addFriends')}</a>
            </div>
          </EmptyState>
        {:else}
          <EmptyState text={t('feed.empty.global')} expr="happy">
            <button class="btn primary" onclick={() => (sharing = 'text')}>{t('feed.publish')}</button>
          </EmptyState>
        {/if}
      {/if}
      {#each posts ?? [] as p (p.id)}
        <PostCard post={p} ondelete={refresh} />
      {/each}
    </div>
    {#if more}<button class="btn" style="justify-self: center" onclick={loadMore}>{t('feed.more')}</button>{/if}
  </RequireAccount>
</main>
<SocialAside />
</div>

{#if auth.userId && !composerVisible}
  <button class="publish" onclick={() => (sharing = 'text')}>
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
    {t('feed.publish')}
  </button>
{/if}

{#if sharing}<ShareDialog mode={sharing} onclose={() => (sharing = null)} ondone={refresh} />{/if}
{#if incoming}<ShareDialog file={incoming.file} text={incoming.text} onclose={() => (incoming = null)} ondone={refresh} />{/if}

<style>
  .challenge { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 10px 14px; border-radius: 14px; background: #fff4cc; color: #6b4a00; font-weight: 700; text-decoration: none; border: 1px solid #f2d27a; }
  .challenge span { font-weight: 800; }
  /* Onglets Global / Amis : toujours visibles en haut, on passe de l'un à l'autre en un clic */
  .tabs {
    position: sticky; top: 0; z-index: 20; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 6px;
    margin: 0 -6px; border-radius: 18px; background: color-mix(in srgb, var(--bg) 88%, transparent); backdrop-filter: blur(8px);
  }
  .tabs button {
    display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 56px; padding: 6px 10px;
    font: inherit; border-radius: 14px; border: 2px solid var(--line); background: var(--surface); color: var(--ink-soft); cursor: pointer; text-align: left;
  }
  .tabs button:hover { background: var(--surface-2); }
  .tabs span { display: grid; line-height: 1.15; min-width: 0; }
  .tabs b { font-size: 1.05rem; }
  .tabs small { font-size: 0.78rem; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .tabs [aria-selected='true'] { background: var(--green-soft); border-color: var(--green-bright); color: var(--accent-text); }
  .composer { gap: 10px; grid-template-columns: minmax(0, 1fr); }
  .ask { display: flex; align-items: center; gap: 10px; }
  .field {
    flex: 1; min-width: 0; min-height: 46px; padding: 0 16px; text-align: left; font: inherit; color: var(--ink-soft);
    border: 2px solid var(--line); border-radius: 23px; background: var(--surface-2); cursor: text; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .field:hover { border-color: var(--green-bright); }
  .quick { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .quick > * {
    display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 0 12px; font: inherit; font-weight: 700; font-size: 0.92rem;
    border: 0; border-radius: 12px; background: var(--surface-2); color: var(--ink); text-decoration: none; cursor: pointer;
  }
  .quick > *:hover { background: var(--green-soft); }
  .quick .go { margin-left: auto; background: var(--accent); color: var(--accent-ink); padding: 0 20px; }
  .quick .go:hover { background: var(--accent); filter: brightness(1.08); }
  .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; padding-bottom: 80px; }
  .loading { text-align: center; padding: 20px; }
  .publish {
    position: fixed; right: 16px; bottom: calc(var(--tab-h) + max(16px, env(safe-area-inset-bottom))); z-index: 30;
    display: inline-flex; align-items: center; gap: 8px; font: inherit; font-weight: 800; font-size: 1.05rem;
    padding: 14px 22px 14px 18px; border: 0; border-radius: 30px;
    background: var(--accent); color: var(--accent-ink); box-shadow: 0 4px 16px rgba(0, 0, 0, 0.25); cursor: pointer;
    animation: pop 0.18s ease-out;
  }
  .publish:hover { filter: brightness(1.08); }
  @keyframes pop { from { opacity: 0; transform: translateY(10px) scale(0.95); } }
  @media (max-width: 480px) {
    .tabs small { display: none; }
    .tabs button { min-height: 48px; }
    .quick > * { font-size: 0.85rem; padding: 0 10px; }
  }
</style>
