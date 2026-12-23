import { beforeEach, expect, it, vi } from 'vitest';

const rpc = vi.fn();
vi.mock('../src/net/supabase', () => ({ getSupabase: async () => ({ rpc }) }));

const KEY = 'BE2Gz7w1FEOsB73sXhYQ9U4PhGbmQYTB1Y3yoKpArKhfp4fJMCmk2QhWRGZZUyImiDden8-GgXtFaj7swhvN5h4';
const old = { endpoint: 'https://push.example/old', options: { applicationServerKey: new Uint8Array([1, 2, 3]).buffer }, unsubscribe: vi.fn(), toJSON: () => ({ keys: { p256dh: 'o', auth: 'o' } }) };
const fresh = { endpoint: 'https://push.example/new', options: {}, toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }) };
let current: unknown = null;
const subscribe = vi.fn(async () => fresh);

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  current = null;
  rpc.mockResolvedValue({ error: null });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: async () => 'granted' });
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ key: KEY })));
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { getRegistration: async () => ({ pushManager: { getSubscription: async () => current, subscribe } }) } });
});

it('abonne l’appareil avec la clé donnée par le serveur', async () => {
  const { enablePush } = await import('../src/lib/push');
  expect(await enablePush('fr')).toBe('ok');
  expect(subscribe).toHaveBeenCalledOnce();
  expect(rpc).toHaveBeenCalledWith('push_subscribe', { p_endpoint: fresh.endpoint, p_p256dh: 'p', p_auth: 'a', p_locale: 'fr' });
});

it('refait un abonnement pris avec une autre clé', async () => {
  current = old;
  const { enablePush } = await import('../src/lib/push');
  expect(await enablePush('fr')).toBe('ok');
  expect(old.unsubscribe).toHaveBeenCalledOnce();
  expect(rpc.mock.calls[0][1].p_endpoint).toBe(fresh.endpoint);
});

it('distingue serveur pas installé, refus et panne', async () => {
  const { enablePush } = await import('../src/lib/push');
  vi.mocked(fetch).mockResolvedValueOnce(new Response('{}', { status: 404 }));
  expect(await enablePush('fr')).toBe('setup');
  rpc.mockResolvedValueOnce({ error: { message: 'Could not find the function public.push_subscribe in the schema cache' } });
  expect(await enablePush('fr')).toBe('setup');
  vi.mocked(fetch).mockRejectedValueOnce(new TypeError('réseau'));
  expect(await enablePush('fr')).toBe('error');
  vi.stubGlobal('Notification', { permission: 'denied', requestPermission: async () => 'denied' });
  expect(await enablePush('fr')).toBe('denied');
});
