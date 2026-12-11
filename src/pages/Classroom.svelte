<script lang="ts">
  import { onDestroy, onMount } from 'svelte';
  import { CLASS_SETTINGS, ClassStudent, ClassTeacher, type TeacherSaved } from '../class/classroom';
  import { loadClassDrawing, loadClassSession, saveClassSession } from '../class/classSession';
  import { Editor } from '../engine/editor';
  import { exportImage } from '../engine/project';
  import { generateCode, isValidCode, JoinError, normalizeCode, Room, type RejectReason } from '../net/room';
  import { supabaseTransport } from '../net/supabaseTransport';
  import { supabaseUplink, type Uplink } from '../net/uplink';
  import { base64ToBlob, blobToBase64 } from '../net/chunks';
  import type { PeerInfo } from '../net/transport';
  import { newPlayerId } from '../lib/roomSession';
  import { router } from '../lib/router.svelte';
  import { settings } from '../lib/settings.svelte';
  import { network } from '../lib/online.svelte';
  import { t } from '../lib/i18n/t.svelte';
  import type { Key } from '../lib/i18n/i18n.svelte';
  import TeacherView from '../ui/class/TeacherView.svelte';
  import StudentView from '../ui/class/StudentView.svelte';

  /** Taille des dessins des élèves (4:3, comme une feuille posée sur la table) */
  const W = 960;
  const H = 720;

  let view = $state<'home' | 'busy' | 'teacher' | 'student'>('home');
  let teacher = $state.raw<ClassTeacher | null>(null);
  let student = $state.raw<ClassStudent | null>(null);
  let editor = $state.raw<Editor | null>(null);
  let up: Uplink | null = null;
  let error = $state<string | null>(null);
  let code = $state(normalizeCode(router.param));
  let name = $state(settings.nickname.trim().slice(0, 20));
  let offs: (() => void)[] = [];

  const errorText = (r: RejectReason) => t(r === 'notFound' ? 'class.err.notFound' : r === 'full' ? 'class.err.full' : (`shared.err.${r}` as Key));
  const peer = (nickname: string, id = newPlayerId(), joinedAt = Date.now()): PeerInfo => ({ id, nickname, avatar: settings.avatar, joinedAt });

  /** Image du dessin sur fond blanc, à la taille voulue */
  async function flatten(ed: Editor, w: number, h: number, type: 'image/jpeg' | 'image/png', q?: number): Promise<string> {
    const bmp = await createImageBitmap(await exportImage(ed.doc, 'png'));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, type, q));
    if (!blob) throw new Error('image');
    return blobToBase64(blob);
  }

  function cleanup() {
    for (const off of offs) off();
    offs = [];
    teacher?.dispose();
    student?.dispose();
    teacher?.room.leave();
    student?.room.leave();
    up?.close();
    up = null;
    teacher = null;
    student = null;
    editor = null;
  }

  function exit(message: string | null = null) {
    cleanup();
    saveClassSession(null);
    error = message;
    view = 'home';
    history.replaceState(null, '', '#/class');
  }

  function startTeacher(room: Room, uplink: Uplink, saved: TeacherSaved | null = null) {
    up = uplink;
    const cls = new ClassTeacher(room, uplink, saved);
    const remember = () => saveClassSession({ role: 'teacher', code: room.code, me: room.me, room: room.state, cls: cls.saved });
    offs.push(cls.subscribe(remember));
    remember();
    teacher = cls;
    view = 'teacher';
    history.replaceState(null, '', '#/class');
  }

  async function create(resume = loadClassSession()) {
    error = null;
    view = 'busy';
    try {
      if (resume?.role === 'teacher') {
        const room = await Room.resume(supabaseTransport, resume.code, resume.me, resume.room);
        startTeacher(room, await supabaseUplink(resume.code, true), resume.cls);
      } else {
        const c = generateCode();
        const room = await Room.create(supabaseTransport, c, peer(settings.nickname.trim().slice(0, 20) || t('class.teacherName')), CLASS_SETTINGS);
        startTeacher(room, await supabaseUplink(c, true));
      }
    } catch {
      cleanup();
      view = 'home';
      error = errorText('network');
    }
  }

  async function join(id?: string, joinedAt?: number) {
    const c = normalizeCode(code);
    const nick = name.trim().slice(0, 20);
    if (!isValidCode(c) || !nick) return;
    error = null;
    view = 'busy';
    try {
      const room = await Room.join(supabaseTransport, c, peer(nick, id, joinedAt), null);
      const ed = new Editor({ width: W, height: H, historyBytes: 64 * 2 ** 20 });
      // Dessin en cours retrouvé après un rechargement de la page
      const saved = loadClassDrawing(c);
      if (saved) {
        const bmp = await createImageBitmap(base64ToBlob(saved));
        ed.doc.layers[0].surface.ctx.drawImage(bmp, 0, 0);
        bmp.close();
        ed.notify();
      }
      up = await supabaseUplink(c, false);
      const cls = new ClassStudent(room, up, async (kind) => (kind === 'thumb' ? flatten(ed, 480, 360, 'image/jpeg', 0.6) : flatten(ed, W, H, 'image/png')));
      offs.push(room.subscribe(() => {
        if (room.status === 'kicked') exit(t('class.kicked'));
      }));
      saveClassSession({ role: 'student', code: c, me: room.me });
      editor = ed;
      student = cls;
      view = 'student';
      history.replaceState(null, '', `#/class/${c}`);
    } catch (e) {
      cleanup();
      view = 'home';
      error = errorText(e instanceof JoinError ? e.reason : 'network');
    }
  }

  onMount(() => {
    const s = loadClassSession();
    if (s?.role === 'teacher') void create(s);
    else if (s?.role === 'student' && (!code || code === s.code)) {
      code = s.code;
      name = s.me.nickname;
      void join(s.me.id, s.me.joinedAt);
    }
  });
  onDestroy(cleanup);
