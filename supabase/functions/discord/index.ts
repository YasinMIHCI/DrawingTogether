// Fonction Supabase « discord » : la commande /dessin crée une partie depuis Discord.
// Installation (une fois) : voir docs/DISCORD.md.
//   supabase secrets set DISCORD_PUBLIC_KEY=… APP_URL=https://…/DrawingTogether/
//   supabase functions deploy discord --no-verify-jwt
import { handleInteraction, verifyDiscord } from './handler.ts';

const PUBLIC_KEY = Deno.env.get('DISCORD_PUBLIC_KEY') ?? '';
const APP_URL = Deno.env.get('APP_URL') ?? 'https://yasinmihci.github.io/DrawingTogether/';

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('Not found', { status: 404 });
  const body = await req.text();
  if (!(await verifyDiscord(body, req.headers.get('x-signature-ed25519'), req.headers.get('x-signature-timestamp'), PUBLIC_KEY))) {
    return new Response('Bad signature', { status: 401 });
  }
  const reply = handleInteraction(JSON.parse(body), APP_URL);
  if (reply.followup) {
    const { url, body: msg } = reply.followup;
    // Envoyé juste après la réponse (Discord n'accepte le suivi qu'une fois la réponse reçue)
    const send = new Promise((r) => setTimeout(r, 300)).then(() =>
      fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(msg) })).catch(() => {});
    // @ts-ignore EdgeRuntime existe sur Supabase
    globalThis.EdgeRuntime?.waitUntil?.(send);
  }
  return new Response(JSON.stringify(reply.body), { headers: { 'content-type': 'application/json' } });
});
