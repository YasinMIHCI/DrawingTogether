<script lang="ts">
  import { onMount, tick } from 'svelte';
  import {
    REACTIONS, addGroupMembers, conversationInfo, createGroup, deleteMessage, editMessage, feed, friendState, joinConversation, listMessages,
    listReactions, markRead, messagePhoto, myConversations, openDirect, profilesByIds, removeMember, renameGroup, sendMessage, sendPhoto, setReaction,
    type ConversationLive, type ConversationSummary, type Member, type Message, type Post, type PublicProfile, type Reaction,
  } from '../social/api';
  import { auth } from '../social/auth.svelte';
  import { onMessageChange, onNewMessage, refreshCounts, viewing } from '../social/store.svelte';
  import { pickFile } from '../lib/download';
  import { saveFile } from '../lib/platform';
  import { router, href } from '../lib/router.svelte';
  import { settings } from '../lib/settings.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import PlayerAvatar from '../components/PlayerAvatar.svelte';
  import RequireAccount from '../ui/social/RequireAccount.svelte';
  import PostCard from '../ui/social/PostCard.svelte';
  import ShareDialog from '../ui/social/ShareDialog.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import BouilleImg from '../components/BouilleImg.svelte';
  import { EMOJIS, bouilleInHash, getDraft, linkify, setDraft } from '../social/chat';
  import { relativeTime } from '../lib/time';
  import { screen } from '../lib/screen.svelte';
  import { modal } from '../lib/modal';
  import { ask } from '../lib/dialog.svelte';

  let convs = $state<ConversationSummary[]>([]);
  let error = $state<string | null>(null);
  const current = $derived(router.param || null);

  // Discussion ouverte
  let info = $state<{ kind: 'direct' | 'group'; name: string; members: Member[] } | null>(null);
  let messages = $state<Message[]>([]);
  let hasOlder = $state(false);
  let posts = $state<Record<string, Post>>({});
  let people = $state<Record<string, PublicProfile>>({});
  let draft = $state('');
  let showInfo = $state(false);
  let sharing = $state(false);
  let scroller = $state<HTMLElement>();
  let input = $state<HTMLInputElement>();
  let emojis = $state(false);
  // Téléphone étroit : dessin, photo et émojis rangés derrière un bouton « ＋ » (le champ garde sa place)
  let tools = $state(false);
  function toolsKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !tools) return;
    tools = false;
    e.stopPropagation();
  }
  // Heure du dernier message dans la liste (« il y a 5 min ») : rafraîchie chaque demi-minute
  let now = $state(Date.now());

  // Réactions, « vu », « … écrit », photos, modification
  let reactions = $state<Record<number, Reaction[]>>({});
  let readAt = $state<Record<string, string>>({});
  let typers = $state<Record<string, number>>({});
  let photos = $state<Record<string, string>>({});
  let menu = $state<Message | null>(null);
  let editing = $state<Message | null>(null);
  let draftBeforeEdit = '';
  let uploading = $state(false);
  let viewer = $state<string | null>(null);
  let live: ConversationLive | null = null;
  let lastTyping = 0;
  // Collé en bas : une photo qui finit de charger ne doit pas cacher les derniers messages
  let atBottom = true;
  let inner = $state<HTMLElement>();
  // Le contenu grandit (photos, réactions, « Vu ») : on reste en bas si on y était
  $effect(() => {
    if (!inner) return;
    const ro = new ResizeObserver(() => atBottom && scroller?.scrollTo(0, scroller.scrollHeight));
    ro.observe(inner);
    return () => ro.disconnect();
  });
  const nearBottom = () => !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;

  // Nouveau groupe / ajout de membres
  let picking = $state<'new' | 'add' | null>(null);
  let friends = $state<PublicProfile[]>([]);
  let picked = $state<string[]>([]);
  let groupName = $state('');

  async function refreshList() {
    try {
      convs = await myConversations();
      error = null;
    } catch {
      error = t('acc.err.setupMissing');
    }
  }

  async function loadPosts(list: Message[]) {
    const ids = [...new Set(list.map((m) => m.post_id).filter((x): x is string => !!x && !posts[x]))];
    if (!ids.length) return;
    for (const p of await feed({ ids, limit: ids.length }).catch(() => [])) posts[p.id] = p;
  }

  async function open(id: string) {
    viewing.conversation = id;
    showInfo = false;
    emojis = false;
    info = null;
    messages = [];
    reactions = {};
    atBottom = true;
    readAt = {};
    typers = {};
    menu = null;
    editing = null;
    connect(id);
    // Brouillon de cette discussion (gardé en changeant de page, perdu à la fermeture de l'onglet)
    draft = getDraft(id);
    // Sur ordinateur, on peut écrire tout de suite ; sur téléphone, on n'ouvre pas le clavier sans qu'on le demande
    if (!screen.info.coarse) tick().then(() => input?.focus());
    try {
      info = await conversationInfo(id);
    } catch (e) {
      error = (e as Error).message === 'notFound' ? t('msg.notFound') : t('acc.err.network');
      return;
    }
    for (const m of info.members) {
      people[m.id] = m;
      if (m.id !== auth.userId && m.last_read_at) readAt[m.id] = m.last_read_at;
    }
    const list = await listMessages(id);
    if (current !== id) return;
    messages = list;
    hasOlder = list.length === 50;
    loadExtras(list);
    await loadPosts(list);
    await read(id);
    refreshCounts();
    refreshList();
    await tick();
    scroller?.scrollTo(0, scroller.scrollHeight);
  }

  async function older() {
    const list = await listMessages(current!, messages[0]?.created_at);
    hasOlder = list.length === 50;
    messages = [...list, ...messages];
    loadPosts(list);
    loadExtras(list);
  }

  /** Canal en direct de la discussion ouverte : « … écrit », « vu », réactions. */
  function connect(id: string) {
    live?.leave();
    live = null;
    joinConversation(id, {
      typing: (u) => (typers[u] = Date.now() + 4000),
      read: (u, at) => (readAt[u] = at),
      reacted: (mid) => reloadReactions([mid]),
    }).then((l) => {
      if (current === id) live = l;
      else l.leave();
    }).catch(() => {});
  }

  /** Marque lu et prévient les autres (« Vu »). */
  async function read(id: string) {
    const at = await markRead(id, messages[messages.length - 1]?.created_at).catch(() => null);
    if (at) live?.read(at);
  }

  async function reloadReactions(ids: number[]) {
    const rows = await listReactions(ids).catch(() => null);
    if (!rows) return;
    for (const id of ids) reactions[id] = rows.filter((r) => r.message_id === id);
  }

  /** Réactions et photos d'une liste de messages. */
  function loadExtras(list: Message[]) {
    reloadReactions(list.filter((m) => !m.deleted).map((m) => m.id));
    for (const m of list) if (m.image_path) loadPhoto(m.image_path);
  }
  function loadPhoto(path: string) {
    if (photos[path]) return;
    messagePhoto(path).then((u) => (photos[path] = u)).catch(() => {});
  }

  $effect(() => {
    const id = current;
    if (!auth.userId) return;
    if (id) open(id);
    else {
      viewing.conversation = null;
      info = null;
      live?.leave();
      live = null;
      refreshList();
    }
  });

  onMount(() => {
    const clock = setInterval(() => (now = Date.now()), 30_000);
    const off = onNewMessage(async (m) => {
      if (m.conversation_id === current) {
        if (!messages.some((x) => x.id === m.id)) {
          const stick = !scroller || scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;
          if (!people[m.sender_id]) Object.assign(people, Object.fromEntries(await profilesByIds([m.sender_id])));
          messages = [...messages, m];
          delete typers[m.sender_id];
          if (m.image_path) loadPhoto(m.image_path);
          await loadPosts([m]);
          read(m.conversation_id);
          await tick();
          if (stick) scroller?.scrollTo(0, scroller.scrollHeight);
        }
      }
      refreshList();
    });
    // Message modifié ou supprimé par son auteur
    const offChange = onMessageChange((m) => {
      if (m.conversation_id !== current) return;
      const i = messages.findIndex((x) => x.id === m.id);
      if (i < 0) return;
      messages[i] = m;
      if (m.deleted) {
        delete reactions[m.id];
        if (menu?.id === m.id) menu = null;
      }
      if (m.image_path) loadPhoto(m.image_path);
      if (i === messages.length - 1) refreshList();
    });
    // « … écrit » s'efface au bout de quelques secondes
    const typingClock = setInterval(() => {
      const t0 = Date.now();
      for (const [u, until] of Object.entries(typers)) if (until < t0) delete typers[u];
    }, 1000);
    return () => {
      off();
      offChange();
      clearInterval(clock);
      clearInterval(typingClock);
      live?.leave();
      live = null;
      viewing.conversation = null;
    };
  });

  async function send(e: SubmitEvent) {
    e.preventDefault();
    const body = draft.trim();
    if (!body || !current) return;
    if (editing) return saveEdit(body);
    const conv = current;
    draft = '';
    setDraft(conv, '');
    emojis = false;
    try {
      const m = await sendMessage(current, body);
      if (!messages.some((x) => x.id === m.id)) messages = [...messages, m];
      await tick();
      scroller?.scrollTo(0, scroller.scrollHeight);
    } catch {
      if (current === conv) draft = body;
      setDraft(conv, body);
      error = t('msg.notFriends');
    }
  }

  /** Pendant la frappe : prévenir les autres (au plus toutes les 2,5 s). */
  function typed() {
    if (current) setDraft(current, draft);
    if (editing || !draft.trim() || Date.now() - lastTyping < 2500) return;
    lastTyping = Date.now();
    live?.typing();
  }

  // ---------- Actions sur un message ----------
  const mineMsg = (m: Message) => m.sender_id === auth.userId;
  const featureError = () => (error = t('msg.err.feature'));

  function startEdit(m: Message) {
    menu = null;
    if (!editing) draftBeforeEdit = draft;
    editing = m;
    draft = m.body;
    tick().then(() => input?.focus());
  }
  function cancelEdit() {
    editing = null;
    draft = draftBeforeEdit;
    draftBeforeEdit = '';
  }
  async function saveEdit(body: string) {
    const m = editing!;
    if (body === m.body) return cancelEdit();
    try {
      await editMessage(m.id, body);
      const i = messages.findIndex((x) => x.id === m.id);
      if (i >= 0) messages[i] = { ...messages[i], body, edited_at: new Date().toISOString() };
      cancelEdit();
    } catch {
      featureError();
    }
  }
  async function remove(m: Message) {
    menu = null;
    if (!(await ask(t('msg.deleteConfirm'), { ok: t('msg.delete'), danger: true }))) return;
    try {
      await deleteMessage(m);
      const i = messages.findIndex((x) => x.id === m.id);
      if (i >= 0) messages[i] = { ...messages[i], deleted: true, body: '', post_id: null, image_path: null, edited_at: null };
      delete reactions[m.id];
      if (editing?.id === m.id) cancelEdit();
      refreshList();
    } catch {
      featureError();
    }
  }
  async function copy(m: Message) {
    menu = null;
    await navigator.clipboard?.writeText(m.body).catch(() => {});
  }
  async function react(m: Message, emoji: string) {
    menu = null;
    const me = auth.userId!;
    const list = reactions[m.id] ?? [];
    const on = !list.some((r) => r.user_id === me && r.emoji === emoji);
    // Tout de suite à l'écran, puis enregistré
    reactions[m.id] = on ? [...list, { message_id: m.id, user_id: me, emoji }] : list.filter((r) => !(r.user_id === me && r.emoji === emoji));
    try {
      await setReaction(m.id, emoji, on);
      live?.reacted(m.id);
    } catch {
      reactions[m.id] = list;
      featureError();
    }
  }
  /** Réactions groupées : emoji, nombre, si j'en fais partie, et qui. */
  function grouped(m: Message) {
    const out: { emoji: string; count: number; mine: boolean; names: string }[] = [];
    for (const e of REACTIONS) {
      const rs = (reactions[m.id] ?? []).filter((r) => r.emoji === e);
      if (rs.length) out.push({ emoji: e, count: rs.length, mine: rs.some((r) => r.user_id === auth.userId), names: rs.map((r) => nameOf(r.user_id)).join(', ') });
    }
    return out;
  }
  const nameOf = (id: string) => (id === auth.userId ? t('msg.you') : people[id]?.display_name || people[id]?.username || '?');

  // Appui long (téléphone) ou clic droit : menu du message
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  function pressStart(e: PointerEvent, m: Message) {
    if (e.pointerType === 'mouse' || m.deleted) return;
    pressTimer = setTimeout(() => {
      pressTimer = null;
      navigator.vibrate?.(15);
      menu = m;
    }, 450);
  }
  function pressEnd() {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
  }

  // ---------- Photos ----------
  async function sendImage(file: File | Blob | null) {
    if (!file || !current) return;
    if (!file.type.startsWith('image/')) return;
    const conv = current;
    uploading = true;
    try {
      const m = await sendPhoto(conv, file);
      if (current === conv && !messages.some((x) => x.id === m.id)) {
        messages = [...messages, m];
        loadPhoto(m.image_path!);
        await tick();
        scroller?.scrollTo(0, scroller.scrollHeight);
      }
    } catch {
      featureError();
    } finally {
      uploading = false;
    }
  }
  /** Coller une image dans la zone de texte : elle est envoyée */
  function paste(e: ClipboardEvent) {
    const file = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'));
    if (!file || editing) return;
    e.preventDefault();
    sendImage(file);
  }
  async function savePhoto(url: string) {
    const blob = await (await fetch(url)).blob();
    await saveFile(blob, `photo-${Date.now()}.jpg`);
  }

  // « Vu » sous mon dernier message ; « … écrit » au-dessus de la saisie
  const lastMine = $derived([...messages].reverse().find((m) => mineMsg(m) && !m.deleted));
  const seenBy = $derived(lastMine ? Object.entries(readAt).filter(([u, at]) => u !== auth.userId && Date.parse(at) >= Date.parse(lastMine.created_at)).map(([u]) => u) : []);
  const seenText = $derived.by(() => {
    if (!seenBy.length) return '';
    if (info?.kind !== 'group') return t('msg.seen');
    const names = seenBy.slice(0, 3).map(nameOf).join(', ');
    return t('msg.seenBy', { names: seenBy.length > 3 ? `${names} +${seenBy.length - 3}` : names });
  });
  const typingText = $derived.by(() => {
    const who = Object.keys(typers).filter((u) => u !== auth.userId);
    if (!who.length) return '';
    if (who.length === 1) return t('msg.typing1', { name: nameOf(who[0]) });
    if (who.length === 2) return t('msg.typing2', { a: nameOf(who[0]), b: nameOf(who[1]) });
    return t('msg.typingMany');
  });

  async function startPicking(kind: 'new' | 'add') {
    picking = kind;
    picked = [];
    groupName = '';
    const s = await friendState();
    friends = kind === 'add' ? s.friends.filter((f) => !info?.members.some((m) => m.id === f.id)) : s.friends;
  }
  async function confirmPick() {
    if (!picked.length) return;
    if (picking === 'new') {
      // Une seule personne : discussion à deux ; plusieurs : un groupe
      const id = picked.length === 1 ? await openDirect(picked[0]) : await createGroup(groupName.trim() || t('msg.newGroup'), picked);
      picking = null;
      location.hash = `#/messages/${id}`;
    } else if (current) {
      await addGroupMembers(current, picked);
      picking = null;
      info = await conversationInfo(current);
    }
  }

  /** Emoji inséré là où se trouve le curseur. */
  function addEmoji(e: string) {
    const el = input;
    const at = el?.selectionStart ?? draft.length;
    const end = el?.selectionEnd ?? at;
    const next = (draft.slice(0, at) + e + draft.slice(end)).slice(0, 2000);
    draft = next;
    if (current) setDraft(current, next);
    tick().then(() => {
      if (!el) return;
      // Sur téléphone, on ne fait pas surgir le clavier à chaque emoji
      if (!screen.info.coarse) el.focus();
      el.setSelectionRange(at + e.length, at + e.length);
    });
  }

  const title = (c: ConversationSummary) => (c.kind === 'direct' ? c.other?.display_name || c.other?.username || '?' : c.name);
  const preview = (c: ConversationSummary) =>
    c.last_deleted ? t('msg.deleted') : c.last_body ? c.last_body : c.last_image ? t('msg.photo') : c.last_post ? t('msg.drawing') : '';
  const time = (d: string) => new Date(d).toLocaleTimeString(settings.locale, { hour: '2-digit', minute: '2-digit' });
  const day = (d: string) => new Date(d).toLocaleDateString(settings.locale, { dateStyle: 'medium' });
  const curConv = $derived(convs.find((c) => c.id === current));
  const headerName = $derived(info?.kind === 'group' ? info.name : curConv ? title(curConv) : (info?.members.find((m) => m.id !== auth.userId)?.display_name ?? ''));
  const isOwner = $derived(info?.members.some((m) => m.id === auth.userId && m.role === 'owner') ?? false);
