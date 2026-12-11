import type { Room, RoomSettings } from '../net/room';
import type { Uplink } from '../net/uplink';
import { ChunkAssembler, splitChunks } from '../net/chunks';

/**
 * Mode classe : un prof ouvre une salle, les élèves entrent avec le code et un prénom (sans compte),
 * chacun dessine sur son écran. Le prof voit les dessins en direct, donne la consigne, met en pause,
 * montre un dessin à toute la classe et ramasse les dessins (fichier .zip sur son appareil).
 * Rien n'est enregistré sur le serveur : les dessins ne font que passer par le temps réel.
 *
 * Canal de la salle (prof → élèves) : l'état de la classe. Canal montant (élèves → prof seul) : les dessins.
 */

export const CLASS_MAX_STUDENTS = 40;
export const CLASS_SETTINGS: RoomSettings = {
  width: 1, height: 1, background: null, locked: false, passwordHash: null,
  maxPlayers: CLASS_MAX_STUDENTS + 1, fixedHost: true,
};

export type ClassPhase = 'draw' | 'pause' | 'done';

export interface ClassState {
  /** Session du prof : change quand il recharge sa page (les élèves renvoient alors leur vignette) */
  session: string;
  prompt: string;
  phase: ClassPhase;
  /** Temps restant (ms) au moment de l'envoi, null = pas de minuteur */
  remaining: number | null;
  /** Dessin montré à toute la classe (vignette), avec ou sans le prénom */
  spotlight: { id: string; name: string | null; img: string } | null;
  /** Numéro de la demande « Ramasser les dessins » (0 = aucune) */
  collect: number;
}

type Up =
  | { k: 'thumb'; id: string; img: string }
  | { k: 'full'; id: string; c: number; i: number; n: number; d: string };

export type Snapshot = (kind: 'thumb' | 'full') => Promise<string | null>;

abstract class Base {
  private listeners = new Set<() => void>();
  protected offs: (() => void)[] = [];

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  protected changed(): void {
    for (const fn of this.listeners) fn();
  }

  dispose(): void {
    for (const off of this.offs) off();
    this.offs = [];
  }
}

// ---------------------------------------------------------------- Prof

export interface TeacherSaved {
  prompt: string;
  phase: ClassPhase;
  endsAt: number | null;
  collect: number;
}

export class ClassTeacher extends Base {
  state: ClassState;
  /** Dernière vignette de chaque élève (base64 JPEG) */
  thumbs = new Map<string, string>();
  /** Dessins ramassés (base64 PNG) pour la demande en cours */
  drawings = new Map<string, string>();
  private endsAt: number | null;
  private chunks = new ChunkAssembler();
  private timer: ReturnType<typeof setInterval>;

  constructor(readonly room: Room, private readonly up: Uplink, saved?: TeacherSaved | null, now = Date.now) {
    super();
    this.now = now;
    this.endsAt = saved?.endsAt ?? null;
    this.state = {
      session: Math.random().toString(36).slice(2, 10),
      prompt: saved?.prompt ?? '',
      phase: saved?.phase ?? 'draw',
      remaining: null,
      spotlight: null,
      collect: saved?.collect ?? 0,
    };
    this.offs.push(
      room.on('class:hello', () => this.publish()),
      room.subscribe(() => this.changed()),
      up.onMessage((d) => this.receive(d as Up)),
    );
    this.timer = setInterval(() => this.tick(), 1000);
    this.publish();
  }

  private readonly now: () => number;

  /** Élèves présents (le prof n'en fait pas partie) */
  get students() {
    return this.room.peers.filter((p) => p.id !== this.room.me.id);
  }

  /** Temps restant (ms), null sans minuteur */
  get remaining(): number | null {
    return this.endsAt === null ? null : Math.max(0, this.endsAt - this.now());
  }

  get saved(): TeacherSaved {
    return { prompt: this.state.prompt, phase: this.state.phase, endsAt: this.endsAt, collect: this.state.collect };
  }

  private publish(): void {
    this.state = { ...this.state, remaining: this.remaining };
    this.room.send('class:state', this.state);
    this.changed();
  }

  private tick(): void {
    if (this.endsAt === null) return;
    if (this.now() < this.endsAt) return this.changed();
    // Temps écoulé : pause et dessins ramassés
    this.endsAt = null;
    this.state = { ...this.state, phase: 'pause', collect: this.state.collect + 1 };
    this.drawings.clear();
    this.publish();
  }

  setPrompt(prompt: string): void {
    this.state = { ...this.state, prompt: prompt.trim().slice(0, 200) };
    this.publish();
  }

  /** Minuteur en minutes (null = sans minuteur) ; relance le dessin. */
  startTimer(minutes: number | null): void {
    this.endsAt = minutes ? this.now() + minutes * 60_000 : null;
    this.state = { ...this.state, phase: 'draw' };
    this.publish();
  }

