<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { parseBouille, randomBouille, seeded, type BouilleData } from '../../bouille/model';
  import { renderBouille, type Expression } from '../../bouille/render';
  import { REWARDS } from '../../bouille/rewards';
  import Sticker from '../common/Sticker.svelte';
  import type { StickerName } from '../common/stickers';
  import Decor from './Decor.svelte';
  import BouilleWalk from '../../components/BouilleWalk.svelte';
  import DrawnWalker from '../../components/DrawnWalker.svelte';
  import ProfilePeek from './ProfilePeek.svelte';
  import { GESTURE_NAMES, type GestureName } from '../../bouille/poses';
  import { feed, friendState, postImage, profilesWithBouille, type Post } from '../../social/api';
  import { auth, customAvatar } from '../../social/auth.svelte';
  import { settings } from '../../lib/settings.svelte';
  import { reducedMotion } from '../../lib/motion.svelte';
  import { href, type Route } from '../../lib/router.svelte';
  import { t } from '../../lib/i18n/t.svelte';
  import { firstSteps } from '../../lib/firstSteps.svelte';
  import type { Key } from '../../lib/i18n/i18n.svelte';
  import { listDrawings, loadThumb } from '../../lib/gallery';
  import WeekCard from '../../components/WeekCard.svelte';
  import { anywhere, depthScale, gap, sceneScale, type Spot } from './crowd';

  /** Accueil « place publique » : une illustration par mode, Bouilles qui se baladent, bulles des amis (décor : Decor.svelte). */
  type Tile = { route: Route | 'bouille'; label: Key; about: Key; art: StickerName };
  const tiles: Tile[] = [
    { route: 'draw', label: 'home.draw.title', about: 'home.draw.desc', art: 'draw' },
    { route: 'shared', label: 'home.shared.title', about: 'home.shared.desc', art: 'shared' },
    { route: 'games', label: 'home.games.title', about: 'home.games.desc', art: 'games' },
    { route: 'gallery', label: 'home.gallery.title', about: 'home.gallery.desc', art: 'gallery' },
    { route: 'feed', label: 'nav.feed', about: 'home.feed.desc', art: 'feed' },
    { route: 'bouille', label: 'bou.title', about: 'home.bouille.desc', art: 'bouille' },
  ];
  /** Tête dans le miroir de « Ma Bouille » : la sienne, sinon un passant */
  const face = $derived(renderBouille(parseBouille(settings.bouille) ?? randomBouille(seeded(1005)), { view: 'head', expr: 'happy' }));
  /** Dernier dessin, dans le cadre de « Mes dessins » */
  let picture = $state('');
  // Positions (centre, en %) : large et étroit
  const WIDE = [[14, 22], [38, 13], [62, 13], [86, 22], [30, 60], [70, 60]];
  const NARROW = [[27, 11], [69, 11], [27, 40], [69, 40], [27, 69], [69, 69]];

  interface Walker {
    key: string;
    b: BouilleData;
    /** Personnage dessiné (avatar importé ou dessiné) : affiché à la place de la Bouille */
    img?: string | null;
    name: string;
    username?: string;
    me?: boolean;
    x: number;
    y: number;
    dir: 1 | -1;
    dur: number;
    moving: boolean;
    next: number;
    emo: Expression;
    /** Geste joué après un clic */
    gesture: { name: GestureName; id: number } | null;
    /** Numéro du déplacement en cours (les minuteries d'un déplacement interrompu n'arrêtent pas le suivant) */
    move: number;
    bubble: Post | null;
  }

  let el = $state<HTMLElement>();
  /** Bouilles de la place en 3D (plus lourd) ou en dessin 2D : 2D par défaut, réglage propre à la place */
  const P3D = 'dt.plaza3d';
  let plaza3d = $state(false);
  try {
    plaza3d = localStorage.getItem(P3D) === '1';
  } catch {
    /* stockage indisponible : 2D */
  }
  function setPlaza3d(on: boolean) {
    plaza3d = on;
    try {
      localStorage.setItem(P3D, on ? '1' : '0');
    } catch {
      /* rien */
    }
  }
  let narrow = $state(false);
  let size = $state({ w: 800, h: 660 });
  const u = $derived(sceneScale(size.w, size.h, narrow));
  /** Largeur d'une Bouille au premier plan, en px */
  const body = $derived((narrow ? 70 : 96) * u);
  let walkers = $state<Walker[]>([]);
  let bubbleImg = $state<Record<string, string>>({});
  const pos = $derived(narrow ? NARROW : WIDE);

  const rand = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

  type Zone = { l: number; r: number; t: number; b: number; /** Pied d'un objet du décor : seuls les pieds de la Bouille comptent */ base?: boolean };
  /** Zones des tuiles, de leur nom, du choix 2D / 3D et des objets posés (en px dans la place, mesurées) : les Bouilles ne s'y arrêtent pas et n'y passent pas. */
  function tileZones(): Zone[] {
    if (!el) return [];
    const box = el.getBoundingClientRect();
    const solids = [...el.querySelectorAll('.prop.solid')].flatMap((n) => {
      const r = n.getBoundingClientRect();
      const side = r.width * 0.06;
      // Pot de fleurs, plus haut que large : derrière lui, on ne verrait qu'un bout de tête
      const deep = r.height > r.width ? r.height : r.width * 0.36;
      const foot = { l: r.left - box.left + side, r: r.right - box.left - side, t: r.bottom - box.top - deep, b: r.bottom - box.top + 6, base: true };
      // Fontaine : on passe derrière les jets d'eau, pas derrière le crayon
      const mid = (foot.l + foot.r) / 2;
      const pencil = { ...foot, l: mid - r.width * 0.04, r: mid + r.width * 0.04, t: r.top - box.top };
      return r.height < r.width && r.height > r.width * 0.8 ? [foot, pencil] : [foot];
    });
    // Marge : les tuiles flottent un peu de haut en bas
    const m = 8;
    const labels = [...el.querySelectorAll<HTMLElement>('.tile .art, .tile .label, .dim, .week')].map((n) => {
      const r = n.getBoundingClientRect();
      return { l: r.left - box.left - m, r: r.right - box.left + m, t: r.top - box.top - m, b: r.bottom - box.top + m };
    });
    return [...labels, ...solids];
  }
  /** Une Bouille dont les pieds sont en (x, y) % touche-t-elle une tuile ? (sa silhouette, pas la marge de l'image) */
  function onTile(x: number, y: number, zones: Zone[]) {
    const W = el?.clientWidth ?? 800;
    const H = el?.clientHeight ?? 600;
    const half = body * depthScale(y) * 0.38;
    const tall = body * 1.31 * depthScale(y) * 0.85;
    const px = (x / 100) * W;
    const py = (y / 100) * H;
    return zones.some((z) => px + half > z.l && px - half < z.r && py > z.t && (z.base ? py : py - tall) < z.b);
  }
  /**
   * Prochain arrêt : sur l'allée, hors des tuiles (en chemin aussi) et à distance des autres Bouilles, pour qu'on voie
   * chaque visage. Parmi les places possibles, une assez dégagée ; sinon la plus dégagée. Sans place, elle reste où elle est.
   */
  function spot(others: Spot[], from?: Spot) {
    const zones = tileZones();
    let best: Spot | null = null;
    let room = 0;
    const startOnTile = !!from && onTile(from.x, from.y, zones);
    const free = (s: Spot) => others.reduce((m, o) => Math.min(m, gap(s, o, size.w, size.h, body)), 9);
    for (let i = 0; i < 90 && room < 1.15; i++) {
      const s = anywhere(narrow);
      const f = free(s);
      if (f <= room || onTile(s.x, s.y, zones)) continue;
      // Déjà sur une tuile (après un changement de taille) : elle en sort par le plus court
      let clear = true;
      if (from && !startOnTile) for (let k = 0.1; k < 1 && clear; k += 0.1) clear = !onTile(from.x + (s.x - from.x) * k, from.y + (s.y - from.y) * k, zones);
      if (clear) (best = s), (room = f);
    }
    // Pas mieux qu'ici : inutile de bouger pour aller se serrer ailleurs
    if (from && (!best || (room < 1 && !startOnTile && room <= free(from)))) return { x: from.x, y: from.y };
    return best ?? anywhere(narrow);
  }

  function walker(list: Walker[], key: string, b: BouilleData, name: string, extra: Partial<Walker> = {}): Walker {
    const s = spot(list);
    return {
      key, b, name, ...s, dir: Math.random() < 0.5 ? 1 : -1, dur: 0, moving: false, next: Date.now() + rand(1000, 6000), bubble: null,
      emo: 'neutral', gesture: null, move: 0, ...extra,
    };
  }

  async function populate() {
    const list: Walker[] = [];
    // Moi : mon avatar actuel (ma Bouille, ou mon personnage dessiné s'il l'a remplacée)
    const mine = parseBouille(settings.bouille);
    const myImg = customAvatar(auth.profile?.avatar_url ?? settings.avatarUrl, !!mine);
    if (mine || myImg) {
      list.push(walker(list, 'me', mine ?? randomBouille(seeded(999)), auth.profile?.display_name || settings.nickname || t('nav.profile'),
        { me: true, username: auth.profile?.username, img: myImg }));
    }
    let friendPosts: Post[] = [];
    if (auth.userId) {
      try {
        const fs = await friendState();
        const ids = fs.friends.map((f) => f.id);
        for (const p of await profilesWithBouille(ids)) {
          const b = parseBouille(p.bouille);
          const img = customAvatar(p.avatar_url, !!b);
          if (b || img) list.push(walker(list, p.id, b ?? randomBouille(seeded(999)), p.display_name || p.username, { username: p.username, img }));
        }
        // Bulles au-dessus des amis : leurs dernières publications (le fil « Global » montre aussi celles des inconnus)
        if (ids.length) friendPosts = await feed({ limit: 12, owners: ids });
      } catch {
        /* hors ligne : seulement des passants */
      }
    }
    // Passants (toujours les mêmes)
    const total = narrow ? 6 : 12;
    for (let i = 0; list.length < total; i++) {
      const b = randomBouille(seeded(1000 + i));
      // Un passant sur trois porte un accessoire : on voit ce qu'on peut gagner
      if (i % 3 === 1) {
        const r = REWARDS[(i * 5) % REWARDS.length];
        b.hat = { ...b.hat, s: r.hat, c: r.color };
      }
      list.push(walker(list, `v${i}`, b, ''));
    }
    walkers = list;
    posts = friendPosts;
  }

  let posts: Post[] = [];
  let bubbleIndex = 0;

  const EMOTES: Expression[] = ['happy', 'surprised', 'wink', 'happy'];

  function step() {
    const now = Date.now();
    if (reducedMotion()) return;
    for (const w of walkers) {
      // Petite réaction de temps en temps quand on est à l'arrêt
      if (!w.moving && !w.bubble && w.emo === 'neutral' && Math.random() < 0.03) {
        w.emo = EMOTES[Math.floor(Math.random() * EMOTES.length)];
        setTimeout(() => (w.emo = 'neutral'), 2200);
      }
      if (now < w.next || w.gesture) continue;
      const s = spot(walkers.filter((o) => o !== w), w);
      // Pas de chemin libre pour l'instant : elle attend un peu
      if (s.x === w.x && s.y === w.y) {
        w.next = now + rand(2000, 5000);
        continue;
      }
      const dist = Math.hypot(s.x - w.x, (s.y - w.y) * 0.7);
      w.dur = Math.max(1.5, dist / 6);
      if (Math.abs(s.x - w.x) > 1) w.dir = s.x > w.x ? 1 : -1;
      w.x = s.x;
      w.y = s.y;
      w.moving = true;
      // Des pauses un peu plus longues que les marches
      w.next = now + w.dur * 1000 + rand(3000, 9000);
      const move = ++w.move;
      // Filet de sécurité si la fin de transition n'arrive pas (onglet en arrière-plan…)
      setTimeout(() => arrive(w, move), w.dur * 1000 + 250);
    }
  }

  /** Fin du déplacement : on repasse à l'image fixe. */
  function arrive(w: Walker, move: number) {
    if (w.move === move) w.moving = false;
  }

  let gestureId = 0;
  /** Arrête une Bouille là où elle est (au milieu d'un déplacement aussi). */
  function halt(w: Walker, target: EventTarget | null) {
    const node = (target as HTMLElement | null)?.closest('.walker') as HTMLElement | null;
    if (w.moving && node && el) {
      const cs = getComputedStyle(node);
      w.x = (parseFloat(cs.left) / el.clientWidth) * 100;
      w.y = (parseFloat(cs.top) / el.clientHeight) * 100;
      w.dur = 0;
      w.move++;
      w.moving = false;
    }
  }

  /** Clic sur une Bouille : elle s'arrête sur place et fait un geste au hasard. */
  function poke(w: Walker, e: MouseEvent) {
    if (longPressed) return void (longPressed = false);
    if (reducedMotion() || w.gesture) return;
    halt(w, e.currentTarget);
    setTimeout(() => hint && (hintStep = 2), 1600);
    w.gesture = { name: GESTURE_NAMES[Math.floor(Math.random() * GESTURE_NAMES.length)], id: ++gestureId };
  }
  // Appui long : la Bouille grossit un peu sous le doigt, puis sa fiche s'ouvre
  const LONG_PRESS = 480;
  let press: { w: Walker; x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  let pressing = $state<string | null>(null);
  let longPressed = false;
  let peek = $state<{ w: Walker; from: DOMRect } | null>(null);

  function pressStart(w: Walker, e: PointerEvent) {
    if (e.button !== 0 || peek) return;
    pressCancel();
    longPressed = false;
    const target = e.currentTarget as HTMLElement;
    pressing = w.key;
    press = {
      w, x: e.clientX, y: e.clientY,
      timer: setTimeout(() => {
        press = null;
        pressing = null;
        longPressed = true;
        halt(w, target);
        w.gesture = null;
        w.next = Infinity;
        peek = { w, from: target.getBoundingClientRect() };
        hideHint();
      }, LONG_PRESS),
    };
  }
  function pressMove(e: PointerEvent) {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 10) pressCancel();
  }
  function pressCancel() {
    if (press) clearTimeout(press.timer);
    press = null;
    pressing = null;
  }
  /** Ouvre la fiche sans appui long (clavier, lecteur d'écran) */
  function openPeek(w: Walker) {
    const node = el?.querySelector(`[data-walker="${CSS.escape(w.key)}"] .body`) as HTMLElement | null;
    if (!node) return;
    opener = document.activeElement as HTMLElement | null;
    halt(w, node);
    w.gesture = null;
    w.next = Infinity;
    peek = { w, from: node.getBoundingClientRect() };
    hideHint();
  }
  let opener: HTMLElement | null = null;

  // Astuce de la première visite : on peut toucher les Bouilles
  const HINT_KEY = 'dt.plazaHint';
  let hint = $state(false);
  /** 1 : toucher une Bouille ; 2 (après un toucher) : rester appuyé */
  let hintStep = $state(1);
  try {
    hint = localStorage.getItem(HINT_KEY) !== '1';
  } catch {
    hint = true;
  }
  function hideHint() {
    if (!hint) return;
    hint = false;
    try {
      localStorage.setItem(HINT_KEY, '1');
    } catch {
      /* stockage indisponible : l'astuce reviendra */
    }
  }
  const named = $derived(walkers.filter((w) => w.me || w.username));

  function closePeek() {
    if (!peek) return;
    peek.w.next = Date.now() + rand(1500, 4000);
    peek = null;
    opener?.focus();
    opener = null;
  }

  function gestureDone(w: Walker) {
    w.gesture = null;
    w.next = Date.now() + rand(2500, 6000);
  }

  async function nextBubble() {
    for (const w of walkers) if (w.bubble) (w.bubble = null), (w.emo = 'neutral');
    const usable = posts.filter((p) => walkers.some((w) => w.key === p.owner_id));
    if (!usable.length) return;
    const p = usable[bubbleIndex++ % usable.length];
    const w = walkers.find((x) => x.key === p.owner_id)!;
    if (p.image_path && !bubbleImg[p.id]) bubbleImg[p.id] = await postImage(p.image_path).catch(() => '');
    w.bubble = p;
    w.emo = 'happy';
  }

  onMount(() => {
    const measure = () => {
      size = { w: el?.clientWidth || 800, h: el?.clientHeight || 660 };
      narrow = size.w < 600;
    };
    measure();
    const ro = new ResizeObserver(measure);
    if (el) ro.observe(el);
    // Une fois les tuiles à leur taille, pour bien les contourner
    tick().then(populate);
    listDrawings().then(async ([last]) => {
      const thumb = last && (await loadThumb(last.id));
      if (thumb) picture = URL.createObjectURL(thumb);
    });
    const a = setInterval(step, 700);
    const b = setInterval(nextBubble, 6000);
    setTimeout(nextBubble, 1500);
    return () => (ro.disconnect(), clearInterval(a), clearInterval(b), picture && URL.revokeObjectURL(picture));
  });

  // Repeuplée quand on se connecte, crée sa Bouille, ou change de taille d'écran
  let lastKey = '';
  $effect(() => {
    const key = `${auth.userId}|${settings.bouille?.length ?? 0}|${auth.profile?.avatar_url ?? settings.avatarUrl ?? ''}|${narrow}`;
    if (lastKey && key !== lastKey) populate();
    lastKey = key;
  });

  const tileHref = (r: Tile['route']) => (r === 'bouille' ? '#/bouille' : href(r));
