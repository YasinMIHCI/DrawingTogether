<script lang="ts">
  import { addComment, deleteComment, deletePost, isModerator, listComments, listCommunities, reportPost, setHidden, setLike, type Comment, type Community, type Post, type ReportReason } from '../../social/api';
  import { auth } from '../../social/auth.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { relativeTime } from '../../lib/time';
  import { t } from '../../lib/i18n/t.svelte';
  import PlayerAvatar from '../../components/PlayerAvatar.svelte';
  import PostImage from './PostImage.svelte';
  import PostVideo from './PostVideo.svelte';
  import ShareDialog from './ShareDialog.svelte';
  import BouilleImg from '../../components/BouilleImg.svelte';
  import { parseBouille } from '../../bouille/model';

  import { isDayKey, themeName, themeOf } from '../../social/challenges';
  import type { Expression } from '../../bouille/render';
  import { ask, tell } from '../../lib/dialog.svelte';


  // Ma Bouille sur le bouton « Ouais ! » : contente quand j'ai aimé
  const myB = $derived(parseBouille(settings.bouille));

  /** Publication façon « bulle » : avatar à gauche, étiquette du pseudo, contenu, barre « Ouais ! ». */
  let { post, ondelete, compact = false }: { post: Post; ondelete?: () => void; compact?: boolean } = $props();
  let likes = $state(0);
  let liked = $state(false);
  let count = $state(0);
  $effect.pre(() => {
    likes = post.likes;
    liked = post.liked;
    count = post.comments;
  });
  const theme = $derived(post.challenge ? themeOf(post.challenge) : null);
  let comments = $state<Comment[] | null>(null);
  let community = $state<Community | null>(null);
  let mod = $state(false);
  let reporting = $state(false);
  let reported = $state(false);
  let hidden = $state(false);
  $effect.pre(() => {
    hidden = !!post.hidden;
  });
  $effect(() => {
    const id = post.community_id;
    if (id) listCommunities().then((l) => (community = l?.find((c) => c.id === id) ?? null));
    isModerator().then((m) => (mod = m));
  });
  async function report(reason: ReportReason) {
    reporting = false;
    await reportPost(post.id, reason).then(() => (reported = true)).catch(() => tell(t('acc.err.network')));
  }
  async function toggleHidden() {
    hidden = !hidden;
    await setHidden(post.id, hidden).catch(() => (hidden = !hidden));
  }
  let draft = $state('');
  // « Dessine ta version » et time-lapse (chargé seulement quand on le demande)
  let replying = $state(false);
  let replied = $state(false);
  let playing = $state(false);
  const name = $derived(post.owner?.display_name || post.owner?.username || '?');
  const mine = $derived(post.owner_id === auth.userId);

  async function toggleLike() {
    liked = !liked;
    likes += liked ? 1 : -1;
    try {
      await setLike(post.id, liked);
    } catch {
      liked = !liked;
      likes += liked ? 1 : -1;
    }
  }
  async function loadComments() {
    comments = await listComments(post.id);
    count = comments.length;
  }
  async function send(e: SubmitEvent) {
    e.preventDefault();
    if (!draft.trim()) return;
    await addComment(post.id, draft);
    draft = '';
    loadComments();
  }
</script>