  setPhase(phase: ClassPhase): void {
    if (phase !== 'draw') this.endsAt = null;
    this.state = { ...this.state, phase };
    this.publish();
  }

  spotlight(id: string | null, showName: boolean): void {
    const img = id ? this.thumbs.get(id) : undefined;
    const name = id && showName ? (this.students.find((p) => p.id === id)?.nickname ?? null) : null;
    this.state = { ...this.state, spotlight: id && img ? { id, name, img } : null };
    this.publish();
  }

  /** Demande à chaque élève d'envoyer son dessin en pleine taille. */
  collect(): void {
    this.drawings.clear();
    this.state = { ...this.state, collect: this.state.collect + 1 };
    this.publish();
  }

  kick(id: string): void {
    this.room.kick(id);
    this.thumbs.delete(id);
    this.drawings.delete(id);
    this.changed();
  }

  private receive(m: Up): void {
    // Seulement les élèves admis dans la salle (et pas exclus)
    const s = this.room.state;
    if (!m || typeof m.id !== 'string' || !s.members.includes(m.id) || s.banned.includes(m.id) || m.id === this.room.me.id) return;
    if (m.k === 'thumb' && typeof m.img === 'string' && m.img.length < 400_000) {
      this.thumbs.set(m.id, m.img);
      this.changed();
    } else if (m.k === 'full' && m.c === this.state.collect && typeof m.d === 'string') {
      const whole = this.chunks.add(`${m.id}:${m.c}`, m.i, m.n, m.d);
      if (whole !== null) {
        this.drawings.set(m.id, whole);
        this.changed();
      }
    }
  }

  override dispose(): void {
    clearInterval(this.timer);
    super.dispose();
  }
}

// ---------------------------------------------------------------- Élève

export class ClassStudent extends Base {
  state: ClassState | null = null;
  /** Fin du minuteur, en heure de cet appareil */
  endsAt: number | null = null;
  /** Dernière demande de ramassage à laquelle on a répondu */
  sent = 0;
  sending = false;
  private session = '';
  private thumbTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(readonly room: Room, private readonly up: Uplink, private readonly snap: Snapshot, private readonly now = Date.now, private readonly delay = 2000) {
    super();
    this.offs.push(
      room.on('class:state', (d, from) => from === room.state.hostId && this.apply(d as ClassState)),
      room.subscribe(() => this.changed()),
    );
    room.send('class:hello', {});
  }

  /** Le prof est-il connecté ? */
  get teacherHere(): boolean {
    return this.room.peers.some((p) => p.id === this.room.state.hostId);
  }

  get remaining(): number | null {
    return this.endsAt === null ? null : Math.max(0, this.endsAt - this.now());
  }

  private apply(s: ClassState): void {
    this.state = s;
    this.endsAt = s.remaining === null ? null : this.now() + s.remaining;
    if (s.session !== this.session) {
      this.session = s.session;
      void this.sendThumb();
    }
    if (s.collect > this.sent) void this.sendFull(s.collect);
    this.changed();
  }

  /** Le dessin a changé : vignette envoyée au prof un peu plus tard (regroupée). */
  drawingChanged(): void {
    clearTimeout(this.thumbTimer);
    this.thumbTimer = setTimeout(() => void this.sendThumb(), this.delay);
  }

  private async sendThumb(): Promise<void> {
    const img = await this.snap('thumb');
    if (img) await this.up.send({ k: 'thumb', id: this.room.me.id, img } satisfies Up).catch(() => {});
  }

  private async sendFull(c: number): Promise<void> {
    this.sent = c;
    this.sending = true;
    this.changed();
    // Étalé dans le temps : 30 élèves n'envoient pas tous au même instant
    await new Promise((r) => setTimeout(r, Math.random() * this.delay));
    try {
      const png = await this.snap('full');
      if (png !== null) {
        const parts = splitChunks(png);
        for (let i = 0; i < parts.length; i++) {
          await this.up.send({ k: 'full', id: this.room.me.id, c, i, n: parts.length, d: parts[i] } satisfies Up);
        }
      }
    } catch {
      this.sent = c - 1; // réessayé au prochain état reçu
    }
    this.sending = false;
    this.changed();
  }

  override dispose(): void {
    clearTimeout(this.thumbTimer);
    super.dispose();
  }
}

/** Nom de fichier sûr pour le .zip des dessins : « 03-Lea.png ». */
export function drawingFileName(index: number, name: string): string {
  const clean = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9 _-]/g, '').trim().replace(/\s+/g, '-') || 'eleve';
  return `${String(index + 1).padStart(2, '0')}-${clean.slice(0, 30)}.png`;
}
