import { describe, expect, it } from 'vitest';
import { COMMAND, handleInteraction, roomCode, verifyDiscord } from '../supabase/functions/discord/handler';
import { isValidCode } from '../src/net/room';
import registerScript from '../scripts/discord-register.mjs?raw';

const hex = (b: ArrayBuffer | Uint8Array) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');

describe('commande Discord /dessin', () => {
  it('vérifie la signature Ed25519 de Discord', async () => {
    const keys = (await crypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify'])) as CryptoKeyPair;
    const pub = hex(await crypto.subtle.exportKey('raw', keys.publicKey));
    const body = '{"type":1}';
    const sig = hex(await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode('1700000000' + body)));
    expect(await verifyDiscord(body, sig, '1700000000', pub)).toBe(true);
    expect(await verifyDiscord(body + ' ', sig, '1700000000', pub)).toBe(false);
    expect(await verifyDiscord(body, sig, '1700000001', pub)).toBe(false);
    expect(await verifyDiscord(body, null, '1700000000', pub)).toBe(false);
    expect(await verifyDiscord(body, 'zz', '1700000000', pub)).toBe(false);
  });

  it('répond au PING et crée une partie avec un code valide', () => {
    expect(handleInteraction({ type: 1 }, 'https://x/').body).toEqual({ type: 1 });
    for (let i = 0; i < 200; i++) expect(isValidCode(roomCode())).toBe(true);
    const r = handleInteraction({ type: 2, locale: 'fr', token: 'tok', application_id: '42', data: { name: 'dessin' } }, 'https://site/app', 'ABCDEF');
    const json = JSON.stringify(r.body);
    expect(json).toContain('https://site/app/#/games/ABCDEF');
    expect(json).not.toContain('host=1'); // le lien d'hôte ne va qu'à la personne qui a lancé la commande
    expect(r.followup?.url).toBe('https://discord.com/api/v10/webhooks/42/tok');
    expect(JSON.stringify(r.followup?.body)).toContain('#/games/ABCDEF?host=1');
    expect((r.followup?.body as { flags: number }).flags).toBe(64);
  });

  it('le script d’enregistrement déclare la même commande', () => {
    const src = registerScript;
    expect(src).toContain(`name: '${COMMAND.name}'`);
    expect(src).toContain(COMMAND.description_localizations.fr);
  });
});
