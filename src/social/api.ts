import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from '../net/supabase';
import { auth } from './auth.svelte';
import { normalizeUsername } from './username';
import { videoExtension } from '../lib/media';

export interface PublicProfile {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio?: string;
  /** Bouille (JSON) quand elle a été demandée */
  bouille?: unknown;
}

const PROFILE_COLS = 'id, username, display_name, avatar_url';

/**
 * Profils toujours lus avec leur Bouille : c'est elle qu'on affiche partout (voir PlayerAvatar),
 * jamais la vieille capture PNG. Si la colonne « bouille » manque (social-2.sql pas lancé), on relit sans.
 */
async function withBouille<T>(run: (cols: string) => PromiseLike<{ data: T; error: { message: string } | null }>, extra = '') {
  const r = await run(`${PROFILE_COLS}, bouille${extra}`);
  return r.error ? run(PROFILE_COLS + extra) : r;
}
const me = () => auth.userId!;

async function sb() {
  return getSupabase();
}

function check<T>(r: { data: T; error: { message: string } | null }): T {
  if (r.error) throw new Error(r.error.message);
  return r.data;
}

// ===================== Profils =====================

export async function searchProfiles(query: string): Promise<PublicProfile[]> {
  const q = normalizeUsername(query);
  if (q.length < 2) return [];
  const client = await sb();
  const r = await withBouille((cols) => client.from('profiles').select(cols).ilike('username', `${q}%`).neq('id', me()).limit(12));
  return check(r) as unknown as PublicProfile[];
}

export async function profileByUsername(username: string): Promise<PublicProfile | null> {
  const client = await sb();
  const r = await withBouille((cols) => client.from('profiles').select(cols).eq('username', normalizeUsername(username)).maybeSingle(), ', bio');
  return check(r) as unknown as PublicProfile | null;
}

export async function profilesByIds(ids: string[]): Promise<Map<string, PublicProfile>> {
  const uniq = [...new Set(ids)].filter(Boolean);
  if (!uniq.length) return new Map();
  const client = await sb();
  const r = await withBouille((cols) => client.from('profiles').select(cols).in('id', uniq));
  return new Map((check(r) as unknown as PublicProfile[]).map((p) => [p.id, p]));
}

// ===================== Amis =====================

export interface FriendState {
  friends: PublicProfile[];
  incoming: PublicProfile[];
  outgoing: PublicProfile[];
}

export async function friendState(): Promise<FriendState> {
  const rows = check(await (await sb()).from('friendships').select('requester, addressee, status')) as {
    requester: string; addressee: string; status: string;
  }[];
  const other = (r: { requester: string; addressee: string }) => (r.requester === me() ? r.addressee : r.requester);
  const profiles = await profilesByIds(rows.map(other));
  const pick = (f: (r: (typeof rows)[number]) => boolean) =>
    rows.filter(f).map((r) => profiles.get(other(r))).filter((p): p is PublicProfile => !!p);
  return {
    friends: pick((r) => r.status === 'accepted').sort((a, b) => a.username.localeCompare(b.username)),
    incoming: pick((r) => r.status === 'pending' && r.addressee === me()),
    outgoing: pick((r) => r.status === 'pending' && r.requester === me()),
  };
}

export type Relation = 'self' | 'friend' | 'incoming' | 'outgoing' | 'none';

export function relationTo(state: FriendState, id: string): Relation {
  if (id === auth.userId) return 'self';
  if (state.friends.some((p) => p.id === id)) return 'friend';
  if (state.incoming.some((p) => p.id === id)) return 'incoming';
  if (state.outgoing.some((p) => p.id === id)) return 'outgoing';
  return 'none';
}

/** Demande d'ami ; si l'autre nous a déjà demandé, on accepte directement. */
export async function requestFriend(id: string): Promise<void> {
  const client = await sb();
  const back = await client.from('friendships').select('status').eq('requester', id).eq('addressee', me()).maybeSingle();
  if (back.data) return acceptFriend(id);
  check(await client.from('friendships').insert({ requester: me(), addressee: id, status: 'pending' }));
}

