<script lang="ts">
  import { feed, type Post } from '../social/api';
  import { auth } from '../social/auth.svelte';
  import { href, router } from '../lib/router.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import RequireAccount from '../ui/social/RequireAccount.svelte';
  import PostCard from '../ui/social/PostCard.svelte';

  /** Une seule publication (lien depuis une notification). */
  let post = $state<Post | null | undefined>(undefined);
  // « Dessine ta version » : les réponses en dessin des autres
  let replies = $state<Post[]>([]);
  $effect(() => {
    const id = router.param;
    if (!auth.userId || !id) return;
    feed({ ids: [id], limit: 1 }).then((l) => (post = l[0] ?? null)).catch(() => (post = null));
    feed({ replyTo: id, limit: 30 }).then((l) => (replies = l)).catch(() => (replies = []));
  });
</script>

<main class="soc">
  <RequireAccount topic="feed" heading={t('nav.feed')}>
    {#if post === undefined}<p class="muted" role="status">{t('common.loading')}</p>
    {:else if post === null}<p class="muted">{t('post.notFound')}</p>
    {:else if post}
      <!-- Supprimée : retour au fil (history.back() pouvait sortir du site quand on arrivait par une notification) -->
      <PostCard {post} ondelete={() => (location.hash = href('feed'))} />
      {#if replies.length}
        <h2 class="versions">{t('feed.reply.versions', { n: String(replies.length) })}</h2>
        <div class="list">
          {#each replies as r (r.id)}<PostCard post={r} ondelete={() => (replies = replies.filter((x) => x.id !== r.id))} />{/each}
        </div>
      {/if}
    {/if}
  </RequireAccount>
</main>

<style>
  .versions { font-size: 1.05rem; margin: 22px 0 10px; }
  .list { display: grid; gap: 18px; }
</style>