</script>

{#if view === 'student' && student && editor}
  <StudentView cls={student} {editor} onleave={() => exit()} />
{:else}
  <main>
    {#if !network.online}<p class="error" role="status">{t('offline.notice')}</p>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}
    {#if view === 'busy'}
      <p class="busy" role="status">{t('shared.connecting')}</p>
    {:else if view === 'teacher' && teacher}
      <h1 class="band">{t('class.title')}</h1>
      <TeacherView cls={teacher} onend={() => exit()} />
    {:else}
      <h1 class="band">{t('class.title')}</h1>
      <p class="intro">{t('class.intro')}</p>
      <div class="cols">
        <form class="card" onsubmit={(e) => { e.preventDefault(); join(); }}>
          <h2>{t('class.studentTitle')}</h2>
          <label class="field"><span>{t('shared.code')}</span>
            <input class="code" type="text" value={code} maxlength="7" autocomplete="off" spellcheck="false" placeholder={t('shared.codePlaceholder')}
              oninput={(e) => (code = normalizeCode(e.currentTarget.value))} /></label>
          <label class="field"><span>{t('class.firstName')}</span>
            <input type="text" bind:value={name} maxlength="20" autocomplete="given-name" /></label>
          <button class="btn primary" disabled={!isValidCode(code) || !name.trim()}>{t('class.enter')}</button>
          <p class="muted small">{t('class.noAccount')}</p>
        </form>
        <div class="card">
          <h2>{t('class.teacherTitle')}</h2>
          <ul class="muted small">
            <li>{t('class.teacherPoint1')}</li>
            <li>{t('class.teacherPoint2')}</li>
            <li>{t('class.teacherPoint3')}</li>
          </ul>
          <button class="btn primary" onclick={() => create(null)}>{t('class.create')}</button>
        </div>
      </div>
    {/if}
  </main>
{/if}

<style>
  main { max-width: 1100px; margin: 0 auto; padding: 8px 16px 40px; display: grid; gap: 14px; }
  h1 { margin: 0; }
  .intro, .muted { margin: 0; color: var(--ink-soft); }
  .small { font-size: 0.9rem; }
  ul.small { margin: 0; padding-left: 1.2em; display: grid; gap: 4px; }
  .error { margin: 0; padding: 10px 14px; border-radius: 12px; background: #ffe1dc; color: #8a1f0e; }
  .busy { padding: 40px 0; text-align: center; color: var(--ink-soft); }
  .cols { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; }
  @media (max-width: 700px) { .cols { grid-template-columns: minmax(0, 1fr); } }
  .card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); padding: 16px; box-shadow: var(--shadow); display: grid; gap: 12px; }
  h2 { margin: 0; font-size: 1.1rem; }
  .field { display: grid; gap: 4px; }
  .field span { font-size: 0.9rem; color: var(--ink-soft); font-weight: 600; }
  input { font: inherit; color: var(--ink); padding: 10px 12px; border: 2px solid var(--line); border-radius: 12px; background: var(--surface-2); min-width: 0; }
  .code { font-size: 1.4rem; letter-spacing: 0.2em; text-transform: uppercase; font-weight: 700; }
  .btn { font: inherit; min-height: 44px; border-radius: 12px; border: 2px solid var(--line); cursor: pointer; }
  .btn.primary { background: var(--accent); border-color: var(--accent); color: var(--accent-ink); font-weight: 700; }
  .btn:disabled { background: var(--surface-2); border-color: var(--line); color: var(--ink-soft); cursor: default; }
</style>
