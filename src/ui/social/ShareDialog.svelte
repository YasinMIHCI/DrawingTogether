<script lang="ts" module>
  export type ShareMode = 'text' | 'draw' | 'gallery';
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { createPost, listCommunities, myConversations, sendMessage, type Community, type ConversationSummary } from '../../social/api';
  import { settings } from '../../lib/settings.svelte';
  import { parseBouille } from '../../bouille/model';
  import { EXPRESSIONS, renderBouille, type Expression } from '../../bouille/render';
  import { themeName, themeOf } from '../../social/challenges';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { drawingImage, listDrawings, loadThumb, thumbnail, type DrawingInfo } from '../../lib/gallery';
  import { Editor } from '../../engine/editor';
  import { t } from '../../lib/i18n/t.svelte';
  import SimpleEditor from '../games/SimpleEditor.svelte';

  /**
   * Publier : texte, petit dessin fait sur place, ou dessin de la galerie ; pour tout le monde (fil « Global ») ou
   * pour mes amis, dans un salon et/ou en message. `mode` : onglet ouvert au départ.
   */
  let { drawingId = null, snapshot = null, conversation = null, community = null, challenge = null, mode: startMode = 'text', onclose, ondone }: {
    drawingId?: string | null;
    /** Image déjà prête à publier (ex. la toile partagée), à la place d'un dessin de la galerie */
    snapshot?: (() => Promise<Picture | null>) | null;
    conversation?: string | null; community?: string | null; challenge?: string | null;
    mode?: ShareMode; onclose: () => void; ondone?: (postId: string) => void;
  } = $props();
  type Picture = { png: Blob; width: number; height: number };
  let snap: Picture | null = null;
  const fixed = $derived(!!drawingId || !!snapshot);
  let mood = $state<Expression>('neutral');
  const myB = $derived(parseBouille(settings.bouille));
  const theme = $derived(challenge ? themeOf(challenge) : null);
  let communities = $state<Community[]>([]);
  let room = $state<string>('');

  type Mode = ShareMode;
  let mode = $state<Mode>('text');
  let chosen = $state<string | null>(null);
  let drawings = $state<DrawingInfo[] | null>(null);
  let thumbs = $state<Record<string, string>>({});
  let convs = $state<ConversationSummary[]>([]);
  let targets = $state<string[]>([]);
  let title = $state('');
  let body = $state('');
  let busy = $state(false);
  let error = $state<string | null>(null);
  let editor = $state<Editor | null>(null);

  onMount(() => {
    if (drawingId) {
      mode = 'gallery';
      chosen = drawingId;
      loadThumb(drawingId).then((b) => b && (thumbs[drawingId] = URL.createObjectURL(b)));
    } else if (snapshot) {
      mode = 'gallery';
      snapshot().then((p) => {
        if (!p) return (error = t('acc.err.network'));
        snap = p;
        chosen = 'snapshot';
        thumbs.snapshot = URL.createObjectURL(p.png);
      });
    } else if (startMode !== 'text') setMode(startMode);
    if (conversation) targets = [conversation];
    room = community ?? '';
    if (!conversation) {
      listCommunities().then((l) => (communities = l ?? []));
      myConversations().then((c) => (convs = c.slice(0, 12))).catch(() => {});
    }
    return () => Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u));
  });

  async function setMode(m: Mode) {
    mode = m;
    error = null;
    if (m === 'draw' && !editor) editor = new Editor({ width: 640, height: 360, historyBytes: 32 * 2 ** 20 });
    if (m === 'gallery' && !drawings) {
      drawings = await listDrawings();
      for (const d of drawings) {
        const b = await loadThumb(d.id);
        if (b) thumbs[d.id] = URL.createObjectURL(b);
      }
    }
  }

  const convName = (c: ConversationSummary) => (c.kind === 'direct' ? c.other?.display_name || c.other?.username || '?' : c.name);
  const ready = $derived(mode === 'text' ? !!body.trim() : mode === 'draw' ? true : !!chosen);

  async function publish() {
    busy = true;
    error = null;
    try {
      let img: { png: Blob; width: number; height: number } | null = null;
      if (mode === 'gallery' && chosen) img = chosen === 'snapshot' && snap ? snap : await drawingImage(chosen);
      if (mode === 'draw' && editor) {
        const png = await thumbnail(editor.doc, 640);
        if (png) img = { png, width: 640, height: 360 };
      }
      if (mode !== 'text' && !img) throw new Error('image');
      // Envoyé depuis une discussion : réservé aux messages, pas dans le fil
      const id = await createPost(img?.png ?? null, img?.width ?? 0, img?.height ?? 0, {
        title, body, community: room || null, challenge, mood, dmOnly: !!conversation, audience: settings.audience,
      });
      for (const c of targets) await sendMessage(c, '', id);
      ondone?.(id);
      onclose();
    } catch {
      error = t('acc.err.network');
    }
    busy = false;
  }
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && onclose()}>
  <div class="dialog soc" role="dialog" aria-label={t('feed.publish')}>
    <h2 class="band">{t('feed.publish')}</h2>
    {#if theme}<p class="challenge">🏆 {t('ch.thisWeek')} : <b>{theme.icon} {themeName(theme, settings.locale)}</b></p>{/if}
    {#if !fixed}
      <div class="modes" role="tablist">
        {#each [['text', 'feed.mode.text'], ['draw', 'feed.mode.draw'], ['gallery', 'feed.mode.gallery']] as const as [m, label] (m)}
          <button role="tab" aria-selected={mode === m} onclick={() => setMode(m)}>{t(label)}</button>
        {/each}
      </div>
    {/if}

    <input type="text" bind:value={title} maxlength="80" placeholder={t('feed.title.placeholder')} aria-label={t('feed.title.placeholder')} />

    {#if mode === 'draw' && editor}
      <div class="draw"><SimpleEditor {editor} /></div>
    {:else if mode === 'gallery'}
      {#if chosen}
        {#if thumbs[chosen]}<img class="preview" src={thumbs[chosen]} alt="" />{/if}
        {#if !fixed}<button class="btn small" onclick={() => (chosen = null)}>{t('feed.pick')}</button>{/if}
      {:else if fixed}
        <p class="muted">…</p>
      {:else}
        <p class="muted">{t('feed.pick')}</p>
        {#if drawings && !drawings.length}<p class="muted">{t('feed.noDrawings')}</p>{/if}
        <ul class="pick">
          {#each drawings ?? [] as d (d.id)}
            <li><button onclick={() => (chosen = d.id)} aria-label={d.name || t('gallery.untitled')}>{#if thumbs[d.id]}<img src={thumbs[d.id]} alt="" />{/if}</button></li>
          {/each}
        </ul>
      {/if}
    {/if}

    {#if myB}
      <div class="moods" role="radiogroup" aria-label={t('mood.title')}>
        <span class="muted">{t('mood.title')}</span>
        {#each EXPRESSIONS as e (e)}
          <button role="radio" aria-checked={mood === e} title={t(`bou.expr.${e}` as Key)} aria-label={t(`bou.expr.${e}` as Key)} onclick={() => (mood = e)}>
            {@html renderBouille(myB, { view: 'head', expr: e, viewBox: '30 50 140 130' })}
          </button>
        {/each}
      </div>
    {/if}
    <textarea bind:value={body} maxlength="1000" rows={mode === 'text' ? 5 : 2} placeholder={mode === 'text' ? t('feed.textPlaceholder') : t('feed.caption')} aria-label={t('feed.textPlaceholder')}></textarea>

    {#if !conversation}
      <fieldset class="audience">
        <legend>{t('feed.audience')}</legend>
        {#if room}
          <p class="muted small">{t('com.public')}</p>
        {:else}
          <div class="aud" role="radiogroup" aria-label={t('feed.audience')}>
            {#each [['public', '🌍', 'feed.audience.public', 'feed.audience.publicHint'], ['friends', '👥', 'feed.audience.friends', 'feed.audience.friendsHint']] as const as [a, icon, label, hint] (a)}
              <button type="button" role="radio" aria-checked={settings.audience === a} onclick={() => (settings.audience = a)}>
                <span class="ai" aria-hidden="true">{icon}</span>
                <span><b>{t(label)}</b><small>{t(hint)}</small></span>
              </button>
            {/each}
          </div>
        {/if}
        {#if communities.length}
          <label class="room">
            <span class="muted">{t('com.postIn')}</span>
            <select bind:value={room}>
              <option value="">{t('com.none')}</option>
              {#each communities as c (c.id)}<option value={c.id}>{c.icon} {settings.locale === 'fr' ? c.name_fr : c.name_en}</option>{/each}
            </select>
          </label>
        {/if}
        {#if convs.length}
          <span class="muted">{t('feed.alsoSend')}</span>
          <div class="convs">
            {#each convs as c (c.id)}
              <label class="chip"><input type="checkbox" value={c.id} bind:group={targets} /> {convName(c)}</label>
            {/each}
          </div>
        {/if}
      </fieldset>
    {/if}
    {#if error}<p class="error">{error}</p>{/if}
    <div class="row end">
      <button class="btn" onclick={onclose}>{t('acc.cancel')}</button>
      <button class="btn primary" onclick={publish} disabled={busy || !ready}>{t('feed.publish')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.45); display: grid; place-items: center; padding: 12px; }
  .dialog { background: var(--bg); border-radius: 20px; padding: 14px; width: min(720px, 100%); max-height: 100%; overflow: auto; }
  .modes { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .modes button { font: inherit; font-weight: 800; padding: 10px 6px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--ink-soft); cursor: pointer; }
  .modes [aria-selected='true'] { background: var(--green-soft); color: var(--accent-text); border-color: var(--green-bright); }
  .draw { height: min(56vh, 460px); }
  .pick { list-style: none; padding: 0; margin: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(110px, 1fr)); gap: 8px; }
  .pick button { width: 100%; aspect-ratio: 4 / 3; border: 2px solid var(--line); border-radius: 10px; background: #fff; padding: 0; overflow: hidden; cursor: pointer; }
  .pick img { width: 100%; height: 100%; object-fit: contain; }
  .preview { max-width: 100%; max-height: 220px; justify-self: center; border-radius: 10px; background: #fff; }
  textarea { resize: vertical; }
  .audience { border: 2px solid var(--line); border-radius: 14px; padding: 8px 12px 12px; margin: 0; display: grid; gap: 8px; min-width: 0; }
  .audience legend { padding: 0 6px; font-weight: 800; }
  .aud { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .aud button {
    display: flex; align-items: center; gap: 10px; padding: 8px 10px; min-height: 54px; text-align: left; font: inherit; cursor: pointer;
    border: 2px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--ink-soft);
  }
  .aud button > span:last-child { display: grid; line-height: 1.2; min-width: 0; }
  .aud small { font-size: 0.78rem; }
  .aud [aria-checked='true'] { border-color: var(--green-bright); background: var(--green-soft); color: var(--accent-text); }
  .ai { font-size: 1.4rem; }
  .convs { display: flex; flex-wrap: wrap; gap: 6px; max-height: 110px; overflow-y: auto; }
  .chip { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 16px; background: var(--surface-2); font-size: 0.88rem; cursor: pointer; }
  .chip:has(input:checked) { background: var(--green-soft); color: var(--accent-text); }
  @media (max-width: 480px) { .aud { grid-template-columns: 1fr; } }
  .end { justify-content: flex-end; }
  .challenge { margin: 0; padding: 8px 12px; border-radius: 12px; background: #fff4cc; color: #6b4a00; }
  .moods { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .moods button { width: 46px; height: 42px; padding: 2px; border: 2px solid transparent; border-radius: 12px; background: var(--surface); cursor: pointer; }
  .moods button[aria-checked='true'] { border-color: var(--green-bright); background: var(--green-soft); }
  .moods :global(svg) { width: 100%; height: 100%; }
  .room { display: grid; gap: 4px; }
  .small { font-size: 0.82rem; }
</style>
