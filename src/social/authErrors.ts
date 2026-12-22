export type AuthError =
  | 'invalidUsername' | 'weakPassword' | 'taken' | 'badLogin' | 'confirmEmail' | 'noQuestion'
  | 'wrongAnswer' | 'locked' | 'unknownUser' | 'setupMissing' | 'network' | 'server';

/** Requête qui n'a pas abouti (serveur arrêté, en pause, introuvable), à ne pas confondre avec un refus du serveur. */
const UNREACHABLE = /fetch|load failed|networkerror|network request|timeout|timed out|http 5\d\d|unavailable|bad gateway|paused/;

/**
 * Message de Supabase → cause affichée. Une requête sans réponse vient du serveur si l'appareil est en ligne
 * (« server »), de la connexion de l'appareil sinon (« network »).
 */
export function mapError(message: string | undefined, online = globalThis.navigator?.onLine !== false): AuthError {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login')) return 'badLogin';
  if (m.includes('already registered') || m.includes('already exists')) return 'taken';
  if (m.includes('email not confirmed')) return 'confirmEmail';
  if (UNREACHABLE.test(m)) return online ? 'server' : 'network';
  if (m.includes('password')) return 'weakPassword';
  if (m.includes('function') || m.includes('relation') || m.includes('schema')) return 'setupMissing';
  if (m.includes('database error')) return 'setupMissing';
  return 'network';
}
