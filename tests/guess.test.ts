import { describe, expect, it, vi } from 'vitest';
import { drawPoints, GuessGame, guessPoints, ranking, REVEAL_MS, unveil, veil, AWAY_MS, CHOOSE_MS } from '../src/games/guess';
import { hints, judge, pattern, pickWords, plain, WORDS } from '../src/games/words';
import { DEFAULT_CONFIG } from '../src/games/modes';
import { MemoryBus } from '../src/net/memoryTransport';
import { Room, type RoomSettings } from '../src/net/room';

describe('mots', () => {
  it('les listes sont remplies, sans doublon, de même taille en français et en anglais', () => {
    for (const lists of Object.values(WORDS)) {
      const all = lists.flat();
      expect(new Set(all).size).toBe(all.length);
      expect(all.length).toBeGreaterThan(200);
      for (const w of all) expect(plain(w).length).toBeGreaterThan(1);
    }
  });
  it('propose un mot par difficulté, jamais deux fois le même', () => {
    const used = new Set(WORDS.fr[0].slice(1));
    expect(pickWords('fr', used)[0]).toBe(WORDS.fr[0][0]);
    expect(pickWords('en', new Set())).toHaveLength(3);
  });
  it('accepte accents, majuscules, articles et pluriels', () => {
    for (const [g, w] of [['ELEPHANT', 'éléphant'], ['un œuf', 'œuf'], ['oeuf', 'œuf'], ["l'arc en ciel", 'arc-en-ciel'], ['chats', 'chat'], ['bonhomme  de neige', 'bonhomme de neige'], ['the cat', 'cat'], ['trou noir', 'trou noir']])
      expect(judge(g, w)).toBe('ok');
  });
  it('signale les réponses proches et refuse les autres', () => {
    expect(judge('elephan', 'éléphant')).toBe('close');
    expect(judge('girrafe', 'girafe')).toBe('close');
    expect(judge('neige', 'bonhomme de neige')).toBe('close');
    expect(judge('chien', 'chat')).toBe('no');
    expect(judge('rat', 'chat')).toBe('no');
    expect(judge(' !', 'chat')).toBe('no');
  });
  it('dévoile des lettres sans jamais donner le mot', () => {
    expect(pattern('arc-en-ciel', 0, 1).join('')).toBe('___-__-____');
    for (const w of WORDS.fr.flat()) {
      const n = hints(w, 1);
      const hidden = pattern(w, n, 42).filter((c) => c === '_').length;
      expect(hidden).toBeGreaterThanOrEqual(Math.ceil(plain(w).length / 3));
      expect(hints(w, 0.2)).toBe(0);
    }
    expect(pattern('girafe', 2, 7)).toEqual(pattern('girafe', 2, 7));
  });
});

describe('points', () => {
  it('récompense la vitesse et le dessinateur', () => {
    expect(guessPoints(1)).toBe(100);
    expect(guessPoints(0)).toBe(40);
    expect(drawPoints(0, 3)).toBe(0);
    expect(drawPoints(3, 3)).toBe(80);
    expect(drawPoints(0, 0)).toBe(0);
  });
  it('classe les joueurs, ex aequo compris', () => {
    const p = (id: string, score: number) => ({ id, nickname: id, avatar: 0, score, gain: 0, found: false, turns: 0 });
    expect(ranking([p('a', 10), p('b', 30), p('c', 30)]).map((x) => [x.id, x.rank])).toEqual([['b', 1], ['c', 1], ['a', 3]]);
  });
  it('brouille les mots accentués et les retrouve', () => {
    expect(unveil(veil('épée|œuf|tour Eiffel'))).toBe('épée|œuf|tour Eiffel');
    expect(veil('chat')).not.toContain('chat');
    expect(unveil('%%%')).toBe('');
  });
});

const settings: RoomSettings = { width: 1, height: 1, background: null, locked: false, passwordHash: null };
let t0 = 0;
const peer = (name: string) => ({ id: `${name}-id`, nickname: name, avatar: 0, joinedAt: ++t0 });
async function setup(code: string, names: string[]) {
  vi.useFakeTimers();
  const bus = new MemoryBus();
  const rooms = [await Room.create(bus.factory(), code, peer(names[0]), settings)];
  for (const n of names.slice(1)) rooms.push(await Room.join(bus.factory(), code, peer(n), null));
  await vi.advanceTimersByTimeAsync(0);
  return { bus, rooms, games: rooms.map((r) => new GuessGame(r)) };
}
const config = { ...DEFAULT_CONFIG, mode: 'guess' as const, rounds: 1, drawTime: 60 };
const flush = () => vi.advanceTimersByTimeAsync(5);

