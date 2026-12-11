/**
 * Commande Discord « /dessin » : crée une partie DrawingTogether depuis un salon Discord.
 * Logique sans dépendance à Deno (testée avec vitest) ; index.ts la branche sur Deno.serve.
 *
 * Réponse : un message public avec le lien pour rejoindre, puis un message visible seulement par la personne
 * qui a tapé la commande, avec le lien pour ouvrir la partie (elle en est l'hôte).
 * Rien n'est enregistré : la salle n'existe qu'une fois l'hôte arrivé, comme pour une partie créée sur le site.
 */

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function roomCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 248 = 8 × 31 : pas de biais vers les premiers caractères
  let s = '';
  while (s.length < 6) for (const b of random(12)) if (b < 248 && s.length < 6) s += CODE_CHARS[b % 31];
  return s;
}

const hexBytes = (hex: string) => Uint8Array.from(hex.match(/../g) ?? [], (h) => parseInt(h, 16));

/** Vérifie la signature Ed25519 que Discord met sur chaque requête (obligatoire, sinon Discord refuse l'adresse). */
export async function verifyDiscord(body: string, signature: string | null, timestamp: string | null, publicKeyHex: string): Promise<boolean> {
  if (!signature || !timestamp || !/^[0-9a-f]{128}$/i.test(signature) || !/^[0-9a-f]{64}$/i.test(publicKeyHex)) return false;
  try {
    const key = await crypto.subtle.importKey('raw', hexBytes(publicKeyHex), { name: 'Ed25519' }, false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, hexBytes(signature), new TextEncoder().encode(timestamp + body));
  } catch {
    return false;
  }
}

interface Interaction {
  type: number;
  token?: string;
  application_id?: string;
  locale?: string;
  data?: { name?: string; options?: { name: string; value: unknown }[] };
}

const TEXT = {
  fr: {
    open: '🎨 **Partie de dessin !** Clique pour rejoindre, avec le code **{code}** :',
    join: 'Rejoindre la partie',
    host: 'Tu es l’hôte : ouvre la partie en premier, les autres pourront entrer ensuite.',
    hostButton: 'Ouvrir la partie (hôte)',
    unknown: 'Commande inconnue.',
  },
  en: {
    open: '🎨 **Drawing game!** Click to join, code **{code}**:',
    join: 'Join the game',
    host: 'You are the host: open the game first, then the others can join.',
    hostButton: 'Open the game (host)',
    unknown: 'Unknown command.',
  },
};

export interface Reply {
  /** Réponse immédiate à Discord */
  body: unknown;
  /** Message de suivi, visible seulement par la personne qui a tapé la commande */
  followup?: { url: string; body: unknown };
}

const link = (label: string, url: string) => ({ type: 2, style: 5, label, url });
const EPHEMERAL = 64;

export function handleInteraction(i: Interaction, appUrl: string, code = roomCode()): Reply {
  if (i.type === 1) return { body: { type: 1 } }; // PING de Discord
  const tx = i.locale?.startsWith('fr') ? TEXT.fr : TEXT.en;
  if (i.type !== 2 || i.data?.name !== 'dessin') return { body: { type: 4, data: { content: tx.unknown, flags: EPHEMERAL } } };
  const base = appUrl.endsWith('/') ? appUrl : `${appUrl}/`;
  const join = `${base}#/games/${code}`;
  return {
    body: {
      type: 4,
      data: {
        content: tx.open.replace('{code}', code),
        components: [{ type: 1, components: [link(tx.join, join)] }],
        allowed_mentions: { parse: [] },
      },
    },
    followup: i.application_id && i.token ? {
      url: `https://discord.com/api/v10/webhooks/${i.application_id}/${i.token}`,
      body: { content: tx.host, flags: EPHEMERAL, components: [{ type: 1, components: [link(tx.hostButton, `${join}?host=1`)] }] },
    } : undefined,
  };
}

/** Définition de la commande, à enregistrer une fois auprès de Discord (scripts/discord-register.mjs). */
export const COMMAND = {
  name: 'dessin',
  description: 'Start a DrawingTogether drawing game',
  description_localizations: { fr: 'Lancer une partie de dessin DrawingTogether' },
  type: 1,
  integration_types: [0, 1],
  contexts: [0, 1, 2],
};