export async function acceptFriend(requesterId: string): Promise<void> {
  check(await (await sb()).from('friendships').update({ status: 'accepted' }).eq('requester', requesterId).eq('addressee', me()));
}

/** Refuser, annuler une demande ou retirer un ami. */
export async function removeFriend(id: string): Promise<void> {
  check(
    await (await sb())
      .from('friendships')
      .delete()
      .or(`and(requester.eq.${me()},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${me()})`),
  );
}

// ===================== Discussions =====================

export interface ConversationSummary {
  id: string;
  kind: 'direct' | 'group';
  name: string;
  avatar_url: string | null;
  updated_at: string;
  last_body: string | null;
  last_post: string | null;
  last_sender: string | null;
  unread: number;
  other_id: string | null;
  other?: PublicProfile;
  /** Dernier message : photo, ou supprimé (social-7.sql) */
  last_image?: string | null;
  last_deleted?: boolean | null;
}

export async function myConversations(): Promise<ConversationSummary[]> {
  const rows = check(await (await sb()).rpc('my_conversations')) as ConversationSummary[];
  const profiles = await profilesByIds(rows.filter((r) => r.kind === 'direct').map((r) => r.other_id!));
  return rows.map((r) => ({ ...r, unread: Number(r.unread), other: r.other_id ? profiles.get(r.other_id) : undefined }));
}

export async function openDirect(friendId: string): Promise<string> {
  return check(await (await sb()).rpc('open_direct', { friend: friendId })) as string;
}

export async function createGroup(name: string, members: string[]): Promise<string> {
  return check(await (await sb()).rpc('create_group', { group_name: name, members })) as string;
}

export async function addGroupMembers(conv: string, members: string[]): Promise<void> {
  check(await (await sb()).rpc('add_group_members', { conv, members }));
}

export async function renameGroup(conv: string, name: string): Promise<void> {
  check(await (await sb()).from('conversations').update({ name: name.trim().slice(0, 60) }).eq('id', conv));
}

export interface Member extends PublicProfile {
  role: 'owner' | 'member';
  /** Lu jusqu'à (pour « Vu ») */
  last_read_at?: string;
}

export async function conversationInfo(conv: string): Promise<{ kind: 'direct' | 'group'; name: string; members: Member[] }> {
  const client = await sb();
  const c = check(await client.from('conversations').select('kind, name').eq('id', conv).maybeSingle()) as { kind: 'direct' | 'group'; name: string } | null;
  // Lien vers une discussion supprimée, ou dont on ne fait plus partie (invisible pour nous)
  if (!c) throw new Error('notFound');
  const rows = check(await client.from('conversation_members').select('user_id, role, last_read_at').eq('conversation_id', conv)) as {
    user_id: string; role: 'owner' | 'member'; last_read_at: string;
  }[];
  const profiles = await profilesByIds(rows.map((r) => r.user_id));
  const members = rows.map((r) => ({ ...(profiles.get(r.user_id) as PublicProfile), role: r.role, last_read_at: r.last_read_at })).filter((m) => m.id);
  return { ...c, members };
}

/** Quitter un groupe (ou en retirer quelqu'un, pour le créateur). */
export async function removeMember(conv: string, userId: string): Promise<void> {
  check(await (await sb()).from('conversation_members').delete().eq('conversation_id', conv).eq('user_id', userId));
}

export interface Message {
  id: number;
  conversation_id: string;
  sender_id: string;
  body: string;
  post_id: string | null;
  created_at: string;
  /** social-7.sql : modifié le…, supprimé, photo */
  edited_at?: string | null;
  deleted?: boolean;
  image_path?: string | null;
}

export async function listMessages(conv: string, before?: string): Promise<Message[]> {
  let q = (await sb()).from('messages').select('*').eq('conversation_id', conv).order('created_at', { ascending: false }).limit(50);
  if (before) q = q.lt('created_at', before);
  return (check(await q) as Message[]).reverse();
}

export async function sendMessage(conv: string, body: string, postId: string | null = null): Promise<Message> {
  const r = await (await sb()).from('messages').insert({ conversation_id: conv, body: body.trim().slice(0, 2000), post_id: postId }).select().single();
  return check(r) as Message;
}

