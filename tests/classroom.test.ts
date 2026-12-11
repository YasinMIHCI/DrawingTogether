import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryBus } from '../src/net/memoryTransport';
import { Room } from '../src/net/room';
import { memoryUplinks } from '../src/net/uplink';
import type { PeerInfo } from '../src/net/transport';
import { CLASS_SETTINGS, ClassStudent, ClassTeacher, drawingFileName } from '../src/class/classroom';

let n = 0;
const peer = (name: string): PeerInfo => ({ id: `${name}-${n}`, nickname: name, avatar: 0, joinedAt: ++n });
const flush = async () => {
  for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0);
};

afterEach(() => vi.useRealTimers());

async function setup(count = 3) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
  const bus = new MemoryBus();
  const ups = memoryUplinks();
  const room = await Room.create(bus.factory(), 'CLASS9', peer('Prof'), CLASS_SETTINGS);
  const teacher = new ClassTeacher(room, await ups('CLASS9', true));
  const students: { s: ClassStudent; drawing: string }[] = [];
  for (let i = 0; i < count; i++) {
    const r = await Room.join(bus.factory(), 'CLASS9', peer(['Léa', 'Sam', 'Noé', 'Zoé'][i] ?? `E${i}`), null);
    const box = { drawing: `png-of-${i}`, s: null as unknown as ClassStudent };
    box.s = new ClassStudent(r, await ups('CLASS9', false), async (kind) => (kind === 'thumb' ? `thumb-${box.drawing}` : box.drawing), Date.now, 100);
    students.push(box);
  }
  await flush();
  return { bus, ups, room, teacher, students };
}

describe('class mode', () => {
  it('students get the prompt and timer, the teacher gets their drawings live', async () => {
    const { teacher, students } = await setup();
    expect(teacher.students.map((p) => p.nickname)).toEqual(['Léa', 'Sam', 'Noé']);
    teacher.setPrompt('  Dessine ton animal préféré  ');
    teacher.startTimer(5);
    await flush();
    for (const { s } of students) {
      expect(s.state?.prompt).toBe('Dessine ton animal préféré');
      expect(s.state?.phase).toBe('draw');
      expect(s.remaining).toBeGreaterThan(4 * 60_000);
    }
    // Vignettes envoyées dès l'arrivée, puis à chaque changement (regroupées)
    expect(teacher.thumbs.size).toBe(3);
    students[1].drawing = 'chat';
    students[1].s.drawingChanged();
    students[1].s.drawingChanged();
    await vi.advanceTimersByTimeAsync(150);
    await flush();
    expect(teacher.thumbs.get(students[1].s.room.me.id)).toBe('thumb-chat');
  });

  it('collects full drawings (split into pieces), also when the timer runs out', async () => {
    const { teacher, students } = await setup();
    students[2].drawing = 'x'.repeat(250_000); // plusieurs morceaux
    teacher.collect();
    await vi.advanceTimersByTimeAsync(200);
    await flush();
    expect(teacher.drawings.size).toBe(3);
    expect(teacher.drawings.get(students[2].s.room.me.id)?.length).toBe(250_000);
    // Minuteur écoulé : pause et nouveau ramassage automatique
    teacher.startTimer(1);
    await flush();
    students[0].drawing = 'fini';
    await vi.advanceTimersByTimeAsync(61_000);
    await vi.advanceTimersByTimeAsync(200);
    await flush();
    expect(teacher.state.phase).toBe('pause');
    expect(students[0].s.state?.phase).toBe('pause');
    expect(teacher.drawings.get(students[0].s.room.me.id)).toBe('fini');
  });

  it('spotlight shows a drawing to everyone, with the name only if asked', async () => {
    const { teacher, students } = await setup();
    const sam = students[1].s.room.me.id;
    teacher.spotlight(sam, false);
    await flush();
    expect(students[0].s.state?.spotlight).toEqual({ id: sam, name: null, img: 'thumb-png-of-1' });
    teacher.spotlight(sam, true);
    await flush();
    expect(students[2].s.state?.spotlight?.name).toBe('Sam');
    teacher.spotlight(null, false);
    await flush();
    expect(students[0].s.state?.spotlight).toBeNull();
  });

  it('ignores drawings from people who are not in the class, or who were removed', async () => {
    const { teacher, students, ups } = await setup(2);
    const intruder = await ups('CLASS9', false);
    await intruder.send({ k: 'thumb', id: 'not-a-student', img: 'spam' });
    await flush();
    expect(teacher.thumbs.has('not-a-student')).toBe(false);
    const lea = students[0].s.room.me.id;
    teacher.kick(lea);
    await flush();
    await intruder.send({ k: 'thumb', id: lea, img: 'spam' });
    await flush();
    expect(teacher.thumbs.has(lea)).toBe(false);
    expect(students[0].s.room.status).toBe('kicked');
  });

  it('safe file names for the .zip', () => {
    expect(drawingFileName(2, 'Léa Dupont')).toBe('03-Lea-Dupont.png');
    expect(drawingFileName(0, '../../etc')).toBe('01-etc.png');
    expect(drawingFileName(9, '🙂')).toBe('10-eleve.png');
  });
});
