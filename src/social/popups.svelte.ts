import { conversationMeta, profilesByIds, type Message, type PublicProfile } from './api';
import { settings } from '../lib/settings.svelte';
import { t } from '../lib/i18n/t.svelte';

/**
 * Bulles de nouveaux messages (comme sur Discord) : une par discussion, les messages suivants s'y ajoutent ;
 * trois au plus à l'écran. Si l'onglet est en arrière-plan, une notification du navigateur (si autorisée).
 */
export interface MsgPopup {
  conv: string;
  name: string;
  /** Nom du groupe (null pour une discussion à deux) */
  group: string | null;
  avatar: string | null;
  lines: string[];
  count: number;
  /** Change à chaque nouveau message (relance le minuteur) */
  bump: number;
}

export const popups = $state<MsgPopup[]>([]);

const people = new Map<string, PublicProfile | undefined>();
const convs = new Map<string, { kind: 'direct' | 'group'; name: string } | null>();
let bumps = 0;

export const popupsOn = () => settings.msgPopups !== false;

export function dismissPopup(conv: string): void {
  const i = popups.findIndex((p) => p.conv === conv);
  if (i >= 0) popups.splice(i, 1);
}

export async function pushPopup(m: Message): Promise<void> {
  const text = m.body?.trim() || (m.post_id ? t('msg.drawing') : '');
  if (!people.has(m.sender_id)) people.set(m.sender_id, (await profilesByIds([m.sender_id]).catch(() => new Map())).get(m.sender_id));
  if (!convs.has(m.conversation_id)) convs.set(m.conversation_id, await conversationMeta(m.conversation_id).catch(() => null));
  const who = people.get(m.sender_id);
  const conv = convs.get(m.conversation_id);
  const name = who?.display_name || who?.username || '?';
  const group = conv?.kind === 'group' ? conv.name : null;
  notifyDesktop(m.conversation_id, group ? `${name} · ${group}` : name, text, who?.avatar_url ?? null);
  if (!popupsOn()) return;
  const cur = popups.find((p) => p.conv === m.conversation_id);
  if (cur) {
    // Même discussion : on ajoute la ligne et on remonte la bulle en haut de la pile
    cur.lines = [...cur.lines, group ? `${name} : ${text}` : text].slice(-3);
    cur.count++;
    cur.bump = ++bumps;
    if (group) cur.name = name;
    dismissPopup(cur.conv);
    popups.unshift(cur);
  } else {
    popups.unshift({ conv: m.conversation_id, name, group, avatar: who?.avatar_url ?? null, lines: [text], count: 1, bump: ++bumps });
  }
  popups.splice(3);
}

function notifyDesktop(conv: string, title: string, body: string, icon: string | null) {
  if (!settings.desktopNotif || typeof Notification === 'undefined' || Notification.permission !== 'granted' || !document.hidden) return;
  try {
    const n = new Notification(title, { body, icon: icon ?? undefined, tag: conv });
    n.onclick = () => {
      window.focus();
      location.hash = `#/messages/${conv}`;
      dismissPopup(conv);
      n.close();
    };
  } catch {
    /* navigateur sans notifications (mobile) */
  }
}

/** Active / coupe les notifications du navigateur (demande l'autorisation la première fois). */
export async function setDesktopNotif(on: boolean): Promise<boolean> {
  if (!on) return (settings.desktopNotif = false);
  if (typeof Notification === 'undefined') return (settings.desktopNotif = false);
  const perm = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  return (settings.desktopNotif = perm === 'granted');
}