<article class="post" class:compact>
  {#if !compact}
    <a class="who avatar-frame" href="#/u/{post.owner?.username}" aria-label={name}>
      <PlayerAvatar seed={post.owner_id} url={post.owner?.avatar_url} bouille={post.owner?.bouille} expr={(post.mood ?? 'neutral') as Expression} size={56} />
    </a>
  {/if}
  <div class="main">
    <div class="meta">
      <a class="tag" href="#/u/{post.owner?.username}">{name}</a>
      <span class="when">
        {#if post.is_public !== undefined && !post.community_id}
          <span class="aud" title={post.is_public ? t('feed.audience.publicHint') : t('feed.audience.friendsHint')}>{post.is_public ? '🌍' : '👥'} {post.is_public ? t('feed.badge.public') : t('feed.badge.friends')}</span>
        {/if}
        <time datetime={post.created_at}>{relativeTime(post.created_at, settings.locale)}</time>
      </span>
    </div>
    <div class="bubble">
      {#if community || hidden || theme}
        <p class="tags">
          {#if community}<a class="com" href="#/c/{community.id}">{community.icon} {settings.locale === 'fr' ? community.name_fr : community.name_en}</a>{/if}
          {#if theme}<a class="ch" href="#/c/defis">{isDayKey(post.challenge ?? '') ? '⚡' : '🏆'} {theme.icon} {themeName(theme, settings.locale)}</a>{/if}
          {#if hidden}<span class="hid">{t('mod.hidden')}</span>{/if}
        </p>
      {/if}
      {#if post.reply_to}
        <a class="re" href="#/post/{post.reply_to}">↪ {post.reply_owner ? t('feed.reply.to', { name: post.reply_owner.username }) : t('feed.reply.toPost')}</a>
      {/if}
      {#if post.title}<p class="topic">✎ {post.title}</p>{/if}
      {#if post.body}<p class="body">{post.body}</p>{/if}
      {#if post.image_path}
        {#if post.video_path}<PostVideo poster={post.image_path} video={post.video_path} width={post.width} height={post.height} alt={post.title} />
        {:else if playing && post.timelapse_path}<PostImage path={post.timelapse_path} width={post.width} height={post.height} alt={post.title} />
        {:else}<PostImage path={post.image_path} width={post.width} height={post.height} alt={post.title} />{/if}
      {/if}
      <div class="actions">
        <button class="yeah" class:on={liked} aria-pressed={liked} onclick={toggleLike} title={t('feed.like')}>
          {#if myB}<span class="me"><BouilleImg bouille={myB} view="head" expr={liked ? 'happy' : 'neutral'} w={24} h={24} /></span>
          {:else}<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="currentColor" fill-opacity=".18" stroke="currentColor" stroke-width="2"/><path d="M8.5 13.5q3.5 4 7 0" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="9" cy="10" r="1.3" fill="currentColor"/><circle cx="15" cy="10" r="1.3" fill="currentColor"/></svg>{/if}
          {t('feed.like')}{#if likes}<span class="n">{likes}</span>{/if}
        </button>
        <button class="yeah" class:on={!!comments} aria-expanded={!!comments} onclick={() => (comments ? (comments = null) : loadComments())}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 5h16v10H10l-4 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          {t('feed.commentAction')}{#if count}<span class="n">{count}</span>{/if}
        </button>
        {#if post.image_path}
          <button class="yeah" class:on={replied} onclick={() => (replying = true)} title={t('feed.reply.hint')}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            {t('feed.reply.title')}
          </button>
        {/if}
        {#if post.timelapse_path}
          <button class="yeah" class:on={playing} aria-pressed={playing} onclick={() => (playing = !playing)}>🎞️ {t('feed.timelapse.play')}</button>
        {/if}
        <span class="tools">
        {#if !mine}
          <span class="rep-wrap">
            <button class="count" class:done={reported} title={reported ? t('rep.done') : t('rep.title')} aria-label={t('rep.title')} aria-expanded={reporting} disabled={reported} onclick={() => (reporting = !reporting)}>
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 21V4M5 4h11l-2 4 2 4H5" fill={reported ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
            </button>
            {#if reporting}
              <span class="rep-menu" role="menu">
                {#each ['spam', 'offensive', 'other'] as const as r (r)}<button role="menuitem" onclick={() => report(r)}>{t(`rep.${r}`)}</button>{/each}
              </span>
            {/if}
          </span>
        {/if}
        {#if mod && !mine}
          <button class="count" title={hidden ? t('mod.unhide') : t('mod.hide')} onclick={toggleHidden}>{hidden ? '👁' : '🙈'}</button>
        {/if}
        {#if mine || mod}
          <button class="count del" title={t('feed.delete')} aria-label={t('feed.delete')} onclick={async () => { if (await ask(t('feed.deleteConfirm'), { ok: t('feed.delete'), danger: true })) { await deletePost(post).then(() => ondelete?.(), () => tell(t('acc.err.network'))); } }}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>
          </button>
        {/if}
        </span>
      </div>
      {#if comments}
        <ul class="comments">
          {#each comments as c (c.id)}
            <li>
              <span class="avatar-frame small"><PlayerAvatar seed={c.user_id} url={c.author?.avatar_url} bouille={c.author?.bouille} size={28} /></span>
              <p><a href="#/u/{c.author?.username}"><b>{c.author?.display_name || c.author?.username}</b></a> {c.body}
                <time>{relativeTime(c.created_at, settings.locale)}</time></p>
              {#if c.user_id === auth.userId || mine}
                <button class="x" aria-label={t('feed.delete')} onclick={async () => { await deleteComment(c.id); loadComments(); }}>×</button>
              {/if}
            </li>
          {/each}
        </ul>
        <form class="reply" onsubmit={send}>
          <input type="text" bind:value={draft} maxlength="500" placeholder={t('feed.comment')} aria-label={t('feed.comment')} />
          <button class="send">{t('msg.send')}</button>
        </form>
      {/if}
    </div>
  </div>
</article>
{#if replying}<ShareDialog reply={post} onclose={() => (replying = false)} ondone={() => (replied = true)} />{/if}

<style>
  .post { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 14px; align-items: start; min-width: 0; }
  .post.compact { grid-template-columns: 1fr; }
  .who { margin-top: 30px; text-decoration: none; }
  .main { min-width: 0; display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .meta { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 2px 8px; padding: 0 4px; }
  .tag { background: #5d6268; color: #fff; font-weight: 800; font-size: 0.82rem; padding: 2px 10px; border-radius: 9px; text-decoration: none; flex: 0 1 auto; min-width: 6em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  time { color: var(--ink-soft); font-size: 0.8rem; white-space: nowrap; }
  /* La date ne rétrécit jamais : c'est le pseudo qui se coupe (…), et la ligne passe à la suivante s'il le faut */
  .when { display: inline-flex; align-items: center; gap: 8px; flex-shrink: 0; margin-left: auto; }
  .aud { font-size: 0.75rem; font-weight: 700; color: var(--ink-soft); background: var(--surface-2); padding: 1px 8px; border-radius: 8px; white-space: nowrap; }
  .n { min-width: 20px; padding: 0 6px; border-radius: 10px; background: var(--surface); font-size: 0.78rem; text-align: center; }
  .bubble { position: relative; background: var(--surface); border: 1px solid var(--line); border-radius: 16px; box-shadow: var(--shadow); padding: 12px 14px 8px; display: grid; gap: 8px;
    /* Colonne bornée à la bulle : sans ça, la piste « auto » s'élargit au contenu (champ de commentaire, mot très long) et tout dépasse de la carte */
    grid-template-columns: minmax(0, 1fr); min-width: 0;
    /* Titre, texte, communauté, commentaires : un mot sans espace passe à la ligne au lieu de sortir de la carte */
    overflow-wrap: anywhere; }
  .post:not(.compact) .bubble::before {
    content: ''; position: absolute; left: -9px; top: 18px; width: 16px; height: 16px; background: var(--surface);
    border-left: 1px solid var(--line); border-bottom: 1px solid var(--line); transform: rotate(45deg); border-radius: 0 0 0 4px;
  }
  .tags { margin: 0; display: flex; gap: 6px; flex-wrap: wrap; }
  .com { font-size: 0.8rem; font-weight: 800; color: var(--blue-text); background: color-mix(in srgb, var(--blue) 14%, transparent); padding: 2px 10px; border-radius: 9px; text-decoration: none; }
  .ch { font-size: 0.8rem; font-weight: 800; color: #6b4a00; background: #fff4cc; padding: 2px 10px; border-radius: 9px; text-decoration: none; }
  .hid { font-size: 0.8rem; font-weight: 700; background: #ffe1dc; color: #8a1f0e; padding: 2px 8px; border-radius: 8px; }
  .rep-wrap { position: relative; }
  .count.done { color: var(--danger); }
  .rep-menu { position: absolute; right: 0; bottom: calc(100% + 4px); z-index: 5; display: grid; min-width: 170px; background: var(--surface); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); overflow: hidden; }
  .rep-menu button { font: inherit; text-align: left; padding: 8px 12px; border: 0; background: none; color: var(--ink); cursor: pointer; }
  .rep-menu button:hover { background: var(--surface-2); }
  .re { justify-self: start; font-size: 0.82rem; font-weight: 800; color: var(--accent-text); text-decoration: none; }
  .re:hover { text-decoration: underline; }
  .topic { margin: 0; color: var(--accent-text); font-weight: 800; font-size: 0.85rem; }
  .body { margin: 0; font-size: 1.05rem; white-space: pre-wrap; overflow-wrap: anywhere; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; border-top: 1px solid var(--line); margin: 0 -14px; padding: 6px 10px 0; }
  /* Signaler / masquer / supprimer : toujours collés à droite, même renvoyés à la ligne */
  .tools { display: inline-flex; align-items: center; gap: 2px; margin-left: auto; }
  .yeah { display: inline-flex; align-items: center; gap: 6px; font: inherit; font-weight: 800; font-size: 0.88rem; padding: 5px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--surface-2); color: var(--ink-soft); cursor: pointer; }
  .me { width: 24px; height: 24px; display: block; }
  .me :global(svg) { width: 100%; height: 100%; }
  .yeah.on { background: var(--green-soft); color: var(--accent-text); border-color: var(--green-bright); }
  .yeah:disabled { opacity: 0.5; cursor: default; }
  .count { display: inline-flex; align-items: center; gap: 4px; font: inherit; font-size: 0.88rem; font-weight: 700; color: var(--ink-soft); background: none; border: 0; padding: 4px 6px; border-radius: 8px; }
  button.count { cursor: pointer; }
  button.count:hover { background: var(--surface-2); }
  .del:hover { color: var(--danger); }
  .comments { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  .comments li { display: flex; gap: 8px; align-items: flex-start; min-width: 0; }
  .comments p { margin: 0; flex: 1; min-width: 0; overflow-wrap: anywhere; }
  .comments a { text-decoration: none; }
  .comments time { margin-left: 6px; font-size: 0.75rem; white-space: nowrap; }
  .avatar-frame.small { padding: 2px; border-radius: 10px; }
  .x { border: 0; background: none; color: var(--ink-soft); cursor: pointer; font-size: 1.1rem; }
  .reply { display: flex; gap: 6px; padding-bottom: 6px; }
  .reply input { flex: 1; min-width: 0; width: 0; font: inherit; color: var(--ink); padding: 8px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface-2); }
  .send { flex-shrink: 0; font: inherit; font-weight: 800; padding: 0 14px; border-radius: 10px; border: 0; background: var(--accent); color: var(--accent-ink); cursor: pointer; }
  @media (max-width: 640px) {
    .post { gap: 8px; }
    .who > :global(*), .who :global(svg), .who :global(img) { width: 40px !important; height: 40px !important; }
  }
</style>