/** Réactions possibles sur un message (même liste que la base) */
export const REACTIONS = ['❤️', '😂', '😮', '😢', '👍', '🎨'] as const;
export interface Reaction {
  message_id: number;
  user_id: string;
  emoji: string;
}

/** Message avec photo : réduite (1600 px au plus) et envoyée dans le stockage privé de la discussion. */
export async function sendPhoto(conv: string, file: Blob, body = ''): Promise<Message> {
  const client = await sb();
  const jpeg = await shrinkImage(file);
  const path = `${conv}/${me()}/${crypto.randomUUID()}.jpg`;
  const up = await client.storage.from('messages').upload(path, jpeg, { contentType: 'image/jpeg' });
  if (up.error) throw new Error(up.error.message);
  const r = await client.from('messages').insert({ conversation_id: conv, body: body.trim().slice(0, 2000), image_path: path }).select().single();
  if (r.error) {
    await client.storage.from('messages').remove([path]);
    throw new Error(r.error.message);
  }
  return r.data as Message;
}

/** Réduit une photo (JPEG, 1600 px de côté au plus) ; l'orientation de l'appareil photo est respectée. */
export async function shrinkImage(file: Blob, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  const g = c.getContext('2d')!;
  // Fond blanc : les PNG transparents ne deviennent pas noirs en JPEG
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('jpeg'))), 'image/jpeg', 0.85));
}

const photoCache = new Map<string, Promise<string>>();
/** Photo d'un message (URL locale, mise en cache). */
export function messagePhoto(path: string): Promise<string> {
  let p = photoCache.get(path);
  if (!p) {
    p = sb().then(async (client) => {
      const r = await client.storage.from('messages').download(path);
      if (r.error || !r.data) throw new Error(r.error?.message ?? 'download');
      return URL.createObjectURL(r.data);
    });
    p.catch(() => photoCache.delete(path));
    photoCache.set(path, p);
  }
  return p;
}

export async function editMessage(id: number, body: string): Promise<void> {
  check(await (await sb()).rpc('edit_message', { mid: id, new_body: body.trim().slice(0, 2000) }));
}

/** Supprime son message (et sa photo). */
export async function deleteMessage(m: Message): Promise<void> {
  const client = await sb();
  if (m.image_path) await client.storage.from('messages').remove([m.image_path]);
  check(await client.rpc('delete_message', { mid: m.id }));
}

export async function listReactions(ids: number[]): Promise<Reaction[]> {
  if (!ids.length) return [];
  const r = await (await sb()).from('message_reactions').select('message_id, user_id, emoji').in('message_id', ids);
  return check(r) as Reaction[];
}

export async function setReaction(id: number, emoji: string, on: boolean): Promise<void> {
  const client = await sb();
  if (on) {
    const r = await client.from('message_reactions').insert({ message_id: id, emoji });
    if (r.error && !/duplicate/i.test(r.error.message)) throw new Error(r.error.message);
  } else {
    check(await client.from('message_reactions').delete().eq('message_id', id).eq('user_id', me()).eq('emoji', emoji));
  }
}

/**
 * Canal éphémère d'une discussion ouverte (rien n'est enregistré) : « … écrit », « vu »,
 * et un signal quand les réactions d'un message changent.
 */
export interface ConversationLive {
  typing(): void;
  read(at: string): void;
  reacted(id: number): void;
  leave(): void;
}
export async function joinConversation(
  conv: string,
  on: { typing: (user: string) => void; read: (user: string, at: string) => void; reacted: (id: number) => void },
): Promise<ConversationLive> {
  const client = await sb();
  const ch: RealtimeChannel = client.channel(`conv:${conv}`, { config: { broadcast: { self: false } } });
  ch.on('broadcast', { event: 'typing' }, (p) => typeof p.payload?.user === 'string' && on.typing(p.payload.user))
    .on('broadcast', { event: 'read' }, (p) => typeof p.payload?.user === 'string' && on.read(p.payload.user, String(p.payload.at)))
    .on('broadcast', { event: 'reacted' }, (p) => typeof p.payload?.id === 'number' && on.reacted(p.payload.id))
    .subscribe();
  const send = (event: string, payload: Record<string, unknown>) => void ch.send({ type: 'broadcast', event, payload });
  return {
    typing: () => send('typing', { user: me() }),
    read: (at) => send('read', { user: me(), at }),
    reacted: (id) => send('reacted', { id }),
    leave: () => void client.removeChannel(ch),
  };
}

