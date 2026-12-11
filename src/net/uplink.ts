import type { RealtimeChannel } from '@supabase/supabase-js';
import { getSupabase } from './supabase';

/**
 * Canal « montant » du mode classe : les élèves envoient leurs dessins au prof, et à lui seul.
 * Le prof s'abonne au canal ; les élèves n'y sont pas abonnés et passent par l'envoi HTTP de Supabase :
 * une vignette n'est livrée qu'une fois (au prof) au lieu d'être recopiée chez tous les élèves.
 * Avec 30 élèves, c'est ce qui garde la classe dans le quota gratuit de messages.
 */
export interface Uplink {
  send(data: unknown): Promise<void>;
  onMessage(fn: (data: unknown) => void): () => void;
  close(): void;
}

export type UplinkFactory = (code: string, listen: boolean) => Promise<Uplink>;

class SupabaseUplink implements Uplink {
  private fns = new Set<(data: unknown) => void>();
  private subscribed = false;

  constructor(private readonly channel: RealtimeChannel) {}

  async listen(): Promise<void> {
    this.channel.on('broadcast', { event: 'u' }, ({ payload }) => {
      for (const fn of this.fns) fn(payload);
    });
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('timeout')), 12_000);
      this.channel.subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(timer);
          this.subscribed = true;
          resolve();
        }
      });
    });
  }

  async send(data: unknown): Promise<void> {
    if (this.subscribed) {
      await this.channel.send({ type: 'broadcast', event: 'u', payload: data });
      return;
    }
    try {
      await this.channel.httpSend('u', data);
    } catch {
      // Serveur trop ancien pour l'envoi HTTP : on rejoint le canal (les autres élèves recevront aussi le message)
      await this.listen();
      await this.channel.send({ type: 'broadcast', event: 'u', payload: data });
    }
  }

  onMessage(fn: (data: unknown) => void): () => void {
    this.fns.add(fn);
    return () => this.fns.delete(fn);
  }

  close(): void {
    getSupabase().then((sb) => sb.removeChannel(this.channel));
  }
}

export const supabaseUplink: UplinkFactory = async (code, listen) => {
  const sb = await getSupabase();
  const up = new SupabaseUplink(sb.channel(`drawingtogether:${code}:up`, { config: { broadcast: { self: false, ack: false } } }));
  if (listen) await up.listen();
  return up;
};

/** Canal montant en mémoire (tests) : un seul destinataire par code. */
export function memoryUplinks(): UplinkFactory {
  const listeners = new Map<string, Set<(data: unknown) => void>>();
  return async (code) => {
    const mine = new Set<(data: unknown) => void>();
    return {
      async send(data) {
        const copy = JSON.parse(JSON.stringify(data));
        await Promise.resolve();
        for (const fn of listeners.get(code) ?? []) fn(copy);
      },
      onMessage(fn) {
        if (!listeners.has(code)) listeners.set(code, new Set());
        listeners.get(code)!.add(fn);
        mine.add(fn);
        return () => listeners.get(code)?.delete(fn);
      },
      close() {
        for (const fn of mine) listeners.get(code)?.delete(fn);
      },
    };
  };
}
