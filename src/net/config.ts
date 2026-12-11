/**
 * Projet Supabase (temps réel). La clé « publishable » est faite pour être publique :
 * elle peut être dans le code du site. Ne jamais mettre ici la clé secrète (service_role / sb_secret_…).
 * Pour essayer le site sur une base de test (jamais la vraie), lancer Vite avec
 * VITE_SUPABASE_URL et VITE_SUPABASE_KEY (voir README, « Tester sur une base locale »).
 */
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://icgnhhhmdidjqtcdxefd.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_MHKYg6SxKeFrGKDy9tAiNg_tYGUa2OS';

/**
 * Web Push (notifications même appli fermée) : clé publique VAPID. Vide = option masquée.
 * Elle se crée avec `npx web-push generate-vapid-keys` ; la clé privée va seulement dans les secrets
 * de la fonction Supabase « push » (voir README), jamais ici.
 */
export const VAPID_PUBLIC_KEY: string = import.meta.env.VITE_VAPID_PUBLIC_KEY ?? '';
