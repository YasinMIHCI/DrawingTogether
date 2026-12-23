import type { Room } from '../net/room';
import type { Locale } from '../lib/i18n/i18n.svelte';
import { roundsFor, stepTime, type GameConfig } from './modes';
import { judge, pickWords } from './words';

/** « Devine en direct » : un joueur dessine un mot, les autres le devinent pendant qu'il dessine. */
export interface GuessPlayer {
  id: string;
  nickname: string;
  avatar: number;
  score: number;
  /** Points gagnés à ce tour */
  gain: number;
  found: boolean;
  /** Nombre de fois où il a dessiné */
  turns: number;
}

export type GuessPhase = 'choose' | 'draw' | 'reveal' | 'end';

export interface GuessState {
  id: string;
  phase: GuessPhase;
  /** Numéro du tour (à partir de 1) et nombre de tours prévus */
  turn: number;
  total: number;
  /** Nombre de fois où chacun dessine */
  passes: number;
  drawer: string;
  players: GuessPlayer[];
  /** Mots au choix, puis mot à deviner : brouillés (voir `veil`) pour ne pas se lire par accident */
  choices: string;
  word: string;
  drawMs: number;
  seed: number;
  /** Fin de tour : pourquoi (tout le monde a trouvé, temps écoulé, abandon ou départ du dessinateur) */
  why: 'found' | 'time' | 'skip' | 'left' | null;
}

export interface GuessLine { from: string; name: string; text: string; kind: 'try' | 'close' | 'found'; at: number }

export const CHOOSE_MS = 15_000;
export const REVEAL_MS = 7000;
/** Joueur qui dessine absent : délai avant de passer au suivant (coupure de réseau, rechargement de la page) */
export const AWAY_MS = 6000;
const LINES = 40;

/** Mot brouillé : tous les appareils le connaissent (n'importe qui peut reprendre la partie), sans qu'il s'affiche en clair. */
export const veil = (s: string) => btoa(encodeURIComponent([...s].reverse().join('')));
export function unveil(s: string): string {
  try {
    return [...decodeURIComponent(atob(s))].reverse().join('');
  } catch {
    return '';
  }
}

/** Points de celui qui trouve : 40 à 100 selon le temps restant (0 à 1). */
export const guessPoints = (left: number) => 40 + Math.round((60 * Math.min(1, Math.max(0, left))) / 5) * 5;
/** Points de celui qui dessine : jusqu'à 80 quand tout le monde a trouvé. */
export const drawPoints = (found: number, guessers: number) => (guessers ? Math.round((80 * found) / guessers / 5) * 5 : 0);

/** Classement : meilleur score d'abord ; à égalité, même rang. */
export function ranking(players: GuessPlayer[]): (GuessPlayer & { rank: number })[] {
  const list = [...players].sort((a, b) => b.score - a.score);
  return list.map((p) => ({ ...p, rank: 1 + list.filter((q) => q.score > p.score).length }));
}

type StateMsg = { state: GuessState | null; endsIn: number };

/**
 * L'hôte mène les tours et compte les points ; il diffuse l'état complet (petit) à chaque changement, si bien qu'un
 * autre joueur peut reprendre s'il part. Le dessin lui-même passe par LiveCanvas (liveCanvas.ts).
 */
export class GuessGame {
  state: GuessState | null = null;
  lines: GuessLine[] = [];
  deadline: number | null = null;

  private listeners = new Set<() => void>();
  private offs: (() => void)[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private away: ReturnType<typeof setTimeout> | undefined;
  private wasHost: boolean;
  private used = new Set<string>();
  private lineTurn = '';

  constructor(readonly room: Room, private readonly locale: () => Locale = () => 'fr') {
    this.wasHost = room.isHost;
    const on = (type: string, fn: (d: never, from: string) => void) => this.offs.push(room.on(type, fn as never));
    on('q:state', (d: StateMsg, from) => from === room.state.hostId && this.apply(d));
    on('q:pick', (d: { i: number }, from) => this.onPick(from, d.i));
    on('q:found', (d: { t: string }, from) => this.onFound(from, d.t));
    on('q:skip', (_d: unknown, from) => room.isHost && from === this.state?.drawer && this.endTurn('skip'));
    on('q:say', (d: { t: string; c?: boolean }, from) => this.onSay(from, d));
    on('q:need', () => room.isHost && this.state && this.broadcast());
    this.offs.push(room.subscribe(() => this.onRoomChange()));
    if (!room.isHost) room.send('q:need', {});
  }

  dispose(): void {
    clearTimeout(this.timer);
    clearTimeout(this.away);
    for (const off of this.offs) off();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private changed(): void {
    for (const fn of this.listeners) fn();
  }

  // ---------- Infos ----------

  get me(): string {
    return this.room.me.id;
  }
  get drawing(): boolean {
    return this.state?.drawer === this.me;
  }
  get mine(): GuessPlayer | undefined {
    return this.state?.players.find((p) => p.id === this.me);
  }
  get word(): string {
    return this.state?.word ? unveil(this.state.word) : '';
  }
  get choices(): string[] {
    return this.state?.choices ? unveil(this.state.choices).split('|') : [];
  }
  /** Part du temps écoulée (0 à 1) pendant le dessin */
  elapsed(now = Date.now()): number {
    const s = this.state;
    if (!s || !this.deadline || s.phase !== 'draw') return 0;
    return Math.min(1, Math.max(0, 1 - (this.deadline - now) / s.drawMs));
  }
  private here(id: string): boolean {
    return this.room.peers.some((p) => p.id === id);
  }

  // ---------- Hôte ----------

  start(config: GameConfig): void {
    if (!this.room.isHost || this.room.peers.length < 2) return;
    const players = this.room.peers.map((p) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, score: 0, gain: 0, found: false, turns: 0 }));
    const passes = roundsFor(config, players.length);
    this.state = {
      id: Math.random().toString(36).slice(2, 10), phase: 'choose', turn: 0, total: passes * players.length, passes, drawer: '', players,
      choices: '', word: '', drawMs: (stepTime(config, 'draw') || 180) * 1000, seed: 0, why: null,
    };
    this.nextTurn();
  }

