<script lang="ts">
  import { onMount } from 'svelte';
  import { FLAT_HEAD_BOX, PAINT_BOX, PAINT_SCALE, PAINT_SHEETS, parseBouille, type BouilleData, type PaintSheet } from '../../bouille/model';
  import { renderBouille, toDataUrl } from '../../bouille/render';
  import { STAMPS, stampImage, stampSvg, type Stamp } from '../../bouille/stamps';
  import { friendState, profilesWithBouille } from '../../social/api';
  import { auth } from '../../social/auth.svelte';
  import { t } from '../../lib/i18n/t.svelte';

  /**
   * Peinture sur le visage, en pixels : crayon, gomme, pot, pipette, formes (ligne, rectangle, cercle), tampons prêts,
   * image importée, opacité, symétrie ; aperçu en direct à gauche.
   */
  /** sheet : quelle feuille (visage, arrière de la tête, corps devant, dos) ; guide : image de fond pour le corps. */
  let { bouille, sheet = 'face', guide = null, onsave, oncancel }: {
    bouille: BouilleData; sheet?: PaintSheet; guide?: string | null; onsave: (paint: string | null) => void; oncancel: () => void;
  } = $props();

  // Taille de la feuille (fixe pendant l'édition)
  const info = PAINT_SHEETS[(() => sheet)()];
  const N = info.w;
  const M = info.h;
  const initial = (() => bouille[info.key as keyof BouilleData] as string | undefined)();
  const PALETTE = ['#1f1a17', '#ffffff', '#8a5a3a', '#e8463a', '#f59f2f', '#f7d046', '#9bd33f', '#2a8a4a', '#3d7be0', '#5cb8e6', '#8a5cd6', '#ef8fb7', '#f2c6a0', '#9aa0a6'];
  type Tool = 'pen' | 'eraser' | 'fill' | 'picker' | 'line' | 'rect' | 'ellipse' | 'stamp' | 'image';
  /** Outils qu'on pose en glissant (aperçu pendant le geste) */
  const PLACED: Tool[] = ['line', 'rect', 'ellipse', 'stamp', 'image'];
  let tool = $state<Tool>('pen');
  let color = $state(PALETTE[0]);
  let size = $state(2);
  let mirror = $state(false);
  let opacity = $state(100);
  let filled = $state(false);
  let stamp = $state<Stamp>(STAMPS[0]);
  let stampImg: HTMLImageElement | null = null;
  let picture = $state<HTMLImageElement | null>(null);
  let showStamps = $state(false);
  let fileInput = $state<HTMLInputElement>();
  // Tampon prêt à poser, dans la couleur choisie
  $effect(() => {
    const st = stamp;
    const c = color;
    let alive = true;
    stampImg = null;
    stampImage(st, c).then((i) => alive && (stampImg = i), () => {});
    return () => (alive = false);
  });
  /** Calque du trait en cours : tout le trait est posé avec l'opacité choisie (les touches ne s'additionnent pas) */
  let layer: HTMLCanvasElement;
  let lctx: CanvasRenderingContext2D;
  let base: ImageData | null = null;
  let origin: [number, number] | null = null;
  let grid = $state(true);
  let canvas = $state<HTMLCanvasElement>();
  let ctx: CanvasRenderingContext2D;
  let past = $state<ImageData[]>([]);
  let future = $state<ImageData[]>([]);
  let current = $state<string | undefined>(undefined);
  let friends = $state<{ name: string; b: BouilleData }[] | null>(null);
  let showFriends = $state(false);

  const flatHead = info.key === 'flatFace' || info.key === 'flatHead';
  const background = $derived(
    flatHead
      ? renderBouille({ ...bouille, flatFace: undefined }, { view: 'head', viewBox: `${FLAT_HEAD_BOX.x} ${FLAT_HEAD_BOX.y} ${FLAT_HEAD_BOX.s} ${FLAT_HEAD_BOX.s}` })
      : renderBouille({ ...bouille, paint: undefined }, { only: 'face', noPaint: true, viewBox: `${PAINT_BOX.x} ${PAINT_BOX.y} ${PAINT_BOX.s} ${PAINT_BOX.s}` }),
  );
  const isFace = info.key === 'paint';
  const preview = $derived(isFace ? renderBouille({ ...bouille, paint: current }, { view: 'head' }) : '');

  onMount(async () => {
    ctx = canvas!.getContext('2d', { willReadFrequently: true })!;
    ctx.imageSmoothingEnabled = false;
    layer = document.createElement('canvas');
    layer.width = N;
    layer.height = M;
    lctx = layer.getContext('2d')!;
    if (initial) await drawImage(initial.startsWith('data:') ? initial : await toDataUrl(initial).catch(() => ''));
    refresh();
  });

  async function drawImage(src: string) {
    if (!src) return;
    const img = new Image();
    img.src = src;
    await img.decode().catch(() => {});
    ctx.clearRect(0, 0, N, M);
    ctx.drawImage(img, 0, 0, N, M);
  }

  function isEmpty(): boolean {
    const d = ctx.getImageData(0, 0, N, M).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return false;
    return true;
  }
  /** Met à jour l'aperçu (image de la peinture). */
  function refresh() {
    current = isEmpty() ? undefined : canvas!.toDataURL('image/png');
  }
  function snapshot() {
    past = [...past.slice(-40), ctx.getImageData(0, 0, N, M)];
    future = [];
  }
  function undo() {
    if (!past.length) return;
    future = [...future, ctx.getImageData(0, 0, N, M)];
    ctx.putImageData(past.at(-1)!, 0, 0);
    past = past.slice(0, -1);
    refresh();
  }
  function redo() {
    if (!future.length) return;
    past = [...past, ctx.getImageData(0, 0, N, M)];
    ctx.putImageData(future.at(-1)!, 0, 0);
    future = future.slice(0, -1);
    refresh();
  }


  /** Ctrl+Z (⌘Z) annule, Ctrl+Y ou Ctrl+Maj+Z rétablit — sauf pendant la saisie dans un champ texte. */
  function keys(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const tgt = e.target as HTMLElement | null;
    if (tgt && (tgt.tagName === 'TEXTAREA' || (tgt.tagName === 'INPUT' && (tgt as HTMLInputElement).type === 'text'))) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) {
      e.preventDefault();
      undo();
    } else if (k === 'y' || (k === 'z' && e.shiftKey)) {
      e.preventDefault();
      redo();
    }
  }

  /** Pinceau rond (les feuilles sont fines : 512 px), sur le calque du trait ; la gomme efface en rond aussi. */
  function dot(x: number, y: number) {
    const r = Math.max(0.75, (size * PAINT_SCALE) / 2);
    const put = (px: number) => {
      lctx.beginPath();
      lctx.arc(px + 0.5, y + 0.5, r, 0, Math.PI * 2);
      lctx.fill();
    };
    lctx.fillStyle = tool === 'eraser' ? '#000' : color;
    put(x);
    if (mirror) put(N - 1 - x);
  }
  /** Pose le calque du trait sur la feuille d'avant le trait, avec l'opacité choisie. */
  function compose() {
    if (!base) return;
    ctx.putImageData(base, 0, 0);
    ctx.save();
    ctx.globalAlpha = opacity / 100;
    ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
    ctx.drawImage(layer, 0, 0);
    ctx.restore();
  }
  /** Forme, tampon ou image entre le point de départ `a` et le doigt `b` (Maj : carré / cercle). */
  function shape(a: [number, number], b: [number, number], square: boolean) {
    lctx.clearRect(0, 0, N, M);
    const draw = () => {
      lctx.strokeStyle = lctx.fillStyle = color;
      lctx.lineWidth = Math.max(1, size * PAINT_SCALE);
      lctx.lineCap = lctx.lineJoin = 'round';
      let dx = b[0] - a[0];
      let dy = b[1] - a[1];
      if (square && (tool === 'rect' || tool === 'ellipse')) {
        const m = Math.max(Math.abs(dx), Math.abs(dy));
        dx = Math.sign(dx || 1) * m;
        dy = Math.sign(dy || 1) * m;
      }
      lctx.beginPath();
      if (tool === 'line') {
        lctx.moveTo(a[0] + 0.5, a[1] + 0.5);
        lctx.lineTo(b[0] + 0.5, b[1] + 0.5);
        return lctx.stroke();
      }
      if (tool === 'rect') lctx.rect(Math.min(a[0], a[0] + dx), Math.min(a[1], a[1] + dy), Math.abs(dx), Math.abs(dy));
      else if (tool === 'ellipse') lctx.ellipse(a[0] + dx / 2, a[1] + dy / 2, Math.abs(dx) / 2, Math.abs(dy) / 2, 0, 0, Math.PI * 2);
      else {
        // Tampon / image : centré sur le point de départ ; un clic le pose à sa taille habituelle, glisser l'agrandit
        const img = tool === 'stamp' ? stampImg : picture;
        if (!img) return;
        const ratio = tool === 'stamp' ? stamp.w / stamp.h : img.naturalWidth / Math.max(1, img.naturalHeight);
        const drag = Math.hypot(dx, dy) > 4;
        const w = drag ? 2 * Math.max(Math.abs(dx), Math.abs(dy) * ratio) : (tool === 'stamp' ? stamp.size : 0.4) * N;
        const h = w / ratio;
        lctx.imageSmoothingEnabled = true;
        return lctx.drawImage(img, a[0] - w / 2, a[1] - h / 2, w, h);
      }
      if (filled) lctx.fill();
      else lctx.stroke();
    };
    draw();
    if (mirror) {
      lctx.save();
      lctx.translate(N, 0);
      lctx.scale(-1, 1);
      draw();
      lctx.restore();
    }
  }
  function line(a: [number, number], b: [number, number]) {
    let [x0, y0] = a;
    const [x1, y1] = b;
    const dx = Math.abs(x1 - x0);
    const dy = -Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) {
      dot(x0, y0);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) (err += dy), (x0 += sx);
      if (e2 <= dx) (err += dx), (y0 += sy);
    }
  }
  function hexToRgba(h: string): [number, number, number, number] {
    const n = parseInt(h.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255, 255];
  }
  function fill(x: number, y: number, mirrored = false) {
    const img = ctx.getImageData(0, 0, N, M);
    const d = img.data;
    const at = (px: number, py: number) => (py * N + px) * 4;
    const start = at(x, y);
    const target = [d[start], d[start + 1], d[start + 2], d[start + 3]];
    const rep = hexToRgba(color);
    const a = opacity / 100;
    if (a === 1 && target.every((v, i) => v === rep[i])) return;
    // Tolérance : les traits ronds ont des bords adoucis
    const same = (i: number) =>
      Math.abs(d[i] - target[0]) + Math.abs(d[i + 1] - target[1]) + Math.abs(d[i + 2] - target[2]) + Math.abs(d[i + 3] - target[3]) < 90;
    const seen = new Uint8Array(N * M);
    const stack = [[x, y]];
    while (stack.length) {
      const [px, py] = stack.pop()!;
      if (px < 0 || py < 0 || px >= N || py >= M || seen[py * N + px]) continue;
      seen[py * N + px] = 1;
      const i = at(px, py);
      if (!same(i)) continue;
      // Couleur posée avec l'opacité choisie, par-dessus ce qui est déjà là
      const da = d[i + 3] / 255;
      const oa = a + da * (1 - a);
      for (let k = 0; k < 3; k++) d[i + k] = Math.round((rep[k] * a + d[i + k] * da * (1 - a)) / oa);
      d[i + 3] = Math.round(oa * 255);
      stack.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
    }
    ctx.putImageData(img, 0, 0);
    if (mirror && !mirrored) fill(N - 1 - x, y, true);
  }
  function pick(x: number, y: number) {
    const [r, g, b, a] = ctx.getImageData(x, y, 1, 1).data;
    if (!a) return;
    color = `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
    tool = 'pen';
  }

  let last: [number, number] | null = null;
  let shift = false;
  const cell = (e: PointerEvent): [number, number] => {
    const r = canvas!.getBoundingClientRect();
    return [Math.min(N - 1, Math.max(0, Math.floor(((e.clientX - r.left) / r.width) * N))), Math.min(M - 1, Math.max(0, Math.floor(((e.clientY - r.top) / r.height) * M)))];
  };
  function down(e: PointerEvent) {
    e.preventDefault();
    const p = cell(e);
    if (tool === 'picker') return pick(...p);
    if ((tool === 'stamp' && !stampImg) || (tool === 'image' && !picture)) return;
    snapshot();
    if (tool === 'fill') {
      fill(...p);
      return refresh();
    }
    try {
      canvas!.setPointerCapture(e.pointerId);
    } catch {
      /* rien */
    }
    base = past.at(-1)!;
    lctx.clearRect(0, 0, N, M);
    last = origin = p;
    shift = e.shiftKey;
    if (PLACED.includes(tool)) shape(p, p, shift);
    else dot(...p);
    compose();
  }
  function move(e: PointerEvent) {
    if (!last || !origin) return;
    const p = cell(e);
    shift = e.shiftKey;
    if (PLACED.includes(tool)) shape(origin, p, shift);
    else line(last, p);
    compose();
    last = p;
  }
  function up() {
    if (!last) return;
    last = origin = null;
    base = null;
    refresh();
  }

  /** Image importée : on la pose ensuite comme un tampon (clic, ou glisser pour la taille). */
  async function importPicture(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !file.type.startsWith('image/')) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      picture = img;
      tool = 'image';
      showStamps = false;
    } catch {
      URL.revokeObjectURL(url);
    }
  }
  function chooseStamp(s: Stamp) {
    stamp = s;
    tool = 'stamp';
  }

  function clearAll() {
    snapshot();
    ctx.clearRect(0, 0, N, M);
    refresh();
  }

  async function openFriends() {
    showFriends = !showFriends;
    if (friends || !auth.userId) return;
    const fs = await friendState().catch(() => null);
    const list = fs ? await profilesWithBouille(fs.friends.map((f) => f.id)) : [];
    friends = list.flatMap((p) => {
      const b = parseBouille(p.bouille);
      return b?.paint ? [{ name: p.display_name || p.username, b }] : [];
    });
  }
  async function copyFrom(b: BouilleData) {
    snapshot();
    await drawImage(await toDataUrl(b.paint!).catch(() => ''));
    refresh();
    showFriends = false;
  }

  const TOOLS: [Tool, string, string][] = [
    ['pen', 'paint.pen', 'M4 20l4-1 11-11-3-3L5 16zM14 6l3 3'],
    ['eraser', 'paint.eraser', 'M8 20h12M5 15l9-9 5 5-7 7H8z'],
    ['fill', 'paint.fill', 'M5 11l7-7 7 7-7 7zM20 15q2 3 0 5'],
    ['picker', 'paint.picker', 'M14 4l6 6-2 2-6-6zM12 8l-8 8v4h4l8-8'],
    ['line', 'paint.line', 'M5 19L19 5'],
    ['rect', 'paint.rect', 'M4 6h16v12H4z'],
    ['ellipse', 'paint.ellipse', 'M12 5a8 7 0 1 0 0.01 0z'],
  ];
  const hint = $derived(tool === 'stamp' || tool === 'image' ? t('paint.placeHint') : tool === 'line' || tool === 'rect' || tool === 'ellipse' ? t('paint.shapeHint') : '');
</script>

<svelte:window onkeydown={keys} />

<div class="fp">
  <header class="bar">
    <button class="tool" onclick={undo} disabled={!past.length} aria-label={t('bou.undo')} title={t('bou.undo')}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <button class="tool" onclick={redo} disabled={!future.length} aria-label={t('bou.redo')} title={t('bou.redo')}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    {#each TOOLS as [id, label, icon] (id)}
      <button class="tool" class:on={tool === id} aria-pressed={tool === id} aria-label={t(label as 'paint.pen')} title={t(label as 'paint.pen')} onclick={() => (tool = id)}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={icon} fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    {/each}
    <div class="sizes" role="group" aria-label={t('paint.size')}>
      {#each [0.5, 1, 2, 4, 7] as s (s)}
        <button class:on={size === s} aria-pressed={size === s} aria-label="{t('paint.size')} {s}" onclick={() => (size = s)}><span style:width="{4 + s * 2.4}px" style:height="{4 + s * 2.4}px"></span></button>
      {/each}
    </div>
    {#if tool === 'rect' || tool === 'ellipse'}
      <button class="tool" class:on={filled} aria-pressed={filled} title={t('paint.filled')} aria-label={t('paint.filled')} onclick={() => (filled = !filled)}>
        <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 6h16v12H4z" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2.2" /></svg>
      </button>
    {/if}
    <label class="opacity" title={t('paint.opacity')}>
      <span aria-hidden="true">◐</span>
      <input type="range" min="10" max="100" step="5" bind:value={opacity} aria-label={t('paint.opacity')} />
      <b>{opacity}%</b>
    </label>
    <button class="tool" class:on={mirror} aria-pressed={mirror} title={t('paint.mirror')} aria-label={t('paint.mirror')} onclick={() => (mirror = !mirror)}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M12 3v18M9 7l-5 5 5 5zM15 7l5 5-5 5z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" /></svg>
    </button>
    <button class="tool" class:on={grid} aria-pressed={grid} title={t('paint.grid')} aria-label={t('paint.grid')} onclick={() => (grid = !grid)}>
      <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M4 4h16v16H4zM4 10h16M4 15h16M10 4v16M15 4v16" fill="none" stroke="currentColor" stroke-width="1.8" /></svg>
    </button>
    <span class="grow"></span>
    <div class="finish">
      <button class="pill done" onclick={() => onsave(current ?? null)}>＋ {t('bou.done')}</button>
      <button class="pill quit" onclick={oncancel}>－ {t('bou.quit')}</button>
    </div>
  </header>

  <aside class="side">
    {#if isFace}<div class="preview">{@html preview}</div>
    {:else}<p class="zone">{t(`paint.sheet.${sheet}` as 'paint.title')}</p>{/if}
    {#if auth.userId}<button class="act" onclick={openFriends} aria-expanded={showFriends}>{t('paint.copy')}</button>{/if}
    <button class="act" class:on={tool === 'stamp' || showStamps} onclick={() => (showStamps = !showStamps)} aria-expanded={showStamps}>⭐ {t('paint.stamps')}</button>
    {#if showStamps}
      <div class="stamps" role="group" aria-label={t('paint.stamps')}>
        {#each STAMPS as s (s.id)}
          <button class:on={tool === 'stamp' && stamp.id === s.id} aria-pressed={tool === 'stamp' && stamp.id === s.id} title={t(`paint.stamp.${s.id}` as 'paint.title')}
            aria-label={t(`paint.stamp.${s.id}` as 'paint.title')} onclick={() => chooseStamp(s)}>{@html stampSvg(s, s.fixed ? '' : color === '#ffffff' ? '#cfcfcf' : color)}</button>
        {/each}
      </div>
    {/if}
    <button class="act" class:on={tool === 'image'} onclick={() => (picture ? (tool = 'image') : fileInput?.click())}>🖼 {t('paint.import')}</button>
    {#if picture}<button class="link" onclick={() => fileInput?.click()}>{t('paint.importOther')}</button>{/if}
    <input bind:this={fileInput} type="file" accept="image/*" hidden onchange={importPicture} />
    {#if hint}<p class="hint">{hint}</p>{/if}
    <button class="act" onclick={clearAll} disabled={!current}>{t('paint.clear')}</button>
    {#if showFriends}
      <div class="friends">
        {#if friends && !friends.length}<p>{t('paint.noFriends')}</p>{/if}
        {#each friends ?? [] as f (f.name)}
          <button onclick={() => copyFrom(f.b)} title={f.name}><span>{@html renderBouille(f.b, { view: 'head' })}</span>{f.name}</button>
        {/each}
      </div>
    {/if}
  </aside>

  <div class="board">
    <div class="sheet" style:aspect-ratio="{N} / {M}" style:width={M > N ? `min(100%, calc((100dvh - 120px) * ${N / M}))` : undefined}>
      <div class="bg" aria-hidden="true">{#if guide}<img src={guide} alt="" />{:else}{@html background}{/if}</div>
      <canvas bind:this={canvas} width={N} height={M} class:grid aria-label={t('paint.title')}
        onpointerdown={down} onpointermove={move} onpointerup={up} onpointercancel={up} onpointerleave={up}></canvas>
      {#if grid}<div class="lines" aria-hidden="true"></div>{/if}
    </div>
  </div>

  <div class="palette" role="group" aria-label={t('bou.color')}>
    {#each PALETTE as c (c)}
      <button class:on={color === c && tool !== 'eraser'} style:--c={c} aria-label={c} onclick={() => ((color = c), tool === 'eraser' || tool === 'picker' ? (tool = 'pen') : null)}></button>
    {/each}
    <label class="custom" title={t('paint.custom')}><input type="color" bind:value={color} aria-label={t('paint.custom')} /></label>
  </div>
</div>

<style>
  .fp {
    --orange: #f28c1d; --amber: #f5b425; --ink-b: #2c2a33;
    position: fixed; inset: 0; z-index: 70; display: grid; grid-template-columns: minmax(180px, 22%) 1fr 84px; grid-template-rows: auto 1fr;
    background: #f7edd5; color: var(--ink-b);
  }
  .bar { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 8px 12px; padding-top: max(8px, env(safe-area-inset-top)); background: linear-gradient(var(--amber), #efa714); }
  .tool { width: 48px; height: 48px; display: grid; place-items: center; border: 0; border-radius: 16px; background: #fff; color: var(--ink-b); box-shadow: 0 4px 0 rgba(0, 0, 0, 0.12); cursor: pointer; }
  .tool.on { background: var(--orange); color: #fff; }
  .tool:disabled { opacity: 0.45; cursor: default; }
  .sizes { display: flex; gap: 4px; background: rgba(255, 255, 255, 0.45); padding: 4px; border-radius: 16px; }
  .sizes button { width: 36px; height: 42px; border: 0; border-radius: 12px; background: none; display: grid; place-items: center; cursor: pointer; }
  .sizes button span { display: block; background: var(--ink-b); border-radius: 2px; }
  .sizes .on { background: #fff; }
  .grow { flex: 1; }
  .finish { display: grid; gap: 6px; }
  .pill { border: 0; border-radius: 14px; padding: 6px 16px; font: inherit; font-weight: 800; cursor: pointer; box-shadow: 0 3px 0 rgba(0, 0, 0, 0.12); min-width: 110px; }
  .done { color: #fff; background: linear-gradient(#f6a83a, var(--orange)); }
  .quit { background: #f9d37a; color: var(--ink-b); }

  .side { padding: 14px; display: grid; gap: 10px; align-content: start; overflow: auto; }
  .preview { aspect-ratio: 1; border-radius: 14px; border: 6px solid #f2dfae; background: repeating-conic-gradient(#e9e2d2 0 25%, #f3eee3 0 50%) 0 0 / 20px 20px; }
  .preview :global(svg) { width: 100%; height: 100%; }
  .act { border: 0; border-radius: 14px; padding: 10px; font: inherit; font-weight: 800; background: #fff; color: var(--ink-b); box-shadow: 0 3px 0 rgba(0, 0, 0, 0.1); cursor: pointer; }
  .act:disabled { opacity: 0.5; cursor: default; }
  .act.on { background: #f28c1d; color: #fff; }
  .link { border: 0; background: none; font: inherit; font-size: 0.85rem; text-decoration: underline; color: #7a5a2a; cursor: pointer; justify-self: start; padding: 0 4px; }
  .hint { margin: 0; font-size: 0.82rem; color: #7a6a4a; }
  .stamps { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
  .stamps button { aspect-ratio: 1; border: 0; border-radius: 12px; background: #fff; padding: 6px; cursor: pointer; display: grid; place-items: center; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.08); }
  .stamps button.on { outline: 3px solid #f28c1d; }
  .stamps :global(svg) { width: 100%; height: 100%; }
  .opacity { display: flex; align-items: center; gap: 6px; background: rgba(255, 255, 255, 0.45); padding: 4px 10px; border-radius: 16px; height: 48px; font-weight: 800; font-size: 0.85rem; }
  .opacity input { width: 80px; accent-color: #c25e00; }
  .opacity b { min-width: 38px; text-align: right; }
  .friends { display: grid; gap: 6px; }
  .friends p { margin: 0; font-size: 0.85rem; color: #7a6a4a; }
  .friends button { display: flex; align-items: center; gap: 8px; border: 0; border-radius: 12px; background: #fff; padding: 4px 8px; font: inherit; font-weight: 700; cursor: pointer; color: var(--ink-b); }
  .friends span { width: 36px; height: 36px; display: block; }
  .friends span :global(svg) { width: 100%; height: 100%; }

  .board { display: grid; place-items: center; padding: 14px; min-height: 0; min-width: 0; }
  .sheet { position: relative; width: min(100%, calc(100dvh - 120px)); aspect-ratio: 1; border-radius: 10px; overflow: hidden; background: repeating-conic-gradient(#ddd6c6 0 25%, #ebe5d8 0 50%) 0 0 / 24px 24px; }
  .bg, canvas, .lines { position: absolute; inset: 0; width: 100%; height: 100%; }
  .bg img { width: 100%; height: 100%; display: block; opacity: 0.85; }
  .zone { margin: 0; font-weight: 800; padding: 10px 12px; background: #fff; border-radius: 14px; }
  .bg :global(svg) { width: 100%; height: 100%; display: block; }
  canvas { touch-action: none; cursor: crosshair; }
  .lines {
    pointer-events: none;
    background:
      linear-gradient(90deg, transparent calc(50% - 1px), rgba(242, 140, 29, 0.6) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px)),
      linear-gradient(transparent calc(50% - 1px), rgba(242, 140, 29, 0.6) calc(50% - 1px) calc(50% + 1px), transparent calc(50% + 1px)),
      linear-gradient(90deg, rgba(0, 0, 0, 0.12) 1px, transparent 1px) 0 0 / 6.25% 6.25%,
      linear-gradient(rgba(0, 0, 0, 0.12) 1px, transparent 1px) 0 0 / 6.25% 6.25%;
  }

  .palette { display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 14px 10px; margin: 14px 10px 14px 0; border-radius: 26px; background: linear-gradient(var(--amber), #efa714); overflow-y: auto; }
  .palette button, .custom { flex: none; width: 48px; height: 40px; border-radius: 48% 52% 46% 54% / 55% 48% 52% 45%; border: 3px solid #fff; background: var(--c); cursor: pointer; box-shadow: 0 2px 0 rgba(0, 0, 0, 0.15); }
  .palette .on { outline: 4px solid #c25e00; outline-offset: 1px; }
  .custom { position: relative; background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red); }
  .custom input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }

  @media (max-width: 760px) {
    .fp { grid-template-columns: 1fr 64px; grid-template-rows: auto auto 1fr; }
    .bar { gap: 5px; padding: 6px; }
    .tool { width: 42px; height: 42px; border-radius: 12px; }
    .sizes button { width: 32px; height: 38px; }
    .opacity { height: 42px; }
    .opacity span { display: none; }
    .stamps { grid-template-columns: repeat(8, 1fr); }
    .hint { grid-column: 1 / -1; }
    .finish { grid-template-columns: 1fr 1fr; width: 100%; }
    .pill { min-width: 0; }
    .side { grid-column: 1 / -1; grid-template-columns: 72px 1fr 1fr; align-items: center; padding: 8px 10px 0; }
    .friends { grid-column: 1 / -1; }
    .board { padding: 8px; }
    .sheet { width: min(100%, calc(100dvh - 300px)); }
    .palette { margin: 8px 8px 8px 0; padding: 10px 6px; }
    .palette button, .custom { width: 40px; height: 34px; }
  }
</style>
