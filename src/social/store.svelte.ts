import { auth } from './auth.svelte';
import { friendState, myConversations, profilesByIds, subscribeSocial, unreadNotifications, type ConversationSummary, type Message, type PublicProfile } from './api';
import { play } from '../lib/sound';
import { settings } from '../lib/settings.svelte';
import { router } from '../lib/router.svelte';
import { t } from '../lib/i18n/t.svelte';

/** Compteurs du compte (badges) et événements en direct, actifs tant qu'on est connecté. */
export const social = $state({ unread: 0, requests: 0, notifications: 0 });

const messageListeners = new Set<(m: Message) => void>();
const friendListeners = new Set<() => void>();

export function onNewMessage(fn: (m: Message) => void): () => void {
  messageListeners.add(fn);
  return () => messageListeners.delete(fn);
}

export function onFriendsChange(fn: () => void): () => void {
  friendListeners.add(fn);
  return () => friendListeners.delete(fn);
}

/** Conversation affichée à l'écran (ses messages ne comptent pas comme non lus). */
export const viewing = { conversation: null as string | null, notifications: false };

/** Bulle affichée dans l'appli pour un message reçu ailleurs. */
export interface MessageBubble {
  key: number;
  conversation: string;
  title: string;
  text: string;
  avatar: string | null;
}
export const bubbles = $state<{ list: MessageBubble[] }>({ list: [] });
let bubbleKey = 0;
const BUBBLE_MS = 6000;

export function dismissBubble(key: number): void {
  bubbles.list = bubbles.list.filter((b) => b.key !== key);
}

/** Dernière liste des discussions connue (nom des groupes pour les bulles et notifications). */
let knownConvs: ConversationSummary[] = [];
const senders = new Map<string, PublicProfile>();

async function describe(m: Message): Promise<Omit<MessageBubble, 'key'>> {
  if (!senders.has(m.sender_id)) {
    const p = await profilesByIds([m.sender_id]).catch(() => new Map<string, PublicProfile>());
    const one = p.get(m.sender_id);
    if (one) senders.set(m.sender_id, one);
  }
  const who = senders.get(m.sender_id);
  const name = who?.display_name || who?.username || '?';
  const conv = knownConvs.find((c) => c.id === m.conversation_id);
  const text = m.body?.trim() || (m.post_id ? t('msg.drawing') : '');
  return {
    conversation: m.conversation_id,
    title: conv?.kind === 'group' && conv.name ? `${name} · ${conv.name}` : name,
    text: text.length > 140 ? `${text.slice(0, 140)}…` : text,
    avatar: who?.avatar_url ?? null,
  };
}

/** Message reçu ailleurs que dans la discussion ouverte : notification du système (onglet caché) ou bulle. */
async function announce(m: Message): Promise<void> {
  const hidden = typeof document !== 'undefined' && document.hidden;
  const notify = hidden && settings.notify && typeof Notification !== 'undefined' && Notification.permission === 'granted';
  // Sur la page Messages, la liste des discussions montre déjà le nouveau message
  const bubble = !hidden && settings.bubbles && router.route !== 'messages';
  if (!notify && !bubble) return;
  const d = await describe(m);
  if (notify) {
    try {
      const n = new Notification(d.title, { body: d.text, tag: `dt-msg-${d.conversation}`, icon: d.avatar ?? undefined });
      n.onclick = () => {
        window.focus();
        location.hash = `#/messages/${d.conversation}`;
        n.close();
      };
    } catch {
      /* certains navigateurs (Android) n'acceptent les notifications que depuis un service worker */
    }
    return;
  }
  const key = ++bubbleKey;
  // Une seule bulle par discussion : la plus récente remplace l'ancienne ; trois au plus à l'écran
  bubbles.list = [...bubbles.list.filter((b) => b.conversation !== d.conversation), { key, ...d }].slice(-3);
  setTimeout(() => dismissBubble(key), BUBBLE_MS);
}

/** Demande l'autorisation d'afficher des notifications ; renvoie true si elle est accordée. */
export async function askNotifyPermission(): Promise<boolean> {
  if (typeof Notification === 'undefined') return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  try {
    return (await Notification.requestPermission()) === 'granted';
  } catch {
    return false;
  }
}

export async function refreshCounts(): Promise<void> {
  if (!auth.userId) return;
  try {
    const [convs, friends, notifs] = await Promise.all([myConversations(), friendState(), unreadNotifications()]);
    knownConvs = convs;
    social.notifications = notifs;
    social.unread = convs.reduce((n, c) => n + (c.id === viewing.conversation ? 0 : c.unread), 0);
    social.requests = friends.incoming.length;
  } catch {
    /* tables pas encore installées */
  }
}

let stop: (() => void) | null = null;
let current: string | null = null;

/** À appeler quand l'utilisateur connecté change. */
export async function startSocial(): Promise<void> {
  if (auth.userId === current) return;
  stop?.();
  stop = null;
  current = auth.userId;
  social.unread = 0;
  social.requests = 0;
  social.notifications = 0;
  bubbles.list = [];
  knownConvs = [];
  senders.clear();
  if (!auth.userId) return;
  await refreshCounts();
  stop = await subscribeSocial(
    (m) => {
      if (m.sender_id !== auth.userId && m.conversation_id !== viewing.conversation) {
        social.unread++;
        play('message');
        void announce(m);
      } else if (m.sender_id !== auth.userId && document.hidden) {
        // Discussion ouverte mais onglet en arrière-plan : seule la notification du système peut prévenir
        void announce(m);
      }
      for (const fn of messageListeners) fn(m);
    },
    () => {
      refreshCounts();
      for (const fn of friendListeners) fn();
    },
    () => {
      if (!viewing.notifications) {
        social.notifications++;
        play('message');
      }
    },
  );
}
