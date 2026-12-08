// Fonction Supabase « push » : envoie une notification Web Push sur les appareils d'un compte
// à chaque nouvelle ligne de public.notifications (« Bob a répondu à ton dessin »).
//
// Installation (une fois) — voir README, section « Notifications sur le téléphone » :
//   npx web-push generate-vapid-keys
//   supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:… PUSH_WEBHOOK_SECRET=…
//   supabase functions deploy push --no-verify-jwt
//   Database → Webhooks : INSERT sur public.notifications → cette fonction, en-tête x-push-secret = PUSH_WEBHOOK_SECRET
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';

const SECRET = Deno.env.get('PUSH_WEBHOOK_SECRET') ?? '';
webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY') ?? '',
  Deno.env.get('VAPID_PRIVATE_KEY') ?? '',
);
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

type Kind = 'friend_request' | 'friend_accept' | 'like' | 'comment' | 'group_add' | 'reply';
const TEXT: Record<'fr' | 'en', Record<Kind, string>> = {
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

function hashFor(n: { kind: Kind; post_id: string | null; conversation_id: string | null }, username: string): string {
  if (n.post_id && (n.kind === 'like' || n.kind === 'comment' || n.kind === 'reply')) return `#/post/${n.post_id}`;
  if (n.kind === 'group_add' && n.conversation_id) return `#/messages/${n.conversation_id}`;
  if (n.kind === 'friend_request') return '#/friends';
  return `#/u/${username}`;
}

Deno.serve(async (req) => {
  if (!SECRET || req.headers.get('x-push-secret') !== SECRET) return new Response('forbidden', { status: 403 });
  const body = await req.json().catch(() => null);
  const n = body?.record;
  if (body?.type !== 'INSERT' || body?.table !== 'notifications' || !n?.user_id) return new Response('ignored');

  const [{ data: subs }, { data: actor }] = await Promise.all([
    db.from('push_subscriptions').select('endpoint, p256dh, auth, locale').eq('user_id', n.user_id),
    db.from('profiles').select('username, display_name').eq('id', n.actor_id).maybeSingle(),
  ]);
  if (!subs?.length) return new Response('no device');
  const name = actor?.display_name || actor?.username || '?';

  const gone: string[] = [];
  await Promise.all(subs.map(async (s) => {
    const lang = s.locale === 'en' ? 'en' : 'fr';
    const payload = JSON.stringify({
      title: 'DrawingTogether',
      body: (TEXT[lang][n.kind as Kind] ?? '{name}').replace('{name}', name),
      hash: hashFor(n, actor?.username ?? ''),
      tag: `${n.kind}-${n.post_id ?? n.conversation_id ?? n.actor_id}`,
    });
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 });
    } catch (e) {
      // Appareil désabonné (ou site désinstallé) : on l'oublie
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.endpoint);
    }
  }));
  if (gone.length) await db.from('push_subscriptions').delete().in('endpoint', gone);
  return new Response(`sent ${subs.length - gone.length}`);
});
