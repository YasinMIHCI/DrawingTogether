<script lang="ts" module>
  export type ShareMode = 'text' | 'draw' | 'gallery' | 'file';
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import { createPost, listCommunities, myConversations, postImage, sendMessage, type Community, type ConversationSummary, type Post } from '../../social/api';
  import { settings } from '../../lib/settings.svelte';
  import { parseBouille } from '../../bouille/model';
  import { EXPRESSIONS, type Expression } from '../../bouille/render';
  import BouilleImg from '../../components/BouilleImg.svelte';
  import { auth } from '../../social/auth.svelte';
  import { customAvatar } from '../../social/avatarRule';
  import { dayKey, isDayKey, themeName, themeOf, weekKey } from '../../social/challenges';
  import { timelapseFrames, timelapseGif } from '../../lib/timelapse';
  import { dbDelete, dbGet, dbSet } from '../../lib/db';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { drawingImage, listDrawings, loadThumb, thumbnail, type DrawingInfo } from '../../lib/gallery';
  import { Editor } from '../../engine/editor';
  import { num, t } from '../../lib/i18n/t.svelte';
  import SimpleEditor from '../games/SimpleEditor.svelte';
  import { modal } from '../../lib/modal';
  import { MAX_IMAGE_BYTES, MAX_VIDEO_BYTES, MAX_VIDEO_SECONDS, MediaProblem, prepareMedia, type PreparedMedia } from '../../lib/media';

  /**
   * Publier : texte, petit dessin fait sur place, ou dessin de la galerie ; pour tout le monde (fil « Global ») ou
   * pour mes amis, dans un salon et/ou en message. `mode` : onglet ouvert au départ.
   */
  let { drawingId = null, snapshot = null, conversation = null, community = null, challenge = null, reply = null, mode: startMode = 'text', file: startFile = null, text: startText = '', onclose, ondone }: {
    drawingId?: string | null;
    /** Image déjà prête à publier (ex. la toile partagée), à la place d'un dessin de la galerie */
    snapshot?: (() => Promise<Picture | null>) | null;
    conversation?: string | null; community?: string | null; challenge?: string | null;
    /** « Dessine ta version » : la publication d'origine, affichée en fond du petit dessin */
    reply?: Post | null;
    mode?: ShareMode; onclose: () => void; ondone?: (postId: string) => void;
    /** Image ou vidéo venue d'une autre appli (bouton « Partager » du téléphone) */
    file?: File | null;
    /** Texte ou lien partagé depuis une autre appli */
    text?: string;
  } = $props();
  type Picture = { png: Blob; width: number; height: number };
  let snap: Picture | null = null;
  const fixed = $derived(!!drawingId || !!snapshot || !!reply);
  let mood = $state<Expression>('neutral');
  // L'humeur se lit sur la Bouille de la publication : rien à choisir si mon avatar est une photo ou un dessin importé
  const myB = $derived(customAvatar(auth.profile?.avatar_url, true) ? null : parseBouille(settings.bouille));
  // Défi du jour ou de la semaine : imposé (depuis le salon Défis) ou à cocher en publiant
  const week = weekKey();
  const weekTheme = themeOf(week);
  const today = dayKey();
  const dayTheme = themeOf(today);
  let joinChallenge = $state<string | null>(null);
  const theChallenge = $derived(challenge ?? joinChallenge);
  const theme = $derived(challenge ? themeOf(challenge) : null);
  // Time-lapse du dessin de la galerie, publié en GIF avec lui
  let hasTimelapse = $state(false);
  let withTimelapse = $state(true);
  // Réponse : garder le dessin d'origine (en transparence) dans l'image publiée
  let keepOriginal = $state(true);
  let bgLayer = -1;
  // Brouillon : le texte et le petit dessin reviennent si la fenêtre a été fermée par erreur
  const DRAFT = 'publish:draft';
  const drafting = $derived(!fixed && !conversation);
  let restored = $state(false);
  type Draft = { v: 1; title: string; body: string; mode: Mode; png: Blob | null; at: number };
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
  // Image ou vidéo venue d'une autre appli
  let media = $state.raw<PreparedMedia | null>(null);
  let mediaUrl = $state<string | null>(null);
  let preparing = $state(false);
  let picker = $state<HTMLInputElement | null>(null);

  async function useFile(f: File | undefined | null) {
    if (!f) return;
    error = null;
    preparing = true;
    try {
      const m = await prepareMedia(f);
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
      media = m;
      mediaUrl = URL.createObjectURL(m.video ?? m.image);
    } catch (e) {
      const code = e instanceof MediaProblem ? e.code : 'unreadable';
      error = code === 'tooBig'
        ? t('feed.file.err.tooBig', { mb: num(f.type.startsWith('video/') ? MAX_VIDEO_BYTES / 2 ** 20 : MAX_IMAGE_BYTES / 2 ** 20) })
        : code === 'tooLong' ? t('feed.file.err.tooLong', { sec: num(MAX_VIDEO_SECONDS) })
        : t(`feed.file.err.${code}`);
    }
    preparing = false;
  }

  onMount(() => {
    if (reply) startReply(reply);
    else if (drawingId) {
      mode = 'gallery';
      chosen = drawingId;
      loadThumb(drawingId).then((b) => b && (thumbs[drawingId] = URL.createObjectURL(b)));
      timelapseFrames(drawingId).then((f) => (hasTimelapse = f.length >= 3));
    } else if (snapshot) {
      mode = 'gallery';
      snapshot().then((p) => {
        if (!p) return (error = t('acc.err.network'));
        snap = p;
        chosen = 'snapshot';
        thumbs.snapshot = URL.createObjectURL(p.png);
      });
    } else if (startFile) {
      mode = 'file';
      useFile(startFile);
    } else if (startMode !== 'text') setMode(startMode);
    if (startText) body = startText.slice(0, 1000);
    if (drafting) restoreDraft();
    if (conversation) targets = [conversation];
    room = community ?? '';
    if (!conversation) {
      listCommunities().then((l) => (communities = l ?? []));
      myConversations().then((c) => (convs = c.slice(0, 12))).catch(() => {});
    }
    return () => {
      clearTimeout(draftTimer);
      Object.values(thumbs).forEach((u) => URL.revokeObjectURL(u));
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    };
  });

  /** Petit éditeur aux proportions du dessin d'origine, avec celui-ci en fond (calque verrouillé, en transparence). */
  async function startReply(p: Post) {
    mode = 'draw';
    const k = Math.min(1, 640 / Math.max(p.width || 640, p.height || 360));
    const w = Math.max(64, Math.round((p.width || 640) * k));
    const h = Math.max(64, Math.round((p.height || 360) * k));
    const ed = new Editor({ width: w, height: h, historyBytes: 32 * 2 ** 20 });
    const bg = ed.doc.active;
    bgLayer = bg.id;
    bg.opacity = 0.45;
    bg.locked = true;
    ed.addLayer();
    ed.history.clear();
    // Le remplissage s'arrête sur les traits du dessin d'origine
    ed.configure('fill', { source: 'canvas' });
    editor = ed;
    if (!p.image_path) return;
    try {
      const url = await postImage(p.image_path);
      const img = new Image();
      img.src = url;
      await img.decode();
      bg.surface.ctx.drawImage(img, 0, 0, w, h);
      ed.notify();
    } catch {
      /* le fond n'a pas pu être chargé : on dessine quand même */
    }
  }

  async function restoreDraft() {
    const d = await dbGet<Draft>(DRAFT);
    if (d?.v !== 1 || Date.now() - d.at > 14 * 86400000) return;
    if (!d.title && !d.body && !d.png) return;
    title = d.title;
    body = d.body;
    await setMode(d.mode);
    if (d.png && editor) {
      const bmp = await createImageBitmap(d.png);
      editor.doc.active.surface.ctx.drawImage(bmp, 0, 0);
      bmp.close?.();
      editor.notify();
    }
    restored = true;
  }

  let draftTimer: ReturnType<typeof setTimeout> | undefined;
  /** Garde le brouillon (regroupé : au plus une fois par seconde). */
  function saveDraftSoon() {
    if (!drafting) return;
    clearTimeout(draftTimer);
    draftTimer = setTimeout(saveDraft, 1000);
  }
  async function saveDraft() {
    clearTimeout(draftTimer);
    if (!drafting) return;
    let png: Blob | null = null;
    if (mode === 'draw' && editor && (editor.history.canUndo || restored)) {
      const c = editor.doc.active.surface.canvas;
      png = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    }
    if (!title.trim() && !body.trim() && !png) return dbDelete(DRAFT);
    await dbSet(DRAFT, { v: 1, title, body, mode: mode === 'gallery' || mode === 'file' ? 'text' : mode, png, at: Date.now() } satisfies Draft);
  }
  function discardDraft() {
    clearTimeout(draftTimer);
    dbDelete(DRAFT);
    title = '';
    body = '';
    restored = false;
    if (editor) {
      editor.clearLayer();
      editor.history.clear();
    }
  }
  function close() {
    if (drafting) saveDraft();
    onclose();
  }
  $effect(() => {
    void title;
    void body;
    saveDraftSoon();
  });
  $effect(() => {
    const ed = editor;
    if (!ed || !drafting) return;
    return ed.subscribe(saveDraftSoon);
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
  const ready = $derived(mode === 'text' ? !!body.trim() : mode === 'draw' ? true : mode === 'file' ? !!media && !preparing : !!chosen);

  async function publish() {
    busy = true;
    error = null;
    try {
      let img: { png: Blob; width: number; height: number } | null = null;
      if (mode === 'gallery' && chosen) img = chosen === 'snapshot' && snap ? snap : await drawingImage(chosen);
      if (mode === 'file' && media) img = { png: media.image, width: media.width, height: media.height };
      if (mode === 'draw' && editor) {
        const bg = editor.doc.layers.find((l) => l.id === bgLayer);
        const was = bg?.visible;
        if (bg && !keepOriginal) bg.visible = false;
        const png = await thumbnail(editor.doc, 640);
        if (bg) bg.visible = !!was;
        if (png) img = { png, width: editor.doc.width, height: editor.doc.height };
      }
      const gif = drawingId && hasTimelapse && withTimelapse ? await timelapseGif(drawingId).catch(() => null) : null;
      if (mode !== 'text' && !img) throw new Error('image');
      // Envoyé depuis une discussion : réservé aux messages, pas dans le fil
      const id = await createPost(img?.png ?? null, img?.width ?? 0, img?.height ?? 0, {
        title, body, community: room || null, challenge: theChallenge, mood, dmOnly: !!conversation, audience: settings.audience,
        replyTo: reply?.id ?? null, timelapse: gif, video: mode === 'file' ? media?.video ?? null : null,
      });
      if (drafting) {
        clearTimeout(draftTimer);
        await dbDelete(DRAFT);
      }
      for (const c of targets) await sendMessage(c, '', id);
      ondone?.(id);
      // Publié : pas de brouillon à garder
      onclose();
    } catch (e) {
      error = e instanceof Error && e.message === 'video-unsupported' ? t('feed.file.videoNotReady') : t('acc.err.network');
    }
    busy = false;
  }
</script>

<div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && close()}>
  <div class="dialog soc" role="dialog" aria-label={reply ? t('feed.reply.title') : t('feed.publish')} use:modal={close}>
    <h2 class="band">{reply ? t('feed.reply.title') : t('feed.publish')}</h2>
    {#if reply}<p class="replying">↪ {t('feed.reply.to', { name: reply.owner?.username ?? '?' })}</p>{/if}
    {#if restored}
      <p class="draft">📝 {t('feed.draft.restored')} <button type="button" class="link" onclick={discardDraft}>{t('feed.draft.discard')}</button></p>
    {/if}
    {#if theme}<p class="challenge">{challenge && isDayKey(challenge) ? `⚡ ${t('ch.today')}` : `🏆 ${t('ch.thisWeek')}`} : <b>{theme.icon} {themeName(theme, settings.locale)}</b></p>{/if}
    {#if !fixed}
      <div class="modes" role="tablist">
        {#each [['text', 'feed.mode.text'], ['draw', 'feed.mode.draw'], ['gallery', 'feed.mode.gallery'], ['file', 'feed.mode.file']] as const as [m, label] (m)}
          <button role="tab" aria-selected={mode === m} onclick={() => setMode(m)}>{t(label)}</button>
        {/each}
      </div>
    {/if}

    <input type="text" bind:value={title} maxlength="80" placeholder={t('feed.title.placeholder')} aria-label={t('feed.title.placeholder')} />

    {#if mode === 'file'}
      <input bind:this={picker} type="file" accept="image/*,video/mp4,video/quicktime,video/webm,.mov,.m4v" hidden
        onchange={(e) => { useFile(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
      {#if preparing}
        <p class="muted">{t('feed.file.preparing')}</p>
      {:else if media && mediaUrl}
        {#if media.kind === 'video'}
          <!-- svelte-ignore a11y_media_has_caption -->
          <video class="preview" src={mediaUrl} controls playsinline muted></video>
        {:else}
          <img class="preview" src={mediaUrl} alt="" />
        {/if}
        <button class="btn small" onclick={() => picker?.click()}>{t('feed.file.change')}</button>
      {:else}
        <button class="drop" onclick={() => picker?.click()}
          ondragover={(e) => e.preventDefault()}
          ondrop={(e) => { e.preventDefault(); useFile(e.dataTransfer?.files[0]); }}>
          <b>{t('feed.file.pick')}</b>
          <small>{t('feed.file.hint', { mb: num(MAX_IMAGE_BYTES / 2 ** 20), vmb: num(MAX_VIDEO_BYTES / 2 ** 20), sec: num(MAX_VIDEO_SECONDS) })}</small>
        </button>
      {/if}
      <p class="muted small">🔒 {t('feed.file.private')}</p>
    {:else if mode === 'draw' && editor}
      <div class="draw"><SimpleEditor {editor} /></div>
      {#if reply}<label class="opt"><input type="checkbox" bind:checked={keepOriginal} /> {t('feed.reply.keep')}</label>{/if}
    {:else if mode === 'gallery'}
      {#if chosen}
        {#if thumbs[chosen]}<img class="preview" src={thumbs[chosen]} alt="" />{/if}
        {#if !fixed}<button class="btn small" onclick={() => (chosen = null)}>{t('feed.pick')}</button>{/if}
        {#if hasTimelapse && chosen === drawingId}
          <label class="opt"><input type="checkbox" bind:checked={withTimelapse} /> 🎞️ {t('feed.timelapse.attach')}</label>
        {/if}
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
            <BouilleImg bouille={myB} view="head" expr={e} w={42} h={42} />
          </button>
        {/each}
      </div>
    {/if}
    <textarea bind:value={body} maxlength="1000" rows={mode === 'text' ? 5 : 2} placeholder={mode === 'text' ? t('feed.textPlaceholder') : t('feed.caption')} aria-label={t('feed.textPlaceholder')}></textarea>

    {#if !conversation && !challenge}
      {#each [[today, '⚡', dayTheme, 'feed.challenge.joinDay'], [week, '🏆', weekTheme, 'feed.challenge.join']] as const as [key, mark, th, label] (key)}
        <label class="opt challenge-opt"><input type="checkbox" checked={joinChallenge === key}
          onchange={(e) => { joinChallenge = e.currentTarget.checked ? key : null; if (joinChallenge && communities.some((c) => c.id === 'defis') && !room) room = 'defis'; else if (!joinChallenge && room === 'defis') room = ''; }} />
          {mark} {t(label, { theme: `${th.icon} ${themeName(th, settings.locale)}` })}</label>
      {/each}
    {/if}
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
      <button class="btn" onclick={close}>{t('acc.cancel')}</button>
      <button class="btn primary" onclick={publish} disabled={busy || !ready}>{t('feed.publish')}</button>
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.45); display: grid; place-items: center; padding: 12px; }
  .dialog { background: var(--bg); border-radius: 20px; padding: 14px; width: min(720px, 100%); max-height: 100%; overflow: auto; }
  .modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .drop {
    display: grid; gap: 4px; justify-items: center; text-align: center; padding: 22px 12px; font: inherit; cursor: pointer;
    border: 2px dashed var(--line); border-radius: 14px; background: var(--surface); color: var(--ink);
  }
  .drop small { color: var(--ink-soft); }
  video.preview { width: 100%; background: #000; }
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
  .moods :global(svg), .moods :global(img) { width: 100%; height: 100%; display: block; }
  .room { display: grid; gap: 4px; }
  .small { font-size: 0.82rem; }
  .opt { display: flex; align-items: center; gap: 8px; font-size: 0.92rem; cursor: pointer; }
  .opt input { width: 18px; height: 18px; flex: none; }
  .challenge-opt { padding: 8px 12px; border-radius: 12px; background: #fff4cc; color: #6b4a00; font-weight: 700; }
  .replying { margin: 0; color: var(--accent-text); font-weight: 800; }
  .draft { margin: 0; padding: 6px 12px; border-radius: 10px; background: var(--surface-2); font-size: 0.9rem; }
  .link { font: inherit; border: 0; background: none; color: var(--accent-text); text-decoration: underline; cursor: pointer; padding: 0 4px; }
</style>