/**
 * Marque la discussion comme lue ; renvoie l'heure enregistrée (pour prévenir les autres : « Vu »).
 * `seenUpTo` : heure du dernier message affiché ; on ne note jamais moins (horloge de l'appareil en retard).
 */
export async function markRead(conv: string, seenUpTo?: string): Promise<string> {
  const now = new Date().toISOString();
  const at = seenUpTo && Date.parse(seenUpTo) > Date.parse(now) ? seenUpTo : now;
  await (await sb()).from('conversation_members').update({ last_read_at: at }).eq('conversation_id', conv).eq('user_id', me());
  return at;
}

/** Nouveaux messages (de toutes mes discussions) et changements d'amitié, en direct. */
export async function subscribeSocial(
  onMessage: (m: Message) => void, onFriends: () => void, onNotify?: () => void, onMessageChange?: (m: Message) => void,
): Promise<() => void> {
  const client = await sb();
  const ch: RealtimeChannel = client
    .channel(`social:${me()}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, (p) => onMessage(p.new as Message))
    // Message modifié ou supprimé (social-7.sql)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'messages' }, (p) => onMessageChange?.(p.new as Message))
    .on('postgres_changes', { event: '*', schema: 'public', table: 'friendships' }, () => onFriends())
    .subscribe();
  // Canal à part : si la table des notifications n'existe pas encore, les messages restent en direct
  const nc: RealtimeChannel | null = onNotify
    ? client.channel(`notify:${me()}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${me()}` }, () => onNotify()).subscribe()
    : null;
  return () => {
    client.removeChannel(ch);
    if (nc) client.removeChannel(nc);
  };
}

// ===================== Dessins partagés =====================

export interface Post {
  id: string;
  owner_id: string;
  title: string;
  /** Texte de la publication (vide si dessin seul) */
  body: string;
  community_id?: string | null;
  hidden?: boolean;
  /** Semaine du défi (« 2026-W48 ») */
  challenge?: string | null;
  /** Humeur choisie en publiant (expression de la Bouille) */
  mood?: string | null;
  /** Visible par tout le monde (fil « Global ») ; sinon par les amis seulement (social-8.sql) */
  is_public?: boolean;
  /** Publication à laquelle celle-ci répond (« Dessine ta version », social-9.sql) */
  reply_to?: string | null;
  /** Time-lapse (GIF) publié avec le dessin (social-9.sql) */
  timelapse_path?: string | null;
  /** Vidéo venue d'une autre appli ; image_path est alors son aperçu (social-11.sql) */
  video_path?: string | null;
  /** Auteur de la publication à laquelle celle-ci répond (null si elle n'est plus visible) */
  reply_owner?: PublicProfile | null;
  image_path: string | null;
  width: number;
  height: number;
  created_at: string;
  owner?: PublicProfile;
  likes: number;
  liked: boolean;
  comments: number;
}

/** Qui voit une publication du fil : tout le monde (fil « Global ») ou mes amis seulement. */
export type Audience = 'public' | 'friends';

/** Publie un dessin et/ou un texte (visible par tout le monde ou par mes amis, et là où je le partage). */
export interface PostOptions {
  title?: string;
  body?: string;
  community?: string | null;
  challenge?: string | null;
  mood?: string | null;
  /** Envoyé seulement en message privé : jamais dans le fil (social-6.sql) */
  dmOnly?: boolean;
  /** Tout le monde (par défaut) ou mes amis seulement (social-8.sql) */
  audience?: Audience;
  /** Réponse à une autre publication (social-9.sql) */
  replyTo?: string | null;
  /** Time-lapse (GIF) publié avec le dessin (social-9.sql) */
  timelapse?: Blob | null;
  /** Vidéo (MP4, MOV, WebM) publiée avec son aperçu */
  video?: Blob | null;
}
export async function createPost(png: Blob | null, width: number, height: number, opt: PostOptions = {}): Promise<string> {
  const title = opt.title ?? '';
  const body = opt.body ?? '';
  const client = await sb();
  const id = crypto.randomUUID();
  let path: string | null = null;
  if (png) {
    // Dessin (PNG), photo (JPEG) ou GIF venus d'une autre appli
    const type = png.type === 'image/jpeg' || png.type === 'image/gif' ? png.type : 'image/png';
    path = `${me()}/${id}.${type === 'image/jpeg' ? 'jpg' : type.slice(6)}`;
    const up = await client.storage.from('posts').upload(path, png, { contentType: type });
    if (up.error) throw new Error(up.error.message);
  }
  let video: string | null = null;
  if (png && opt.video) {
    const type = opt.video.type || 'video/mp4';
    video = `${me()}/${id}.${videoExtension(type)}`;
    const up = await client.storage.from('posts').upload(video, opt.video, { contentType: type });
    if (up.error) {
      await client.storage.from('posts').remove([path!]);
      // Base pas encore prête (social-11.sql) : type de fichier ou taille refusés
      throw new Error(/mime|type|size|large|payload/i.test(up.error.message) ? 'video-unsupported' : up.error.message);
    }
  }
  let gif: string | null = null;
  if (png && opt.timelapse) {
    gif = `${me()}/${id}.gif`;
    // Le time-lapse est un bonus : sans lui (base pas encore à jour), on publie quand même le dessin
    const up = await client.storage.from('posts').upload(gif, opt.timelapse, { contentType: 'image/gif' });
    if (up.error) gif = null;
  }
  const row: Record<string, unknown> = { id, owner_id: me(), title: title.trim().slice(0, 80), image_path: path, width, height };
  if (body.trim()) row.body = body.trim().slice(0, 1000);
  if (opt.community) row.community_id = opt.community;
  if (opt.challenge) row.challenge = opt.challenge;
  if (opt.mood && opt.mood !== 'neutral') row.mood = opt.mood;
  if (opt.replyTo) row.reply_to = opt.replyTo;
  if (gif) row.timelapse_path = gif;
  if (video) row.video_path = video;
  if (opt.dmOnly) row.dm_only = true;
  else if ((opt.audience ?? 'public') === 'public') row.is_public = true;
  // Colonnes facultatives absentes tant que leur script n'est pas lancé : on publie sans (social-5 : défi, humeur ;
  // social-6 : message privé ; social-8 : public — sans elle, la publication reste réservée aux amis ;
  // social-9 : réponse et time-lapse)
  const optional = [['reply_to', 'timelapse_path'], ['is_public'], ['dm_only'], ['challenge', 'mood']];
  let r = await client.from('posts').insert(row);
  if (r.error && video && /video_path/i.test(r.error.message)) {
    // Sans la colonne, la vidéo serait perdue : on ne publie pas un aperçu tout seul
    await client.storage.from('posts').remove([path!, video]);
    throw new Error('video-unsupported');
  }
  // Défi du jour refusé par une base sans social-12.sql : publié sans le défi plutôt que pas du tout
  if (r.error && row.challenge && /posts_challenge_format/i.test(r.error.message)) {
    delete row.challenge;
    r = await client.from('posts').insert(row);
  }
  for (let i = 0; r.error && i < optional.length; i++) {
    const msg = r.error.message;
    const cols = optional.find((g) => g.some((c) => c in row && new RegExp(c, 'i').test(msg)))
      ?? (/column/i.test(msg) ? optional.find((g) => g.some((c) => c in row)) : undefined);
    if (!cols) break;
    cols.forEach((c) => delete row[c]);
    r = await client.from('posts').insert(row);
  }
  check(r);
  if (gif && !row.timelapse_path) await client.storage.from('posts').remove([gif]);
  return id;
}

// Colonnes ajoutées par les scripts social-2 / 4 / 5 / 8 / 9 : on se replie si elles n'existent pas encore
const COLSETS = ['body, community_id, hidden, challenge, mood, is_public, reply_to, timelapse_path, video_path, ', 'body, community_id, hidden, challenge, mood, is_public, reply_to, timelapse_path, ', 'body, community_id, hidden, challenge, mood, is_public, ', 'body, community_id, hidden, challenge, mood, ', 'body, community_id, hidden, ', 'body, ', ''];
let colset = 0;
/** La colonne « dm_only » existe-t-elle ? (social-6.sql) */
let dmCol = true;
export interface FeedOptions {
  owner?: string;
  /** Seulement ces auteurs (le fil « Amis » : moi et mes amis). Sans filtre : tout ce que je peux voir (fil « Global ») */
  owners?: string[];
  ids?: string[];
  community?: string;
  challenge?: string;
  /** Les réponses (« Dessine ta version ») à cette publication */
  replyTo?: string;
  limit?: number;
  before?: string;
}
export async function feed(options: FeedOptions = {}): Promise<Post[]> {
  const run = async (extra: string) => {
    let q = (await sb())
      .from('posts')
      .select(`id, owner_id, title, ${extra}image_path, width, height, created_at, post_likes(user_id), post_comments(count)`)
      .order('created_at', { ascending: false })
      .limit(options.limit ?? 30);
    if (options.owner) q = q.eq('owner_id', options.owner);
    if (options.ids) q = q.in('id', options.ids);
    if (options.owners) q = q.in('owner_id', options.owners);
    if (options.community) q = q.eq('community_id', options.community);
    if (options.challenge) q = q.eq('challenge', options.challenge);
    if (options.replyTo) q = q.eq('reply_to', options.replyTo);
    if (options.before) q = q.lt('created_at', options.before);
    // Les dessins envoyés en message privé ne vont pas dans les listes (fil, profils, salons) ; ils restent
    // lisibles quand on les demande par leur numéro (les messages)
    if (dmCol && !options.ids) q = q.eq('dm_only', false);
    return q;
  };
  let r = await run(COLSETS[colset]);
  if (r.error && dmCol && /dm_only/i.test(r.error.message)) {
    dmCol = false;
    r = await run(COLSETS[colset]);
  }
  // Repli sur moins de colonnes seulement si l'erreur vient bien d'une colonne absente du SELECT
  // (un filtre « challenge » sur une base sans la colonne échoue aussi : on le laisse remonter)
  const missingCol = (msg: string) => /column|does not exist|schema cache/i.test(msg) && !(options.challenge && /challenge/i.test(msg))
    && !(options.replyTo && /reply_to/i.test(msg));
  while (r.error && missingCol(r.error.message) && colset < COLSETS.length - 1) {
    r = await run(COLSETS[++colset]);
  }
  const rows = (check(r) as unknown[]).map((x) => ({ body: '', ...(x as object) })) as (Omit<Post, 'likes' | 'liked' | 'comments' | 'owner'> & {
    post_likes: { user_id: string }[]; post_comments: { count: number }[];
  })[];
  // « en réponse à @carol » : auteurs des publications d'origine (seulement celles que je peux voir)
  const parents = [...new Set(rows.map((r) => r.reply_to).filter((x): x is string => !!x))];
  const parentOwner = new Map<string, string>();
  if (parents.length) {
    const pr = await (await sb()).from('posts').select('id, owner_id').in('id', parents);
    for (const p of (pr.data ?? []) as { id: string; owner_id: string }[]) parentOwner.set(p.id, p.owner_id);
  }
  const profiles = await profilesByIds([...rows.map((r) => r.owner_id), ...parentOwner.values()]);
  return rows.map(({ post_likes, post_comments, ...r }) => ({
    ...r,
    owner: profiles.get(r.owner_id),
    reply_owner: r.reply_to ? profiles.get(parentOwner.get(r.reply_to) ?? '') ?? null : undefined,
    likes: post_likes.length,
    liked: post_likes.some((l) => l.user_id === auth.userId),
    comments: post_comments[0]?.count ?? 0,
  }));
}

const imageCache = new Map<string, Promise<string>>();
/** Image d'un dessin partagé (URL locale, mise en cache). */
export function postImage(path: string): Promise<string> {
  let p = imageCache.get(path);
  if (!p) {
    p = sb().then(async (client) => {
      const r = await client.storage.from('posts').download(path);
      if (r.error || !r.data) throw new Error(r.error?.message ?? 'download');
      return URL.createObjectURL(r.data);
    });
    p.catch(() => imageCache.delete(path));
    imageCache.set(path, p);
  }
  return p;
}

const mediaCache = new Map<string, Promise<string>>();
/**
 * Adresse temporaire d'une vidéo publiée : lue au fil de l'eau (pas besoin de tout télécharger
 * avant de voir le début), et seulement quand on appuie sur « Lire ».
 */
export function postMedia(path: string): Promise<string> {
  let p = mediaCache.get(path);
  if (!p) {
    p = sb().then(async (client) => {
      const r = await client.storage.from('posts').createSignedUrl(path, 3600);
      if (r.error || !r.data) throw new Error(r.error?.message ?? 'url');
      return r.data.signedUrl;
    });
    p.catch(() => mediaCache.delete(path));
    mediaCache.set(path, p);
    // L'adresse expire au bout d'une heure
    setTimeout(() => mediaCache.delete(path), 50 * 60 * 1000);
  }
  return p;
}

export async function setLike(postId: string, like: boolean): Promise<void> {
  const client = await sb();
  if (like) check(await client.from('post_likes').insert({ post_id: postId, user_id: me() }));
  else check(await client.from('post_likes').delete().eq('post_id', postId).eq('user_id', me()));
}

export interface Comment {
  id: number;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author?: PublicProfile;
}

export async function listComments(postId: string): Promise<Comment[]> {
  const rows = check(await (await sb()).from('post_comments').select('*').eq('post_id', postId).order('created_at')) as Comment[];
  const profiles = await profilesByIds(rows.map((r) => r.user_id));
  return rows.map((r) => ({ ...r, author: profiles.get(r.user_id) }));
}

export async function addComment(postId: string, body: string): Promise<void> {
  check(await (await sb()).from('post_comments').insert({ post_id: postId, user_id: me(), body: body.trim().slice(0, 500) }));
}

export async function deleteComment(id: number): Promise<void> {
  check(await (await sb()).from('post_comments').delete().eq('id', id));
}

export async function deletePost(post: Post): Promise<void> {
  const client = await sb();
  const r = await client.from('posts').delete().eq('id', post.id).select('id');
  check(r);
  if (!r.data?.length) throw new Error('forbidden');
  const files = [post.image_path, post.timelapse_path, post.video_path].filter((f): f is string => !!f);
  if (files.length) await client.storage.from('posts').remove(files);
}

/** Publications aimées (« Ouais ! ») par quelqu'un, parmi celles que je peux voir. */
export async function likedPosts(userId: string, limit = 30): Promise<Post[]> {
  const rows = check(await (await sb()).from('post_likes').select('post_id').eq('user_id', userId).order('created_at', { ascending: false }).limit(limit)) as { post_id: string }[];
  if (!rows.length) return [];
  const posts = await feed({ ids: rows.map((r) => r.post_id), limit });
  const order = new Map(rows.map((r, i) => [r.post_id, i]));
  return posts.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

export interface ProfileStats {
  friends: number;
  posts: number;
  likes_given: number;
}

/** Compteurs d'une page profil (null si social-2.sql n'est pas installé). */
export async function profileStats(userId: string): Promise<ProfileStats | null> {
  const r = await (await sb()).rpc('profile_stats', { uid: userId });
  if (r.error || !r.data?.[0]) return null;
  const s = r.data[0] as Record<string, number | string>;
  return { friends: Number(s.friends), posts: Number(s.posts), likes_given: Number(s.likes_given) };
}

export interface ProfileWithBouille extends PublicProfile {
  bouille: unknown;
}

/** Profils avec leur Bouille (pour la place de l'accueil). */
export async function profilesWithBouille(ids: string[]): Promise<ProfileWithBouille[]> {
  if (!ids.length) return [];
  const r = await (await sb()).from('profiles').select(`${PROFILE_COLS}, bouille`).in('id', ids);
  return r.error ? [] : (r.data as ProfileWithBouille[]);
}

// ===================== Notifications =====================

export type NotificationKind = 'friend_request' | 'friend_accept' | 'like' | 'comment' | 'group_add' | 'reply';
export interface Notification {
  id: number;
  actor_id: string;
  kind: NotificationKind;
  post_id: string | null;
  conversation_id: string | null;
  read: boolean;
  created_at: string;
  actor?: PublicProfile;
}

export async function listNotifications(limit = 50): Promise<Notification[]> {
  const rows = check(await (await sb()).from('notifications').select('*').order('created_at', { ascending: false }).limit(limit)) as Notification[];
  const profiles = await profilesByIds(rows.map((r) => r.actor_id));
  return rows.map((r) => ({ ...r, actor: profiles.get(r.actor_id) }));
}

/** Nombre de notifications non lues (0 si social-3.sql n'est pas installé). */
export async function unreadNotifications(): Promise<number> {
  const r = await (await sb()).from('notifications').select('id', { count: 'exact', head: true }).eq('read', false);
  return r.error ? 0 : (r.count ?? 0);
}

export async function markNotificationsRead(): Promise<void> {
  await (await sb()).from('notifications').update({ read: true }).eq('read', false).eq('user_id', me());
}

export async function clearNotifications(): Promise<void> {
  await (await sb()).from('notifications').delete().eq('user_id', me());
}

// ===================== Salons publics =====================

export interface Community {
  id: string;
  name_fr: string;
  name_en: string;
  desc_fr: string;
  desc_en: string;
  icon: string;
  color: string;
  featured: boolean;
  position: number;
  favorite: boolean;
}

let communityCache: Promise<Community[]> | null = null;
/** Salons (null si social-4.sql n'est pas installé). */
export async function listCommunities(refresh = false): Promise<Community[] | null> {
  if (refresh || !communityCache) {
    communityCache = (async () => {
      const client = await sb();
      const [c, f] = await Promise.all([
        client.from('communities').select('*').order('position'),
        client.from('community_favorites').select('community_id'),
      ]);
      if (c.error) throw new Error(c.error.message);
      const favs = new Set(((f.data ?? []) as { community_id: string }[]).map((x) => x.community_id));
      return (c.data as Community[]).map((x) => ({ ...x, favorite: favs.has(x.id) }));
    })();
    communityCache.catch(() => (communityCache = null));
  }
  return communityCache.catch(() => null);
}

export async function setFavorite(community: string, on: boolean): Promise<void> {
  const client = await sb();
  if (on) check(await client.from('community_favorites').insert({ community_id: community, user_id: me() }));
  else check(await client.from('community_favorites').delete().eq('community_id', community).eq('user_id', me()));
  communityCache = null;
}

export type ReportReason = 'spam' | 'offensive' | 'other';
export async function reportPost(postId: string, reason: ReportReason): Promise<void> {
  const r = await (await sb()).from('reports').insert({ post_id: postId, reporter: me(), reason });
  // Déjà signalé par moi : rien à faire
  if (r.error && !r.error.message.includes('duplicate')) throw new Error(r.error.message);
}

let moderator: Promise<boolean> | null = null;
export function isModerator(): Promise<boolean> {
  moderator ??= sb().then(async (c) => {
    const r = await c.rpc('is_moderator');
    return !r.error && r.data === true;
  });
  return moderator;
}

export interface ReportedPost {
  post: Post;
  reasons: Record<ReportReason, number>;
}
/** Publications signalées (modération). */
export async function reportedPosts(): Promise<ReportedPost[]> {
  const rows = check(await (await sb()).from('reports').select('post_id, reason')) as { post_id: string; reason: ReportReason }[];
  const by = new Map<string, Record<ReportReason, number>>();
  for (const r of rows) {
    const x = by.get(r.post_id) ?? { spam: 0, offensive: 0, other: 0 };
    x[r.reason]++;
    by.set(r.post_id, x);
  }
  if (!by.size) return [];
  const posts = await feed({ ids: [...by.keys()], limit: 100 });
  return posts.map((post) => ({ post, reasons: by.get(post.id)! }));
}

export async function setHidden(postId: string, hidden: boolean): Promise<void> {
  check(await (await sb()).from('posts').update({ hidden }).eq('id', postId));
}
export async function dismissReports(postId: string): Promise<void> {
  check(await (await sb()).from('reports').delete().eq('post_id', postId));
}