describe('Devine en direct', () => {
  it('chacun dessine une fois, les points sont les mêmes chez tous, puis podium', async () => {
    const { games } = await setup('GUES01', ['ana', 'bob', 'cyd']);
    const [a, b, c] = games;
    a.start(config);
    await flush();
    expect(b.state!.phase).toBe('choose');
    expect(a.drawing).toBe(true);
    expect(a.choices).toHaveLength(3);
    b.pick(1); // pas à lui de choisir
    await flush();
    expect(a.state!.phase).toBe('choose');
    a.pick(1);
    await flush();
    const word = a.word;
    expect(c.word).toBe(word);
    expect(a.guess(word)).toBeNull(); // le dessinateur ne devine pas
    expect(b.guess('zzz')).toBe('no');
    await flush();
    expect(c.lines.map((l) => l.text)).toContain('zzz');
    expect(b.guess(word)).toBe('ok');
    await flush();
    expect(b.guess(word)).toBeNull(); // une seule fois
    expect(c.state!.players.find((p) => p.id === 'bob-id')!.score).toBeGreaterThanOrEqual(95);
    expect(JSON.stringify(c.lines)).not.toContain(word);
    expect(c.lines.filter((l) => l.kind === 'found')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(30_000);
    c.guess(word);
    await flush();
    for (const g of games) {
      expect(g.state!.phase).toBe('reveal');
      expect(g.state!.why).toBe('found');
      expect(g.state!.players.map((p) => p.score)).toEqual([80, 100, 70]);
    }
    await vi.advanceTimersByTimeAsync(REVEAL_MS);
    expect(b.drawing).toBe(true);
    expect(b.lines).toEqual([]);
    b.skip();
    b.pick(0);
    await flush();
    b.skip();
    await flush();
    await vi.advanceTimersByTimeAsync(REVEAL_MS);
    expect(c.drawing).toBe(true);
    await vi.advanceTimersByTimeAsync(CHOOSE_MS + 60_000 + 50); // choix automatique, puis temps écoulé
    expect(a.state!.why).toBe('time');
    await vi.advanceTimersByTimeAsync(REVEAL_MS + 50);
    for (const g of games) expect(g.state!.phase).toBe('end');
    a.stop();
    await flush();
    expect(c.state).toBeNull();
    vi.useRealTimers();
  });

  it('un nouveau venu joue tout de suite ; si l’hôte qui dessine part, un autre reprend la partie', async () => {
    const { bus, rooms, games } = await setup('GUES02', ['ana', 'bob']);
    games[0].start({ ...config, rounds: 2 });
    games[0].pick(0);
    await flush();
    const room = await Room.join(bus.factory(), 'GUES02', peer('dan'), null);
    const dan = new GuessGame(room);
    await vi.advanceTimersByTimeAsync(20);
    expect(dan.state!.phase).toBe('draw');
    expect(dan.word).toBe(games[0].word);
    expect(dan.guess(dan.word)).toBe('ok');
    await flush();
    expect(games[1].state!.players.map((p) => p.nickname)).toEqual(['ana', 'bob', 'dan']);
    rooms[0].leave();
    await vi.advanceTimersByTimeAsync(4000 + AWAY_MS);
    expect(rooms[1].isHost).toBe(true);
    expect(games[1].state!.why).toBe('left');
    await vi.advanceTimersByTimeAsync(REVEAL_MS + 50);
    expect(dan.state!.phase).toBe('choose');
    expect(['bob-id', 'dan-id']).toContain(dan.state!.drawer);
    expect(dan.state!.players.find((p) => p.nickname === 'dan')!.score).toBeGreaterThan(0);
    // Il ne reste qu'un joueur : la partie s'arrête
    room.leave();
    await vi.advanceTimersByTimeAsync(AWAY_MS + 3000 + REVEAL_MS);
    expect(games[1].state!.phase).toBe('end');
    vi.useRealTimers();
  });

  it('ne démarre pas seul', async () => {
    const { games } = await setup('GUES03', ['ana']);
    games[0].start(config);
    expect(games[0].state).toBeNull();
    vi.useRealTimers();
  });
});
