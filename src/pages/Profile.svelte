<script lang="ts">
  import {
    acceptFriend, feed, friendState, likedPosts, openDirect, profileByUsername, profileStats, relationTo, requestFriend,
    type Post, type ProfileStats, type PublicProfile, type Relation,
  } from '../social/api';
  import { auth } from '../social/auth.svelte';
  import { router, href } from '../lib/router.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import PlayerAvatar from '../components/PlayerAvatar.svelte';
  import RequireAccount from '../ui/social/RequireAccount.svelte';
  import PostCard from '../ui/social/PostCard.svelte';

  /** Page profil : en-tête (avatar, nom, bio, compteurs) et onglets Publications / Ouais !. */
  let profile = $state<PublicProfile | null | undefined>(undefined);
  let relation = $state<Relation>('none');
  let stats = $state<ProfileStats | null>(null);
  let tab = $state<'posts' | 'likes'>('posts');
  let posts = $state<Post[] | null>(null);
  let likes = $state<Post[] | null>(null);

  // Sans être amis, on voit quand même ses publications publiques (fil « Global ») : la base ne renvoie que celles-là
  const close = $derived(relation === 'self' || relation === 'friend');

  async function load() {
    profile = await profileByUsername(router.param).catch(() => null);
    if (!profile) return;
    try {
      relation = profile.id === auth.userId ? 'self' : relationTo(await friendState(), profile.id);
      stats = await profileStats(profile.id);
    } catch {
      /* compteurs indisponibles : le profil reste affiché */
    }
    posts = likes = null;
    await showTab(tab).catch(() => {});
  }
  async function showTab(which: 'posts' | 'likes') {
    tab = which;
    if (!profile) return;
    if (which === 'posts' && !posts) posts = await feed({ owner: profile.id });
    if (which === 'likes' && !likes) likes = await likedPosts(profile.id);
  }
  $effect(() => {
    void router.param;
    if (auth.userId) load();
  });
  async function message() {
    location.hash = `#/messages/${await openDirect(profile!.id)}`;
  }
  const list = $derived(tab === 'posts' ? posts : likes);
</script>

<main class="soc">
  <RequireAccount topic="friends" heading={`@${router.param}`}>
    {#if profile === undefined}<p class="muted" role="status">{t('common.loading')}</p>
    {:else if profile === null}<p class="muted">{t('prof.notFound')}</p>
    {:else if profile}
      <section class="head panel">
        <div class="top">
          <span class="avatar-frame big"><PlayerAvatar seed={profile.id} url={profile.avatar_url} bouille={profile.bouille} size={96} /></span>
          <div class="id">
            <h1 class:long={(profile.display_name || profile.username).length > 14}>{profile.display_name || profile.username}</h1>
            <p class="muted">@{profile.username}</p>
            {#if profile.bio}<p class="bio">{profile.bio}</p>{/if}
          </div>
        </div>
        <div class="row actions">
          {#if relation === 'self'}
            <a class="btn" href="#/bouille">{t('prof.editBouille')}</a>
            <a class="btn" href={href('account')}>{t('prof.editProfile')}</a>
          {:else if relation === 'friend'}<button class="btn primary" onclick={message}>{t('fr.message')}</button>
          {:else if relation === 'outgoing'}<span class="muted">{t('fr.sent')}</span>
          {:else if relation === 'incoming'}<button class="btn primary" onclick={async () => { await acceptFriend(profile!.id); load(); }}>{t('fr.accept')}</button>
          {:else}<button class="btn primary" onclick={async () => { await requestFriend(profile!.id); load(); }}>{t('fr.add')}</button>{/if}
        </div>
        {#if stats}
          <dl class="stats">
            <div><dt>{t('prof.friends')}</dt><dd>{stats.friends}</dd></div>
            <div><dt>{t('prof.postsCount')}</dt><dd>{stats.posts}</dd></div>
            <div><dt>{t('prof.likes')}</dt><dd>{stats.likes_given}</dd></div>
          </dl>
        {/if}
      </section>

      {#if !close}<p class="muted">{t('prof.publicOnly')}</p>{/if}
        <div class="tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'posts'} onclick={() => showTab('posts')}>
            {t('prof.posts')} {#if stats}<span class="n">{stats.posts}</span>{/if}
          </button>
          <button role="tab" aria-selected={tab === 'likes'} onclick={() => showTab('likes')}>
            {t('prof.likes')} {#if stats}<span class="n">{stats.likes_given}</span>{/if}
          </button>
        </div>
        {#if list && !list.length}<p class="muted">{tab === 'posts' ? t('prof.postsEmpty') : t('prof.likesEmpty')}</p>{/if}
        <div class="list">
          {#each list ?? [] as p (p.id)}<PostCard post={p} ondelete={load} />{/each}
        </div>
    {/if}
  </RequireAccount>
</main>

<style>
  /* Colonne bornée au panneau : un long pseudo ne doit jamais l'élargir */
  .head { padding: 16px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; }
  .top { display: flex; gap: 16px; align-items: center; min-width: 0; }
  .big { padding: 4px; border-radius: 18px; }
  .id { min-width: 0; overflow-wrap: anywhere; }
  h1 { font-size: 1.4rem; line-height: 1.2; }
  /* Pseudo long : un peu plus petit plutôt que coupé au milieu ; la coupure reste le dernier recours */
  h1.long { font-size: 1.2rem; }
  @media (max-width: 480px) {
    .top { gap: 12px; }
    .big > :global(*), .big :global(svg), .big :global(img) { width: 72px !important; height: 72px !important; }
    h1.long { font-size: 1.1rem; }
  }
  .bio { margin: 6px 0 0; white-space: pre-wrap; }
  .actions a { text-decoration: none; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); margin: 0 -16px -16px; border-top: 1px solid var(--line); }
  .stats div { padding: 10px 16px; }
  .stats div + div { border-left: 1px solid var(--line); }
  dt { font-size: 0.8rem; color: var(--ink-soft); }
  dd { margin: 0; font-weight: 800; font-size: 1.15rem; }
  .tabs { display: grid; grid-template-columns: 1fr 1fr; border-radius: 12px; overflow: hidden; border: 1px solid var(--line); box-shadow: var(--shadow); }
  .tabs button { display: flex; align-items: center; justify-content: space-between; gap: 8px; font: inherit; font-weight: 800; padding: 10px 14px; border: 0; background: var(--surface); color: var(--ink); cursor: pointer; }
  .tabs [aria-selected='true'] { background: linear-gradient(var(--green-bright), var(--accent)); color: #fff; }
  .n { min-width: 34px; padding: 1px 8px; border-radius: 8px; background: rgba(0, 0, 0, 0.18); color: #fff; font-size: 0.8rem; text-align: center; }
  .tabs [aria-selected='false'] .n { background: #8f959b; }
  .list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 18px; }
</style>