</script>

<section class="plaza" class:narrow style:--u={u} bind:this={el} aria-label={t('app.tagline')}>
  <Decor {narrow} {u} />
  <!-- Les tuiles passent devant les Bouilles : une Bouille cliquable ne doit jamais cacher un mode -->
  {#each tiles as tile, i (tile.route)}
    <a class="tile" class:ground={i > (narrow ? 1 : 3)} class:l={pos[i][0] < 25} class:r={pos[i][0] > 75} aria-describedby="about-{tile.route}" href={tileHref(tile.route)} style:left="{pos[i][0]}%" style:top="{pos[i][1]}%" style:z-index={2000 + Math.round(pos[i][1] * 10)} style:animation-delay="{i * -0.7}s">
      <span class="art"><Sticker name={tile.art} size="100%" face={tile.art === 'bouille' ? face : ''} {picture} /></span>
      <span class="label">{t(tile.label)}</span>
      <span class="about" id="about-{tile.route}">{t(tile.about)}</span>
    </a>
  {/each}
  {#each walkers as w (w.key)}
    <div class="walker" data-walker={w.key} class:moving={w.moving} class:me={w.me} class:drawn={!!w.img}
      style:left="{w.x}%" style:top="{w.y}%" style:z-index={w.bubble ? 5000 : Math.round(w.y * 10)}
      style:transition-duration="{w.dur}s" ontransitionend={(e) => e.target === e.currentTarget && arrive(w, w.move)} style:--k={depthScale(w.y) * u}>
      {#if w.bubble}
        <a class="bubble" class:l={w.x < 32} class:r={w.x > 68} href="#/u/{w.username}">
          <b>{w.name}</b>
          {#if w.bubble.image_path && bubbleImg[w.bubble.id]}<img src={bubbleImg[w.bubble.id]} alt="" />{/if}
          {#if w.bubble.body || w.bubble.title}<span>{w.bubble.body || w.bubble.title}</span>{/if}
        </a>
      {/if}
      {#if w.me || w.username}<span class="name">{w.name}</span>{/if}
      <button type="button" class="body" class:pressing={pressing === w.key} tabindex="-1" aria-hidden="true" onclick={(e) => poke(w, e)}
        onpointerdown={(e) => pressStart(w, e)} onpointermove={pressMove} onpointerup={pressCancel} onpointercancel={pressCancel} onpointerleave={pressCancel}
        oncontextmenu={(e) => e.preventDefault()}>
        {#if w.img}
          <DrawnWalker src={w.img} dir={w.dir} moving={w.moving} gesture={w.gesture} ondone={() => gestureDone(w)} />
        {:else}
          <BouilleWalk bouille={w.b} expr={w.emo} dir={w.dir} moving={w.moving} gesture={w.gesture} ondone={() => gestureDone(w)} w={96} h={126} three={plaza3d} />
        {/if}
      </button>
    </div>
  {/each}
  {#if named.length}
    <!-- Clavier et lecteurs d'écran : les Bouilles qui ont un profil, sans appui long -->
    <nav class="onplaza" aria-label={t('plaza.here')}>
      <h2>{t('plaza.here')}</h2>
      <ul>
        {#each named as w (w.key)}<li><button type="button" onclick={() => openPeek(w)}>{w.name}</button></li>{/each}
      </ul>
    </nav>
  {/if}
  <!-- Attend la fin du tutoriel de l'accueil : jamais deux bulles l'une sur l'autre -->
  {#if hint && !peek && !firstSteps.pending && !reducedMotion()}
    <div class="hint" role="note">
      <span class="hand" aria-hidden="true">👆</span>
      <span>{hintStep === 1 ? t('plaza.hint.tap') : t('plaza.hint.hold')}</span>
      <button type="button" onclick={hideHint} aria-label={t('plaza.hint.ok')}>{t('plaza.hint.ok')}</button>
    </div>
  {/if}
  <WeekCard sign />
  <!-- 2D (léger) ou 3D -->
  <div class="dim" role="group" aria-label={t('plaza.dim')}>
    <button type="button" aria-pressed={!plaza3d} onclick={() => setPlaza3d(false)}>2D</button>
    <button type="button" aria-pressed={plaza3d} onclick={() => setPlaza3d(true)}>3D</button>
  </div>
  {#if peek}
    <ProfilePeek bouille={peek.w.b} img={peek.w.img} name={peek.w.name} id={peek.w.me || !peek.w.username ? undefined : peek.w.key} username={peek.w.username}
      me={peek.w.me} from={peek.from} {narrow} onclose={closePeek} />
  {/if}
</section>

<style>
  .plaza {
    position: relative; height: max(520px, calc(100dvh - 32px - var(--tab-h)));
    /* clip, pas hidden : sinon le focus d'une tuile pouvait faire glisser tout le décor dans son cadre */
    overflow: hidden; overflow: clip; border-radius: 26px;
    border: 2px solid var(--outline); box-shadow: var(--shadow);
    user-select: none;
    /* Les z-index des tuiles et des Bouilles restent dans la place (pas au-dessus des menus) */
    isolation: isolate;
  }
  .tile {
    position: absolute; --s: calc(116px * var(--u)); width: var(--s); transform: translate(-50%, -50%);
    display: grid; justify-items: center; gap: calc(3px * var(--u)); text-decoration: none; animation: float 5s ease-in-out infinite;
  }
  .narrow .tile { --s: calc(80px * var(--u)); }
  .art { position: relative; width: var(--s); height: var(--s); transition: transform 0.18s cubic-bezier(0.3, 1.8, 0.5, 1); filter: drop-shadow(0 7px 5px rgba(40, 30, 10, 0.22)); }
  /* Au-dessus des pavés : une ombre au sol, comme pour les Bouilles */
  .tile.ground::after { content: ''; position: absolute; z-index: -1; left: 8%; right: 8%; bottom: calc(-16px * var(--u)); height: calc(13px * var(--u)); border-radius: 50%; background: rgba(40, 25, 5, 0.15); }
  .label {
    justify-self: center; background: #fffdf7; color: #2a1a14; font: 700 calc(9px + 6.4px * var(--u))/1.2 var(--font-title); padding: 0.25em 0.8em 0.32em;
    border: 2px solid #2a1a14; border-radius: 12px 10px 13px 9px; box-shadow: 0 3px 0 #2a1a14; white-space: nowrap; transition: background 0.15s, color 0.15s;
  }
  /* Survol et clavier : l'autocollant se soulève, l'étiquette s'allume et dit à quoi sert le mode */
  .tile:hover, .tile:focus-visible { z-index: 6000 !important; outline: none; animation-play-state: paused; }
  .tile:hover .art, .tile:focus-visible .art { transform: rotate(-4deg) scale(1.1); }
  .tile:hover .label, .tile:focus-visible .label { background: #2d821f; color: #fff; }
  .tile:focus-visible .label { outline: 3px solid #fff; outline-offset: 2px; }
  .tile:active .art { transform: scale(0.95); }
  .tile:active .label { translate: 0 2px; box-shadow: 0 1px 0 #2a1a14; }
  .about {
    position: absolute; top: calc(100% + 9px); left: 50%; translate: -50% 0; width: max-content; max-width: 230px; padding: 8px 12px; border-radius: 12px;
    background: #2a1a14; color: #fffdf7; font-size: 0.85rem; font-weight: 600; line-height: 1.3; text-align: center; opacity: 0; visibility: hidden; transition: opacity 0.15s; pointer-events: none;
  }
  .tile.l .about { left: 0; translate: 0; }
  .tile.r .about { left: auto; right: 0; translate: 0; }
  .tile:focus-visible .about { opacity: 1; visibility: visible; }
  @media (hover: hover) { .tile:hover .about { opacity: 1; visibility: visible; transition-delay: 0.25s; } }
  @keyframes float { 50% { margin-top: -6px; } }

  .walker {
    position: absolute; width: 96px; height: 126px; transform: translate(-50%, -100%) scale(var(--k));
    transform-origin: 50% 100%; transition-property: left, top; transition-timing-function: linear; pointer-events: none;
  }
  .walker::before { content: ''; position: absolute; left: 14%; right: 14%; bottom: -3px; height: 8px; border-radius: 50%; background: rgba(0, 0, 0, 0.12); }
  /* Décalée vers le bas : les pieds (pas le bas de l'image, qui a une marge) touchent l'ombre */
  .body {
    position: relative; display: block; width: 100%; height: 100%; padding: 0; border: 0; background: none; font: inherit; color: inherit;
    transform: translateY(6.5%); pointer-events: auto; cursor: pointer; -webkit-tap-highlight-color: transparent;
    -webkit-touch-callout: none; touch-action: manipulation; transition: transform 0.15s ease-out;
  }
  .body :global(img) { -webkit-user-drag: none; -webkit-touch-callout: none; }
  /* Pendant l'appui long : elle grossit jusqu'à l'ouverture de la fiche */
  .body.pressing { transform: translateY(6.5%) scale(1.18); transition: transform 0.48s ease-in; }
  /* Pseudo : garde une taille lisible quelle que soit la profondeur (la Bouille rapetisse au loin) */
  .name { position: absolute; bottom: 100%; left: 50%; transform: translateX(-50%) scale(calc(1 / var(--k))); transform-origin: 50% 100%; margin-bottom: 3px; font-size: 0.82rem; font-weight: 800; background: #5d6268; color: #fff; padding: 1px 8px; border-radius: 8px; white-space: nowrap; box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2); }
  /* En bas à droite, hors des tuiles (au milieu, il cachait le nom d'une tuile sur téléphone) */
  .dim { position: absolute; right: 12px; bottom: 14px; z-index: 7000; display: flex; gap: 4px; padding: 4px; border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); }
  .dim button { font: inherit; font-weight: 800; font-size: 0.85rem; min-width: 44px; min-height: 40px; border: 0; border-radius: 10px; background: none; color: var(--ink-soft); cursor: pointer; }
  .dim button[aria-pressed='true'] { background: var(--accent); color: var(--accent-ink); }
  .me .name { background: var(--accent); }
  /* Personnage dessiné (image carrée posée au sol) : étiquette juste au-dessus de la tête */
  .walker.drawn .name { bottom: 76%; }
  .bubble {
    position: absolute; bottom: calc(100% + 18px); left: 50%; transform: translateX(-50%) scale(calc(1 / var(--k)));
    transform-origin: 50% 100%; width: 170px; display: grid; gap: 4px; padding: 8px; border-radius: 14px; background: #fff; color: #2f3438;
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.18); text-decoration: none; pointer-events: auto; font-size: 0.85rem; animation: pop 0.25s ease-out;
  }
  .bubble.l { left: -10px; transform: scale(calc(1 / var(--k))); transform-origin: 0 100%; }
  .bubble.r { left: auto; right: -10px; transform: scale(calc(1 / var(--k))); transform-origin: 100% 100%; }
  .bubble.l::after { left: 40px; }
  .bubble.r::after { left: auto; right: 32px; }
  .bubble::after { content: ''; position: absolute; top: 100%; left: 50%; margin-left: -8px; border: 8px solid transparent; border-top-color: #fff; }
  .bubble b { font-size: 0.75rem; color: #6b7178; }
  .bubble img { width: 100%; max-height: 90px; object-fit: contain; border-radius: 8px; background: #fff; }
  .bubble span { overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; line-clamp: 2; -webkit-box-orient: vertical; }
  @keyframes pop { from { opacity: 0; transform: translateX(-50%) scale(0.6); } }

  /* Liste cachée, visible dès qu'on y arrive au clavier */
  .onplaza { position: absolute; left: 12px; top: 12px; z-index: 8000; padding: 10px 12px; border-radius: 14px; background: var(--surface); box-shadow: var(--shadow); clip-path: inset(50%); opacity: 0; }
  .onplaza:focus-within { clip-path: none; opacity: 1; }
  .onplaza h2 { margin: 0 0 6px; font-size: 0.85rem; color: var(--ink-soft); }
  .onplaza ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
  .onplaza button { font: inherit; font-weight: 700; border: 0; border-radius: 10px; padding: 6px 10px; background: var(--surface-2); color: var(--ink); cursor: pointer; width: 100%; text-align: left; }
  .hint {
    position: absolute; left: 50%; bottom: 14px; transform: translateX(-50%); z-index: 8000; width: max-content; max-width: calc(100% - 24px);
    display: flex; align-items: center; gap: 10px; padding: 8px 8px 8px 12px; border-radius: 16px;
    background: var(--surface); color: var(--ink); box-shadow: 0 6px 20px rgba(0, 0, 0, 0.16); font-size: 0.9rem; font-weight: 600;
    animation: hint-in 0.4s 1.2s ease-out both;
  }
  .hint .hand { font-size: 1.3rem; animation: tap 1.6s ease-in-out infinite; }
  .hint button { font: inherit; font-weight: 800; border: 0; border-radius: 10px; padding: 6px 12px; background: var(--accent); color: var(--accent-ink); cursor: pointer; }
  @keyframes hint-in { from { opacity: 0; transform: translate(-50%, 10px); } }
  @keyframes hint-in-left { from { opacity: 0; transform: translateY(10px); } }
  @keyframes tap { 0%, 60%, 100% { transform: none; } 30% { transform: translateY(4px) scale(0.92); } }

  @media (max-width: 600px) {
    .plaza { border-radius: 18px; }
    /* L'astuce se range au-dessus du panneau de la semaine et du choix 2D / 3D */
    .hint { left: 12px; right: 12px; bottom: 80px; width: auto; max-width: none; transform: none; animation-name: hint-in-left; }
    .walker { width: 70px; height: 92px; }
  }
</style>
