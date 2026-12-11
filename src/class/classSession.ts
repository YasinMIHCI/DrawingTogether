import type { RoomState } from '../net/room';
import type { PeerInfo } from '../net/transport';
import type { TeacherSaved } from './classroom';

/**
 * Ce qu'il faut pour revenir dans la classe après un rechargement de la page (onglet courant seulement).
 * Prof : l'état de la salle et de la classe. Élève : son identité et son dessin en cours.
 */
export interface TeacherSession { role: 'teacher'; code: string; me: PeerInfo; room: RoomState; cls: TeacherSaved }
export interface StudentSession { role: 'student'; code: string; me: PeerInfo }
export type ClassSession = TeacherSession | StudentSession;

const KEY = 'dt.class';
const DRAWING = 'dt.classDrawing';

export function loadClassSession(): ClassSession | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ClassSession) : null;
  } catch {
    return null;
  }
}

export function saveClassSession(s: ClassSession | null): void {
  try {
    if (s) sessionStorage.setItem(KEY, JSON.stringify(s));
    else sessionStorage.removeItem(KEY), sessionStorage.removeItem(DRAWING);
  } catch {
    /* stockage indisponible */
  }
}

/** Dessin de l'élève (PNG base64), pour ne rien perdre si la page se recharge. */
export function loadClassDrawing(code: string): string | null {
  try {
    const raw = sessionStorage.getItem(DRAWING);
    const d = raw ? (JSON.parse(raw) as { code: string; png: string }) : null;
    return d?.code === code ? d.png : null;
  } catch {
    return null;
  }
}

export function saveClassDrawing(code: string, png: string): void {
  try {
    sessionStorage.setItem(DRAWING, JSON.stringify({ code, png }));
  } catch {
    /* trop gros ou stockage indisponible : tant pis, le dessin reste à l'écran */
  }
}
