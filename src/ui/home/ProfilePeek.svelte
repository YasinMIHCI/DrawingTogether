<script lang="ts">
  import { onMount } from 'svelte';
  import type { BouilleData } from '../../bouille/model';
  import BouilleImg from '../../components/BouilleImg.svelte';
  import { feed, friendState, openDirect, postImage, profileStats, relationTo, type Post, type ProfileStats, type Relation } from '../../social/api';
  import { auth } from '../../social/auth.svelte';
  import { reducedMotion } from '../../lib/motion.svelte';
  import { relativeTime } from '../../lib/time';
  import { settings } from '../../lib/settings.svelte';
  import { href } from '../../lib/router.svelte';
  import { t } from '../../lib/i18n/t.svelte';

  /**
   * Fiche d'une Bouille de la place (appui long) : la Bouille grandit depuis sa place, puis sa fiche apparaît
   * (nom, compteurs, dernier dessin, liens vers le profil et les messages). Les passants n'ont pas de profil.
   */
  let { bouille, img = null, name, id, username, me = false, from, narrow = false, onclose }: {
    bouille: BouilleData; name: string;
    /** Personnage dessiné (à la place de la Bouille) */
    img?: string | null;
    /** Identifiant du profil (absent pour un passant) */
    id?: string; username?: string; me?: boolean;
    /** Position de la Bouille sur l'écran au moment de l'appui */
    from: DOMRect; narrow?: boolean; onclose: () => void;
  } = $props();

  let hero = $state<HTMLElement>();
  let closeBtn = $state<HTMLButtonElement>();
  let stats = $state<ProfileStats | null>(null);
  let latest = $state<Post | null | undefined>(undefined);
  let latestImg = $state('');
  let relation = $state<Relation>('none');
  let loading = $state(true);

  const profileId = $derived(me ? auth.userId ?? undefined : id);
  const canSee = $derived(relation === 'self' || relation === 'friend');

  async function load(uid: string) {
    try {
      if (!me) relation = relationTo(await friendState(), uid);
      stats = await profileStats(uid);
      // Sans être amis : sa dernière publication publique, s'il y en a une (la base ne renvoie que ce qu'on peut voir)
      latest = (await feed({ owner: uid, limit: 6 })).find((p) => p.image_path) ?? null;
      if (latest?.image_path) latestImg = await postImage(latest.image_path).catch(() => '');
    } catch {
      latest = null;
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    if (me) relation = 'self';
    if (profileId) load(profileId);
    else loading = false;
    closeBtn?.focus({ preventScroll: true });
    // Zoom : la Bouille part de sa place sur la place et grandit jusqu'à sa position dans la fiche
    if (hero && !reducedMotion()) {
      const to = hero.getBoundingClientRect();
      const s = from.height / Math.max(1, to.height);
      hero.style.transform = `translate(${from.left + from.width / 2 - (to.left + to.width / 2)}px, ${from.bottom - to.bottom}px) scale(${s})`;
      hero.getBoundingClientRect();
      hero.style.transition = 'transform 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.15)';
      hero.style.transform = '';
    }
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onclose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });

  async function message() {
    if (profileId) location.hash = `#/messages/${await openDirect(profileId)}`;
  }
  const title = $derived(me ? t('peek.you', { name }) : name || t('peek.passer'));
</script>