  /** Celui qui a le moins dessiné, dans l'ordre d'arrivée ; personne : la partie est finie. */
  private nextTurn(): void {
    const s = this.state;
    if (!s || !this.room.isHost) return;
    const present = s.players.filter((p) => this.here(p.id));
    const waiting = present.filter((p) => p.turns < s.passes).sort((a, b) => a.turns - b.turns);
    if (present.length < 2 || !waiting.length) return this.go({ ...s, phase: 'end', drawer: '' }, 0);
    const words = pickWords(this.locale(), this.used);
    const turn = s.turn + 1;
    this.go({
      ...s, phase: 'choose', turn, total: turn - 1 + waiting.reduce((n, p) => n + s.passes - p.turns, 0), drawer: waiting[0].id,
      players: s.players.map((p) => ({ ...p, gain: 0, found: false })), choices: veil(words.join('|')), word: '', why: null,
      seed: Math.floor(Math.random() * 2 ** 31),
    }, CHOOSE_MS);
  }

  private choose(i: number): void {
    const s = this.state;
    if (!s || s.phase !== 'choose') return;
    const word = this.choices[i] ?? this.choices[0];
    this.used.add(word);
    this.go({ ...s, phase: 'draw', word: veil(word), choices: '', players: s.players.map((p) => (p.id === s.drawer ? { ...p, turns: p.turns + 1 } : p)) }, s.drawMs);
  }

  private endTurn(why: GuessState['why']): void {
    const s = this.state;
    if (!s || (s.phase !== 'draw' && s.phase !== 'choose')) return;
    const guessers = s.players.filter((p) => p.id !== s.drawer && (p.found || this.here(p.id)));
    const gain = drawPoints(guessers.filter((p) => p.found).length, guessers.length);
    this.go({
      ...s, phase: 'reveal', why,
      players: s.players.map((p) => (p.id !== s.drawer ? p : {
        ...p, gain, score: p.score + gain,
        // Parti ou inactif avant d'avoir choisi : son tour est passé
        turns: s.phase === 'choose' ? p.turns + 1 : p.turns,
      })),
    }, s.phase === 'choose' ? 2500 : REVEAL_MS);
  }

  /** Hôte : passe à la suite sans attendre. */
  next(): void {
    if (!this.room.isHost || !this.state) return;
    if (this.state.phase === 'reveal') this.nextTurn();
    else this.endTurn('skip');
  }

  stop(): void {
    if (!this.room.isHost) return;
    clearTimeout(this.timer);
    this.state = null;
    this.deadline = null;
    this.room.send('q:state', { state: null, endsIn: 0 } satisfies StateMsg);
    this.changed();
  }

  /** Nouvel état, chrono compris, envoyé à tout le monde. */
  private go(state: GuessState, ms: number): void {
    this.setState(state, ms);
    this.arm(ms);
    this.broadcast();
    this.changed();
  }
  private broadcast(): void {
    this.room.send('q:state', { state: this.state, endsIn: this.deadline ? Math.max(1, this.deadline - Date.now()) : 0 } satisfies StateMsg);
  }
  private arm(ms: number): void {
    clearTimeout(this.timer);
    if (ms > 0 && this.room.isHost) this.timer = setTimeout(() => this.timeout(), ms);
  }
  private timeout(): void {
    const s = this.state;
    if (!s || !this.room.isHost) return;
    if (s.phase === 'choose') this.choose(0);
    else if (s.phase === 'draw') this.endTurn('time');
    else if (s.phase === 'reveal') this.nextTurn();
  }

  private onPick(from: string, i: number): void {
    if (this.room.isHost && from === this.state?.drawer) this.choose(i);
  }
  private onFound(from: string, turnKey: string): void {
    const s = this.state;
    if (!s) return;
    if (!this.room.isHost || s.phase !== 'draw' || turnKey !== this.turnKey || from === s.drawer) return;
    const p = s.players.find((q) => q.id === from);
    if (!p || p.found) return;
    const gain = guessPoints(1 - this.elapsed());
    s.players = s.players.map((q) => (q.id === from ? { ...q, found: true, gain, score: q.score + gain } : q));
    this.line({ from, name: p.nickname, text: '', kind: 'found', at: Date.now() });
    this.broadcast();
    this.changed();
    if (this.allFound()) this.endTurn('found');
  }
  private allFound(): boolean {
    const s = this.state!;
    const guessers = s.players.filter((p) => p.id !== s.drawer && this.here(p.id));
    return guessers.length > 0 && guessers.every((p) => p.found);
  }