</script>

<main class="soc wide" class:thread-open={!!current}>
  <RequireAccount topic="messages" heading={t('msg.title')}>
    {#if error}<p class="error">{error}</p>{/if}
    <div class="layout">
      <aside class="card list">
        <div class="band small"><h1>{t('msg.title')}</h1>
          <button class="newgroup" onclick={() => startPicking('new')}>＋ {t('msg.newChat')}</button>
        </div>
        {#if !convs.length}<p class="muted">{t('msg.empty')}</p>{/if}
        <ul class="people">
          {#each convs as c (c.id)}
            <li>
              <a class="person conv" class:active={c.id === current} href="#/messages/{c.id}">
                {#if c.kind === 'direct'}<PlayerAvatar seed={c.other_id ?? ''} url={c.other?.avatar_url} bouille={c.other?.bouille} size={42} />
                {:else}<span class="group-ico" aria-hidden="true">👥</span>{/if}
                <span class="who"><b>{title(c)}</b><span>{preview(c)}</span></span>
                {#if c.last_body !== null || c.last_post}<time class="ago" datetime={c.updated_at}>{relativeTime(c.updated_at, settings.locale, now)}</time>{/if}
                {#if c.unread && c.id !== current}<span class="badge">{c.unread}</span>{/if}
              </a>
            </li>
          {/each}
        </ul>
      </aside>

      {#if current}
        <section class="card thread">
          <header class="row">
            <a class="btn small back" href={href('messages')}>← {t('msg.back')}</a>
            <h2 class="grow">{headerName}</h2>
            {#if info?.kind === 'group'}<button class="btn small" aria-expanded={showInfo} onclick={() => (showInfo = !showInfo)}>{t('msg.info')}</button>{/if}
          </header>

          {#if showInfo && info}
            <div class="info">
              {#if isOwner}
                <form class="row" onsubmit={async (e) => { e.preventDefault(); const n = (e.currentTarget.elements[0] as HTMLInputElement).value; await renameGroup(current, n); info = await conversationInfo(current); refreshList(); }}>
                  <input type="text" value={info.name} maxlength="60" aria-label={t('msg.groupName')} style="flex: 1" />
                  <button class="btn small">{t('msg.rename')}</button>
                </form>
              {/if}
              <h3>{t('msg.members')} ({info.members.length})</h3>
              <ul class="people">
                {#each info.members as m (m.id)}
                  <li class="person">
                    <PlayerAvatar seed={m.id} url={m.avatar_url} bouille={m.bouille} size={32} />
                    <a class="who" href="#/u/{m.username}"><b>{m.display_name || m.username}{m.role === 'owner' ? ` · ${t('msg.owner')}` : ''}</b></a>
                    {#if isOwner && m.id !== auth.userId}<button class="btn small danger" onclick={async () => { await removeMember(current, m.id); info = await conversationInfo(current); }}>{t('msg.removeMember')}</button>{/if}
                  </li>
                {/each}
              </ul>
              <div class="row">
                <button class="btn small" onclick={() => startPicking('add')}>＋ {t('msg.addMembers')}</button>
                <button class="btn small danger" onclick={async () => { if (await ask(t('msg.leaveConfirm'), { ok: t('msg.leave'), danger: true })) { await removeMember(current!, auth.userId!); location.hash = href('messages'); } }}>{t('msg.leave')}</button>
              </div>
            </div>
          {/if}

          <div class="scroll" bind:this={scroller} onscroll={() => (atBottom = nearBottom())}>
           <div class="inner" bind:this={inner}>
            {#if hasOlder}<button class="btn small older" onclick={older}>{t('msg.older')}</button>{/if}
            {#each messages as m, i (m.id)}
              {@const mine = m.sender_id === auth.userId}
              {#if i === 0 || day(messages[i - 1].created_at) !== day(m.created_at)}<p class="day">{day(m.created_at)}</p>{/if}
              <div class="msg" class:mine>
                {#if !mine && (i === 0 || messages[i - 1].sender_id !== m.sender_id)}
                  <span class="from">{people[m.sender_id]?.display_name || people[m.sender_id]?.username || ''}</span>
                {/if}
                <div class="line">
                  <div class="body" role="presentation" oncontextmenu={(e) => { if (!m.deleted) { e.preventDefault(); menu = m; } }}
                    onpointerdown={(e) => pressStart(e, m)} onpointerup={pressEnd} onpointercancel={pressEnd} onpointerleave={pressEnd}>
                    {#if m.deleted}
                      <p class="bubble deleted">🚫 {t('msg.deleted')}<time>{time(m.created_at)}</time></p>
                    {:else}
                      {#if m.image_path}
                        <button class="photo" onclick={() => photos[m.image_path!] && (viewer = photos[m.image_path!])} aria-label={t('msg.photoOpen')}>
                          {#if photos[m.image_path]}<img src={photos[m.image_path]} alt={t('msg.photo')} />{:else}<span class="ph">{t('msg.photo')}</span>{/if}
                        </button>
                      {/if}
                      {#if m.post_id}
                        {#if posts[m.post_id]}<div class="shared"><PostCard post={posts[m.post_id]} compact /></div>{:else}<p class="bubble">{t('msg.drawing')}</p>{/if}
                      {/if}
                      {#if m.body}
                        {@const parts = linkify(m.body)}
                        <p class="bubble">{#each parts as p, j (j)}{#if 'url' in p}{#if p.internal}<a href={p.internal}>{p.label}</a>{:else}<a href={p.url} target="_blank" rel="noopener noreferrer">{p.label}</a>{/if}{:else}{p.text}{/if}{/each}<time>{m.edited_at ? `${t('msg.edited')} · ` : ''}{time(m.created_at)}</time></p>
                        {#each parts as p, j (j)}
                          {#if 'url' in p}
                            {@const shared = bouilleInHash(p.internal)}
                            {#if shared}
                              <div class="bcard">
                                <span class="bhead"><BouilleImg bouille={shared} view="head" w={96} h={96} /></span>
                                <span class="bside"><b>{t('msg.sharedBouille')}</b><a class="btn small primary" href={p.internal}>{t('msg.openInCreator')}</a></span>
                              </div>
                            {/if}
                          {/if}
                        {/each}
                      {/if}
                    {/if}
                  </div>
                  {#if !m.deleted}
                    <button class="more" aria-label={t('msg.actions')} title={t('msg.actions')} onclick={() => (menu = m)}>⋯</button>
                  {/if}
                </div>
                {#if grouped(m).length}
                  <div class="reacts">
                    {#each grouped(m) as g (g.emoji)}
                      <button class="react" class:on={g.mine} aria-pressed={g.mine} title={g.names} aria-label="{g.emoji} {g.count} : {g.names}" onclick={() => react(m, g.emoji)}>{g.emoji} {g.count}</button>
                    {/each}
                  </div>
                {/if}
                {#if lastMine?.id === m.id && seenText}<span class="seen">{seenText}</span>{/if}
              </div>
            {/each}
           </div>
          </div>

          {#if typingText}<p class="typing" aria-live="polite">{typingText}<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span></p>{/if}
          {#if editing}
            <p class="editing">✏️ {t('msg.editing')} <button type="button" class="btn small" onclick={cancelEdit}>{t('acc.cancel')}</button></p>
          {/if}
          {#if uploading}<p class="typing" role="status">{t('msg.uploading')}</p>{/if}
          {#if emojis}
            <div class="emojis" role="group" aria-label={t('msg.emojis')}>
              {#each EMOJIS as e (e)}<button type="button" onclick={() => addEmoji(e)} aria-label={e}>{e}</button>{/each}
            </div>
          {/if}
          <form class="compose" class:tools-open={tools} onsubmit={send}>
            <button type="button" class="btn small more-tools" title={t('msg.tools')} aria-label={t('msg.tools')} aria-expanded={tools} onclick={() => (tools = !tools)} onkeydown={toolsKey}>＋</button>
            <span class="tools">
              <button type="button" class="btn small" title={t('msg.shareDrawing')} aria-label={t('msg.shareDrawing')} onclick={() => ((tools = false), (sharing = true))} onkeydown={toolsKey} disabled={!!editing}>🖼</button>
              <button type="button" class="btn small" title={t('msg.sendPhoto')} aria-label={t('msg.sendPhoto')} disabled={uploading || !!editing} onclick={async () => { tools = false; sendImage(await pickFile('image/*')); }} onkeydown={toolsKey}>📷</button>
              <button type="button" class="btn small" title={t('msg.emojis')} aria-label={t('msg.emojis')} aria-expanded={emojis} onclick={() => ((tools = false), (emojis = !emojis))} onkeydown={toolsKey}>😊</button>
            </span>
            <input type="text" bind:this={input} bind:value={draft} oninput={typed} onpaste={paste}
              onkeydown={(e) => {
                if (e.key !== 'Escape') return;
                if (tools) tools = false;
                else if (emojis) emojis = false;
                else if (editing) cancelEdit();
                else return;
                e.stopPropagation();
              }}
              maxlength="2000" placeholder={t('msg.placeholder')} aria-label={t('msg.placeholder')} />
            <button class="btn primary sendb" disabled={!draft.trim()} aria-label={editing ? t('msg.save') : t('msg.send')}>
              <span class="lbl">{editing ? t('msg.save') : t('msg.send')}</span><span class="arrow" aria-hidden="true">{editing ? '✓' : '➤'}</span>
            </button>
          </form>
        </section>
      {:else}
        <div class="placeholder"><EmptyState text={convs.length ? t('msg.pick') : t('msg.empty')} expr="happy" seed={11} /></div>
      {/if}
    </div>
  </RequireAccount>
</main>

{#if picking}
  <div class="backdrop" role="presentation" onclick={(e) => e.target === e.currentTarget && (picking = null)}>
    <div class="dialog soc" role="dialog" aria-label={picking === 'new' ? t('msg.newChat') : t('msg.addMembers')} use:modal={() => (picking = null)}>
      <h2>{picking === 'new' ? t('msg.newChat') : t('msg.addMembers')}</h2>
      <p class="muted">{picking === 'new' ? t('msg.newChatHint') : t('msg.chooseFriends')}</p>
      {#if picking === 'new' && picked.length > 1}<input type="text" bind:value={groupName} maxlength="60" placeholder={t('msg.groupName')} aria-label={t('msg.groupName')} />{/if}
      {#if !friends.length}<p class="muted">{t('fr.none')}</p>{/if}
      <ul class="people">
        {#each friends as f (f.id)}
          <li><label class="person"><input type="checkbox" value={f.id} bind:group={picked} /><PlayerAvatar seed={f.id} url={f.avatar_url} bouille={f.bouille} size={32} /><span class="who"><b>{f.display_name || f.username}</b></span></label></li>
        {/each}
      </ul>
      <div class="row" style="justify-content: flex-end">
        <button class="btn" onclick={() => (picking = null)}>{t('acc.cancel')}</button>
        <button class="btn primary" disabled={!picked.length} onclick={confirmPick}>{picking === 'new' ? (picked.length > 1 ? t('msg.create') : t('msg.write')) : t('fr.add')}</button>
      </div>
    </div>
  </div>
{/if}

{#if menu}
  {@const m = menu}
  <div class="backdrop sheet" role="presentation" onclick={(e) => e.target === e.currentTarget && (menu = null)}>
    <div class="dialog soc actions" role="dialog" aria-label={t('msg.actions')} use:modal={() => (menu = null)}>
      <div class="pick" role="group" aria-label={t('msg.react')}>
        {#each REACTIONS as e (e)}
          {@const on = (reactions[m.id] ?? []).some((r) => r.user_id === auth.userId && r.emoji === e)}
          <button class:on aria-pressed={on} aria-label={e} onclick={() => react(m, e)}>{e}</button>
        {/each}
      </div>
      {#if m.body}<button class="act" onclick={() => copy(m)}>📋 {t('msg.copy')}</button>{/if}
      {#if mineMsg(m) && m.body}<button class="act" onclick={() => startEdit(m)}>✏️ {t('msg.edit')}</button>{/if}
      {#if mineMsg(m)}<button class="act danger" onclick={() => remove(m)}>🗑 {t('msg.delete')}</button>{/if}
      <button class="act" onclick={() => (menu = null)}>{t('acc.cancel')}</button>
    </div>
  </div>
{/if}

{#if viewer}
  {@const url = viewer}
  <div class="backdrop viewer" role="presentation" onclick={(e) => e.target === e.currentTarget && (viewer = null)}>
    <div class="vbox" role="dialog" aria-label={t('msg.photo')} use:modal={() => (viewer = null)}>
      <img src={url} alt={t('msg.photo')} />
      <div class="soc tools">
        <button class="btn" onclick={() => savePhoto(url)}>⬇ {t('msg.savePhoto')}</button>
        <button class="btn primary" onclick={() => (viewer = null)}>{t('msg.close')}</button>
      </div>
    </div>
  </div>
{/if}

{#if sharing && current}<ShareDialog conversation={current} onclose={() => (sharing = false)} />{/if}

<style>
  .wide { max-width: 1100px; }
  .layout { display: grid; grid-template-columns: 320px 1fr; gap: 14px; height: calc(100dvh - 60px); min-height: 420px; }
  .list { overflow: auto; align-content: start; }
  .band.small { font-size: 1.05rem; min-height: 42px; padding: 6px 8px 6px 14px; margin: -4px -4px 4px; }
  .newgroup { font: inherit; font-size: 0.78rem; font-weight: 800; padding: 5px 10px; border-radius: 10px; border: 0; background: rgba(255, 255, 255, 0.25); color: #fff; cursor: pointer; }
  .conv { text-decoration: none; }
  .conv.active { background: var(--surface-2); outline: 2px solid var(--accent); }
  .group-ico { width: 42px; height: 42px; border-radius: 50%; background: var(--surface-2); display: grid; place-items: center; font-size: 1.3rem; flex: none; }
  /* Colonne : en-tête, infos (facultatives), messages (prennent la place), emojis (facultatifs), saisie */
  .thread { display: flex; flex-direction: column; min-height: 0; min-width: 0; padding: 10px; }
  .thread > :global(*) { flex: none; }
  .thread > .scroll { flex: 1; }
  .ago { flex: none; align-self: flex-start; margin-top: 4px; font-size: 0.72rem; color: var(--ink-soft); white-space: nowrap; }
  .bubble a { color: inherit; text-decoration: underline; word-break: break-all; }
  .bcard { display: flex; gap: 10px; align-items: center; margin-top: 4px; padding: 8px 12px 8px 8px; border-radius: 16px; background: var(--surface-2); border: 2px solid var(--line); }
  .bhead { width: 72px; height: 72px; flex: none; border-radius: 12px; overflow: hidden; background: var(--surface); display: block; }
  .bhead :global(svg) { width: 100%; height: 100%; display: block; }
  .bside { display: grid; gap: 6px; justify-items: start; }
  .emojis { display: grid; grid-template-columns: repeat(8, 1fr); gap: 2px; padding: 6px; border-radius: 12px; background: var(--surface-2); }
  .emojis button { font-size: 1.35rem; line-height: 1; padding: 6px 0; border: 0; border-radius: 8px; background: none; cursor: pointer; }
  .emojis button:hover, .emojis button:focus-visible { background: var(--surface); }
  .grow { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .back { display: none; }
  .placeholder { align-self: center; }
  .info { border-bottom: 2px solid var(--line); padding-bottom: 10px; display: grid; gap: 8px; max-height: 40vh; overflow: auto; }
  .info h3 { font-size: 0.95rem; }
  .scroll { overflow: auto; min-height: 0; }
  .inner { display: flex; flex-direction: column; gap: 4px; padding: 4px; }
  .older { align-self: center; }
  .day { align-self: center; margin: 8px 0 2px; font-size: 0.78rem; color: var(--ink-soft); }
  .msg { display: flex; flex-direction: column; align-items: flex-start; max-width: 80%; }
  .msg.mine { align-self: flex-end; align-items: flex-end; }
  .from { font-size: 0.78rem; color: var(--ink-soft); margin: 4px 8px 0; max-width: calc(100% - 16px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .bubble { margin: 0; padding: 8px 12px; border-radius: 16px; background: var(--surface-2); white-space: pre-wrap; word-break: break-word; }
  .mine .bubble { background: var(--accent); color: var(--accent-ink); }
  .bubble time { margin-left: 8px; font-size: 0.7rem; opacity: 0.7; }
  .shared { width: min(340px, 70vw); max-width: 100%; }
  .msg.mine .line { flex-direction: row-reverse; }
  .line { display: flex; align-items: center; gap: 2px; max-width: 100%; }
  .body { min-width: 0; display: flex; flex-direction: column; align-items: inherit; gap: 4px; }
  .msg .body { align-items: flex-start; }
  .msg.mine .body { align-items: flex-end; }
  .more { flex: none; width: 30px; height: 30px; border: 0; border-radius: 50%; background: none; color: var(--ink-soft); font-size: 1.1rem; cursor: pointer; opacity: 0; }
  .line:hover .more, .more:focus-visible { opacity: 1; }
  .more:hover { background: var(--surface-2); }
  .bubble.deleted { background: none; border: 2px dashed var(--line); color: var(--ink-soft); font-style: italic; }
  .mine .bubble.deleted { background: none; color: var(--ink-soft); }
  .photo { padding: 0; border: 0; border-radius: 16px; overflow: hidden; background: var(--surface-2); cursor: zoom-in; display: block; }
  .photo img { display: block; max-width: min(300px, 62vw); max-height: 320px; object-fit: cover; }
  .photo .ph { display: grid; place-items: center; width: 200px; height: 150px; color: var(--ink-soft); }
  .reacts { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 2px; }
  .react { font: inherit; font-size: 0.85rem; padding: 2px 8px; border-radius: 999px; border: 2px solid var(--line); background: var(--surface); color: var(--ink); cursor: pointer; }
  .react.on { border-color: var(--accent); background: var(--surface-2); }
  .seen { font-size: 0.72rem; color: var(--ink-soft); margin: 2px 6px 0; }
  .typing, .editing { margin: 0; font-size: 0.85rem; color: var(--ink-soft); display: flex; align-items: center; gap: 8px; }
  .editing { padding: 6px 10px; border-radius: 10px; background: var(--surface-2); color: var(--ink); }
  .editing .btn { margin-left: auto; }
  .dots { display: inline-flex; gap: 3px; }
  .dots i { width: 5px; height: 5px; border-radius: 50%; background: currentColor; animation: blink 1.2s infinite; }
  .dots i:nth-child(2) { animation-delay: 0.2s; }
  .dots i:nth-child(3) { animation-delay: 0.4s; }
  @keyframes blink { 0%, 80%, 100% { opacity: 0.25; } 40% { opacity: 1; } }
  :global([data-motion='reduce']) .dots i { animation: none; opacity: 0.6; }
  .actions { display: grid; gap: 6px; width: min(360px, 100%); }
  .pick { display: flex; justify-content: space-between; gap: 4px; padding-bottom: 8px; border-bottom: 2px solid var(--line); }
  .pick button { font-size: 1.5rem; width: 46px; height: 46px; border-radius: 50%; border: 2px solid transparent; background: var(--surface-2); cursor: pointer; }
  .pick button.on { border-color: var(--accent); }
  .act { font: inherit; text-align: left; padding: 10px 12px; border: 0; border-radius: 10px; background: none; color: var(--ink); cursor: pointer; }
  .act:hover, .act:focus-visible { background: var(--surface-2); }
  .act.danger { color: #c0392b; }
  .viewer { background: rgba(0, 0, 0, 0.85); }
  .vbox { display: grid; gap: 10px; justify-items: center; max-width: 100%; max-height: 100%; }
  .tools { padding: 0; margin: 0; max-width: none; display: flex; gap: 8px; }
  .vbox img { max-width: 100%; max-height: calc(100dvh - 90px); object-fit: contain; border-radius: 8px; }
  @media (pointer: coarse) {
    /* L'appui long ouvre le menu du message (au lieu de sélectionner le texte) */
    .body { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; }
    .more { opacity: 0.55; }
  }
  .compose { display: flex; gap: 6px; }
  .compose input { flex: 1; min-width: 0; }
  .compose .tools { display: contents; }
  .compose .more-tools { display: none; }
  .sendb .arrow { display: none; }
  @media (max-width: 420px) {
    .sendb .lbl { display: none; }
    .sendb .arrow { display: inline; }
    /* Dessin, photo et émojis derrière « ＋ » : le champ garde la place d'afficher « Ton message… » */
    .compose { gap: 4px; position: relative; }
    .compose .more-tools { display: inline-flex; padding: 0; min-width: 40px; font-size: 1.2rem; }
    .compose .tools { display: none; }
    .compose.tools-open .tools {
      display: flex; gap: 6px; position: absolute; bottom: calc(100% + 6px); left: 0; z-index: 5;
      padding: 6px; border-radius: 14px; background: var(--surface); border: 1px solid var(--line); box-shadow: var(--shadow);
    }
    .compose.tools-open .tools .btn { min-width: 44px; min-height: 44px; font-size: 1.1rem; }
    .compose > .sendb { padding: 0 12px; }
  }
  .backdrop { position: fixed; inset: 0; z-index: 60; background: rgba(0, 0, 0, 0.45); display: grid; place-items: center; padding: 12px; }
  .dialog { background: var(--surface); border-radius: 16px; padding: 16px; width: min(440px, 100%); max-height: 100%; overflow: auto; }
  label.person { cursor: pointer; }
  @media (max-width: 760px) {
    .layout { grid-template-columns: minmax(0, 1fr); height: calc(100dvh - 40px - var(--tab-h)); }
    .thread-open .list { display: none; }
    .back { display: inline-flex; }
    .placeholder { display: none; }
    .sheet { place-items: end center; padding: 0; }
    .sheet .dialog { width: 100%; border-radius: 18px 18px 0 0; padding-bottom: max(16px, env(safe-area-inset-bottom)); }
  }
</style>
