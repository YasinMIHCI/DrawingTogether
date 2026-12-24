// Fonction Supabase « push » : prévient les appareils d'un compte même quand le site est fermé (Web Push).
//   GET  → clé publique d'envoi, demandée par le site quand on active l'option (créée au premier appel)
//   POST → appelée par la base (social-10.sql) à chaque nouvelle ligne de public.notifications ou public.messages
//
// Installation (une fois) — voir README, section « Notifications » :
//   1. lancer supabase/social-10.sql dans SQL Editor
//   2. Edge Functions → créer une fonction nommée « push » avec ce fichier, « Verify JWT » désactivé
// Aucun secret à saisir : tout est dans la table privée push_config.
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const secretKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}').default || '';
const db = createClient(Deno.env.get('SUPABASE_URL')!, secretKey, { auth: { persistSession: false } });
/** Adresse de contact exigée par les services de notification (Google, Mozilla, Apple) */
const SUBJECT = 'https://yasinmihci.github.io/DrawingTogether/';
const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'apikey, authorization, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };

type Lang = 'fr' | 'en';
type Kind = 'friend_request' | 'friend_accept' | 'like' | 'comment' | 'group_add' | 'reply';
const TEXT: Record<Lang, Record<Kind, string>> = {
  fr: {
    friend_request: '{name} veut être ton ami·e.',
    friend_accept: '{name} a accepté ta demande d’ami.',
    like: '{name} a dit « Ouais ! » à ta publication.',
    comment: '{name} a commenté ta publication.',
    group_add: '{name} t’a ajouté·e à un groupe.',
    reply: '{name} a répondu à ton dessin.',
  },
  en: {
    friend_request: '{name} wants to be your friend.',
    friend_accept: '{name} accepted your friend request.',
    like: '{name} gave your post a Yeah!',
    comment: '{name} commented on your post.',
    group_add: '{name} added you to a group.',
    reply: '{name} replied to your drawing.',
  },
};
const DRAWING: Record<Lang, string> = { fr: '🎨 Un dessin', en: '🎨 A drawing' };
const BOUILLE: Record<Lang, string> = { fr: '🙂 Une Bouille', en: '🙂 A Bouille' };

interface Config { secret: string; public_key: string; private_key: string }
let cached: Config | null = null;
/** Réglages de l'envoi ; les clés manquantes sont créées une seule fois (deux appels en même temps gardent les mêmes). */
async function config(): Promise<Config> {
  if (cached) return cached;
  const read = async () => {
    const { data, error } = await db.from('push_config').select('secret, public_key, private_key').single();
    if (error) throw new Error(`push_config : ${error.message} (social-10.sql est-il lancé ?)`);
    return data as Config;
  };
  let c = await read();
  if (!c.public_key || !c.private_key) {
    const k = webpush.generateVAPIDKeys();
    await db.from('push_config').update({ public_key: k.publicKey, private_key: k.privateKey }).is('public_key', null);
    c = await read();
  }
  return (cached = c);
}

interface Note { title: string; body: string; hash: string; tag: string }
interface Job { users: string[]; note: (lang: Lang) => Note }

async function nameOf(id: string): Promise<{ name: string; username: string }> {
  const { data } = await db.from('profiles').select('username, display_name').eq('id', id).maybeSingle();
  return { name: data?.display_name || data?.username || '?', username: data?.username ?? '' };
}

async function notificationJob(id: string): Promise<Job | null> {
  const { data: n } = await db.from('notifications').select('user_id, actor_id, kind, post_id, conversation_id').eq('id', id).maybeSingle();
  if (!n) return null;
  const { name, username } = await nameOf(n.actor_id);
  const kind = n.kind as Kind;
  let hash = `#/u/${username}`;
  if (n.post_id && (kind === 'like' || kind === 'comment' || kind === 'reply')) hash = `#/post/${n.post_id}`;
  else if (kind === 'group_add' && n.conversation_id) hash = `#/messages/${n.conversation_id}`;
  else if (kind === 'friend_request') hash = '#/friends';
  return {
    users: [n.user_id],
    note: (lang) => ({ title: 'DrawingTogether', body: (TEXT[lang][kind] ?? '{name}').replace('{name}', () => name), hash, tag: `${kind}-${n.post_id ?? n.conversation_id ?? n.actor_id}` }),
  };
}

async function messageJob(id: string): Promise<Job | null> {
  const { data: m } = await db.from('messages').select('conversation_id, sender_id, body, post_id').eq('id', id).maybeSingle();
  if (!m) return null;
  const [{ data: members }, { data: conv }, { name }] = await Promise.all([
    db.from('conversation_members').select('user_id').eq('conversation_id', m.conversation_id).neq('user_id', m.sender_id),
    db.from('conversations').select('kind, name').eq('id', m.conversation_id).maybeSingle(),
    nameOf(m.sender_id),
  ]);
  const text = (m.body ?? '').trim();
  return {
    users: (members ?? []).map((x) => x.user_id),
    note: (lang) => {
      const short = /#\/bouille\/~/.test(text) ? BOUILLE[lang] : text ? (text.length > 140 ? `${[...text].slice(0, 139).join('')}…` : text) : DRAWING[lang];
      const group = conv?.kind === 'group';
      // Même étiquette que les notifications du site ouvert (src/social/store.svelte.ts) : jamais deux fois le même message
      return { title: group ? conv.name || 'DrawingTogether' : name, body: group ? `${name}${lang === 'fr' ? ' ' : ''}: ${short}` : short, hash: `#/messages/${m.conversation_id}`, tag: `dt-msg-${m.conversation_id}` };
    },
  };
}

async function send(job: Job, c: Config): Promise<string> {
  const { data: subs } = await db.from('push_subscriptions').select('endpoint, p256dh, auth, locale').in('user_id', job.users);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all((subs ?? []).map(async (s) => {
    try {
      const r = webpush.generateRequestDetails({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(job.note(s.locale === 'en' ? 'en' : 'fr')), {
        TTL: 86400, urgency: 'high', vapidDetails: { subject: SUBJECT, publicKey: c.public_key, privateKey: c.private_key },
      });
      const { 'Content-Length': _, ...headers } = r.headers as Record<string, string>;
      const res = await fetch(s.endpoint, { method: 'POST', headers, body: new Uint8Array(r.body), redirect: 'manual', signal: AbortSignal.timeout(8000) });
      await res.body?.cancel();
      // Appareil désabonné (ou site désinstallé) : on l'oublie
      if (res.status === 404 || res.status === 410) gone.push(s.endpoint);
      else if (res.ok) sent++;
      else console.error('push refusé', new URL(s.endpoint).host, res.status);
    } catch (e) {
      console.error('push', (e as Error).message);
    }
  }));
  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone);
  return `sent ${sent}`;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: CORS });
  try {
    const c = await config();
    if (req.method === 'GET') return Response.json({ key: c.public_key }, { headers: CORS });
    if (!c.secret || req.headers.get('x-push-secret') !== c.secret) return new Response('forbidden', { status: 403 });
    const body = await req.json().catch(() => null);
    const id = String(body?.id ?? '');
    const job = !id ? null : body.table === 'notifications' ? await notificationJob(id) : body.table === 'messages' ? await messageJob(id) : null;
    return new Response(job?.users.length ? await send(job, c) : 'ignored');
  } catch (e) {
    console.error((e as Error).message);
    return new Response('not ready', { status: 503, headers: CORS });
  }
});