  // ---------- Actions de tous ----------

  private get turnKey(): string {
    return this.state ? `${this.state.id}-${this.state.turn}` : '';
  }

  /** Celui qui dessine choisit son mot. */
  pick(i: number): void {
    if (!this.drawing) return;
    if (this.room.isHost) this.choose(i);
    else this.room.send('q:pick', { i });
  }
  /** Celui qui dessine abandonne son tour. */
  skip(): void {
    if (!this.drawing) return;
    if (this.room.isHost) this.endTurn('skip');
    else this.room.send('q:skip', {});
  }

  /** Propose un mot. La bonne réponse n'est jamais envoyée en clair aux autres. */
  guess(text: string): 'ok' | 'close' | 'no' | null {
    const s = this.state;
    const said = text.trim().slice(0, 60);
    if (!s || s.phase !== 'draw' || this.drawing || !this.mine || this.mine.found || !said) return null;
    const v = judge(said, this.word);
    if (v === 'ok') {
      if (this.room.isHost) this.onFound(this.me, this.turnKey);
      else {
        this.room.send('q:found', { t: this.turnKey });
        // Affiché tout de suite chez soi ; l'hôte confirme avec les points
        s.players = s.players.map((p) => (p.id === this.me ? { ...p, found: true } : p));
        this.changed();
      }
      return v;
    }
    this.line({ from: this.me, name: this.room.me.nickname, text: said, kind: v === 'close' ? 'close' : 'try', at: Date.now() });
    // « Presque » : les autres savent qu'il chauffe, sans voir ce qu'il a écrit
    this.room.send('q:say', v === 'close' ? { t: '', c: true } : { t: said });
    this.changed();
    return v;
  }

  // ---------- Réception ----------

  private onSay(from: string, d: { t: string; c?: boolean }): void {
    const p = this.state?.players.find((q) => q.id === from);
    if (!p) return;
    this.line({ from, name: p.nickname, text: String(d.t ?? '').slice(0, 60), kind: d.c ? 'close' : 'try', at: Date.now() });
    this.changed();
  }
  private line(l: GuessLine): void {
    this.lines = [...this.lines, l].slice(-LINES);
  }

  private apply(d: StateMsg): void {
    if (!d.state) {
      this.state = null;
      this.deadline = null;
      this.changed();
      return;
    }
    const before = this.turnKey;
    const foundBefore = new Set(this.state?.players.filter((p) => p.found && p.gain).map((p) => p.id));
    const iFound = !!this.mine?.found;
    this.setState(d.state, d.endsIn);
    // J'ai trouvé mais l'hôte n'a pas encore répondu : pas de retour en arrière à l'écran
    if (iFound && before === this.turnKey && this.mine) this.mine.found = true;
    if (before === this.turnKey && d.state.phase === 'draw') {
      for (const p of d.state.players) if (p.found && !foundBefore.has(p.id)) this.line({ from: p.id, name: p.nickname, text: '', kind: 'found', at: Date.now() });
    }
    this.changed();
  }
  private setState(state: GuessState, endsIn: number): void {
    this.state = state;
    this.deadline = endsIn > 0 ? Date.now() + endsIn : null;
    if (this.lineTurn !== this.turnKey) {
      this.lineTurn = this.turnKey;
      this.lines = [];
    }
    if (state.word) this.used.add(unveil(state.word));
  }

  private onRoomChange(): void {
    const s = this.state;
    const host = this.room.isHost;
    if (host && s && s.phase !== 'end') {
      // L'hôte est parti : le nouveau reprend le chrono en cours
      if (!this.wasHost) this.arm(Math.max(500, (this.deadline ?? Date.now()) - Date.now()));
      // Un nouveau venu devine tout de suite et dessinera à son tour
      const fresh = this.room.peers.filter((p) => !s.players.some((q) => q.id === p.id));
      if (fresh.length) {
        s.players = [...s.players, ...fresh.map((p) => ({ id: p.id, nickname: p.nickname, avatar: p.avatar, score: 0, gain: 0, found: false, turns: 0 }))];
        s.total += fresh.length * s.passes;
        this.broadcast();
      }
      clearTimeout(this.away);
      if (s.phase !== 'reveal') {
        if (!this.here(s.drawer) || this.room.peers.length < 2) {
          this.away = setTimeout(() => {
            if (this.state?.turn === s.turn && (!this.here(s.drawer) || this.room.peers.length < 2)) this.endTurn('left');
          }, AWAY_MS);
        } else if (s.phase === 'draw' && this.allFound()) this.endTurn('found');
      }
    }
    this.wasHost = host;
    this.changed();
  }
}