<div class="peek" class:narrow role="dialog" aria-modal="true" aria-labelledby="peek-title">
  <button type="button" class="backdrop" tabindex="-1" aria-hidden="true" onclick={onclose}></button>
  <div class="layout">
    <div class="hero" bind:this={hero} style:width="{narrow ? 150 : 220}px" style:height="{narrow ? 196 : 290}px">
      <span class="spot" aria-hidden="true"></span>
      {#if img}<img class="drawn" src={img} alt="" draggable="false" />
      {:else}<BouilleImg {bouille} view="full" expr="happy" yaw={0.25} w={narrow ? 150 : 220} h={narrow ? 196 : 290} />{/if}
    </div>
    <section class="card panel soc">
      <button type="button" class="close" bind:this={closeBtn} onclick={onclose} aria-label={t('peek.close')}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" /></svg>
      </button>
      <h2 id="peek-title">{title}</h2>
      {#if username}<p class="muted">@{username}</p>{/if}

      {#if !profileId}
        <p class="muted">{me ? t('peek.offline') : t('peek.passerText')}</p>
        <div class="actions">
          {#if me}<a class="btn primary" href="#/bouille">{t('prof.editBouille')}</a>
          {:else}<a class="btn primary" href={href('friends')}>{t('peek.findFriends')}</a>{/if}
        </div>
      {:else}
        <dl class="stats" aria-busy={loading}>
          <div><dt>{t('peek.drawings')}</dt><dd>{stats ? stats.posts : '–'}</dd></div>
          <div><dt>{t('prof.friends')}</dt><dd>{stats ? stats.friends : '–'}</dd></div>
          <div><dt>{t('prof.likes')}</dt><dd>{stats ? stats.likes_given : '–'}</dd></div>
        </dl>

        <h3>{t('peek.latest')}</h3>
        {#if loading || latest === undefined}
          <div class="latest skeleton" aria-hidden="true"></div>
        {:else if latest}
          <a class="latest" href="#/post/{latest.id}">
            {#if latestImg}<img src={latestImg} alt={latest.title || t('peek.latest')} />{/if}
            <span class="meta">
              {#if latest.title}<b>{latest.title}</b>{/if}
              <span class="muted">{relativeTime(latest.created_at, settings.locale)} · ♥ {latest.likes}</span>
            </span>
          </a>
        {:else}
          <p class="muted">{canSee ? t('prof.postsEmpty') : t('prof.private')}</p>
        {/if}

        <div class="actions">
          {#if username}<a class="btn primary" href="#/u/{username}">{t('peek.profile')}</a>{/if}
          {#if relation === 'friend'}<button type="button" class="btn" onclick={message}>{t('fr.message')}</button>{/if}
          {#if me}<a class="btn" href="#/bouille">{t('prof.editBouille')}</a>{/if}
        </div>
      {/if}
    </section>
  </div>
</div>

<style>
  .peek {
    position: absolute; inset: 0; z-index: 9000; display: grid; place-items: center; align-content: safe center; padding: 16px; overflow-y: auto;
    background: rgba(30, 34, 31, 0.35); backdrop-filter: blur(3px); animation: fade 0.3s ease-out;
  }
  .backdrop { position: absolute; inset: 0; min-height: 100%; border: 0; padding: 0; background: none; cursor: default; }
  .layout { position: relative; display: grid; grid-template-columns: auto minmax(0, 340px); align-items: end; gap: 8px; max-width: 100%; }
  .narrow .layout { grid-template-columns: minmax(0, 340px); justify-items: center; gap: 0; }
  .hero { position: relative; transform-origin: 50% 100%; z-index: 1; }
  .narrow .hero { margin-bottom: -18px; }
  .drawn { object-fit: contain; object-position: 50% 100%; }
  .spot { position: absolute; left: 12%; right: 12%; bottom: 2%; height: 14px; border-radius: 50%; background: rgba(0, 0, 0, 0.18); }
  .hero :global(img), .hero :global(svg) { position: relative; display: block; width: 100%; height: 100%; }
  .card {
    position: relative; width: 100%; padding: 18px; display: grid; gap: 10px; align-self: center;
    animation: rise 0.35s 0.25s ease-out both;
  }
  h2 { margin: 0; padding-right: 36px; font-size: 1.35rem; line-height: 1.2; overflow-wrap: anywhere; }
  h3 { margin: 4px 0 0; font-size: 0.9rem; color: var(--ink-soft); }
  .close {
    position: absolute; top: 10px; right: 10px; width: 36px; height: 36px; border-radius: 50%; border: 0; display: grid; place-items: center;
    background: var(--surface-2); color: var(--ink); cursor: pointer;
  }
  .close svg { width: 18px; height: 18px; }
  .stats { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin: 0; }
  .stats div { background: var(--surface-2); border-radius: 12px; padding: 8px 6px; text-align: center; }
  .stats dt { font-size: 0.75rem; color: var(--ink-soft); }
  .stats dd { margin: 0; font-size: 1.25rem; font-weight: 800; }
  .latest { display: grid; grid-template-columns: 96px 1fr; gap: 10px; align-items: center; color: inherit; text-decoration: none; border-radius: 12px; padding: 6px; background: var(--surface-2); }
  .latest img { width: 96px; height: 72px; object-fit: contain; background: #fff; border-radius: 8px; }
  .latest .meta { display: grid; gap: 2px; min-width: 0; }
  .latest b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .skeleton { height: 84px; animation: pulse 1.2s ease-in-out infinite; }
  .actions { display: flex; flex-wrap: wrap; gap: 8px; }
  @keyframes fade { from { opacity: 0; } }
  @keyframes rise { from { opacity: 0; transform: translateY(14px); } }
  @keyframes pulse { 50% { opacity: 0.55; } }
  @media (prefers-reduced-motion: reduce) { .card, .peek { animation: none; } }
</style>
