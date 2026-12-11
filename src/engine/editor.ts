import { DEFAULT_GESTURES, type GestureAction, type Gestures } from './gestures';
export type { GestureAction, Gestures } from './gestures';
import { History, type Command } from './history';
import { DrawingDocument, type Layer, type LayerGroup, type LayerProps } from './layers';
import { AddLayer, CompoundCommand, FlattenImage, groupSnapshot, MergeDown, MoveLayer, PixelPatch, RemoveLayer, SetGroups, SetLayerProps } from './commands';
import { ViewTransform } from './view';
import { StrokeRenderer } from './brush/stroke';
import { BASE_BRUSH, DEFAULT_BRUSH, type BrushSettings } from './brush/settings';
import { getPreset } from './brush/presets';
import { tipFromImage } from './brush/tips';
import type { InputPoint } from './brush/sampler';
import { attachInput } from './input';
import { render, renderComposite } from './renderer';
import { addBorder, distanceField } from './tools/border';
import { gapForSensitivity, smartLassoMask } from './tools/smartLasso';
import { createSurface, type Surface } from './canvas';
import { rgbToHex, hexToRgb } from './color';
import type { Point } from './geometry';
import { dilate, floodMask, maskBounds } from './tools/fill';
import { LiveEdit } from './tools/liveEdit';
import { constrain, drawShape, hatchPath, paintPaths, shapeBounds, shapeHull, shapeParts, shapePaths, type ShapeOptions, type ShapePath } from './tools/shapes';
import { drawText, measureText, type TextOptions } from './tools/text';
import { combineMasks, polygonMask, rasterMask, Selection, SelectionChange, type SelectMode } from './selection';
import { contentBounds, TransformController } from './tools/transformController';
import { LiquifyStroke } from './tools/liquifyStroke';
import type { LiquifyOptions } from './tools/liquify';
import { applyFilter as runFilter, defaultParams, type FilterKind } from './tools/filters';
import { loadProject, type ProjectData } from './project';


export type ToolId = 'brush' | 'eraser' | 'fill' | 'eyedropper' | 'shape' | 'text' | 'select' | 'transform' | 'liquify' | 'gradient';
export type Notice = 'layerLocked' | 'layerHidden' | 'transformEmpty' | 'notYourLayer' | 'sharedLayers' | 'smartEmpty' | 'cloneNoSource' | 'clonePick' | 'curveBend' | null;

export interface FillOptions {
  /** 0 à 255 */
  tolerance: number;
  /** layer = calque actif, canvas = tous les calques visibles */
  source: 'layer' | 'canvas';
  /** Agrandissement de la zone en pixels (passe sous les bords des traits). */
  expand: number;
  opacity: number;
}

export interface SelectOptions {
  /** smart = lasso dessin : ne garde que le dessin entouré (traits et formes fermées) */
  kind: 'rect' | 'ellipse' | 'lasso' | 'wand' | 'smart';
  mode: SelectMode;
  /** Baguette magique */
  tolerance: number;
  /** Lasso dessin, 0 à 100 : 100 = seuls les traits bien fermés comptent ; moins = les petits trous sont fermés. */
  sensitivity: number;
  source: 'layer' | 'canvas';
}

export interface GradientOptions {
  kind: 'linear' | 'radial';
  /** Vers la transparence, ou vers la couleur secondaire */
  toTransparent: boolean;
  /** 0 à 1 */
  opacity: number;
}

export interface FilterSession {
  kind: FilterKind;
  params: Record<string, number>;
}

export interface EditorOptions {
  width: number;
  height: number;
  /** Mémoire max de l'historique (octets). */
  historyBytes?: number;
  historySteps?: number;
  /** Toile partagée : identifiant du joueur local */
  ownerId?: string;
}

/** Distance (px écran) sous laquelle un clic ferme le polygone sur son premier point. */
const CLOSE_DIST = 14;

/** Point d'entrée du moteur : document + historique + vue + outils, branché sur un <canvas>. */
export class Editor {
  readonly doc: DrawingDocument;
  readonly history: History;
  readonly view = new ViewTransform();
  tool: ToolId = 'brush';
  /** Couleur principale, commune à tous les outils. */
  color = '#000000';
  brush: BrushSettings = { ...DEFAULT_BRUSH };
  eraser: BrushSettings = { ...(getPreset('eraser-hard')?.settings ?? DEFAULT_BRUSH) };
  fill: FillOptions = { tolerance: 32, source: 'layer', expand: 1, opacity: 1 };
  shape: ShapeOptions = { kind: 'rect', fill: false, width: 6 };
  text: TextOptions = { font: 'sans-serif', size: 64, bold: false, italic: false };
  /** Position (document) où l'utilisateur veut écrire : l'interface affiche une saisie. */
  textRequest: Point | null = null;
  selectOpts: SelectOptions = { kind: 'rect', mode: 'replace', tolerance: 32, sensitivity: 60, source: 'layer' };
  liquifyOpts: LiquifyOptions = { mode: 'push', size: 80, strength: 0.6 };
  gradient: GradientOptions = { kind: 'linear', toTransparent: true, opacity: 1 };
  /** Couleur secondaire (dégradé « vers la couleur 2 »), tenue à jour par l'interface. */
  secondaryColor = '#ffffff';
  /**
   * Dessin symétrique (pinceau, gomme) : miroir gauche-droite (`x`) et/ou haut-bas (`y`),
   * et `radial` copies tournées autour du centre (1 = aucune ; avec un miroir : flocon).
   */
  symmetry = { x: false, y: false, radial: 1 };
  /** Clic droit de la souris = peindre avec la couleur 2 (interface « Style Paint »). */
  rightClickColor2 = false;
  /** Style Paint : le clic droit peint avec la couleur 2 (pinceau, formes, remplissage). */
  get rightClickPaints() {
    return this.rightClickColor2 && (this.tool === 'brush' || this.tool === 'shape' || this.tool === 'fill');
  }
  /** Tampon de duplication : point source choisi (Ctrl+clic), et décalage source − pinceau une fois le premier trait commencé. */
  cloneSource: Point | null = null;
  private cloneOffset: { x: number; y: number } | null = null;
  /** Prochaine touche = choix de la source du tampon (bouton « Choisir la source », sans clavier). */
  private clonePick = false;
  private airTimer: ReturnType<typeof setInterval> | undefined;
  /** Dernier point du trait en cours, puis du trait précédent (Maj+clic : ligne droite depuis là). */
  private lastBrushPoint: InputPoint | null = null;
  private lastStrokeEnd: InputPoint | null = null;
  /** Couleur du geste en cours : couleur 1, ou couleur 2 au clic droit (style Paint). */
  private gestureColor = '#000000';
  /** Fond des formes « contour + fond » : couleur 2 (couleur 1 au clic droit, comme dans Paint). */
  private gestureColor2 = '#ffffff';
  /** Grille d'affichage (n'apparaît pas dans le dessin). */
  grid = { on: false, size: 100 };
  selection: Selection;
  transform: TransformController;
  notice: Notice = null;
  /**
   * Toile partagée : identifiant du joueur local. On ne peut dessiner que sur son calque,
   * et la pile de calques (ajout, suppression, ordre…) est gérée par la salle.
   */
  readonly ownerId: string | null;
  /** Dessin supplémentaire par-dessus la toile (curseurs et traits des autres joueurs). */
  externalOverlay: ((ctx: CanvasRenderingContext2D, view: ViewTransform) => void) | null = null;
  /** Gestes tactiles (réglables : « Tu viens de quelle appli ? », Préférences). */
  gestures: Gestures = { ...DEFAULT_GESTURES };
  /** Action de geste que l'interface traite elle-même (masquer l'interface). */
  uiAction: ((a: 'hideUi') => void) | null = null;

  private stroke: StrokeRenderer;
  private live: LiveEdit;
  private shapeStart: Point | null = null;
  private shapeEnd: Point | null = null;
  /** Masque de la forme pour le fond hachuré au pinceau. */
  private shapeMask: Surface | null = null;
  /** Courbe de Paint : la ligne est posée (étape 1), puis on la courbe deux fois (étapes 1 et 2). */
  private curve: { a: Point; b: Point; c1: Point; c2: Point; stage: 1 | 2; color: string; color2: string } | null = null;
  private gradLine: { a: Point; b: Point } | null = null;
  private poly: Point[] = [];
  private polyFloat: Point | null = null;
  private lastPolyUp = 0;
  private liquifyStroke: LiquifyStroke;
  private selectDraft: { mode: SelectMode; points: Point[] } | null = null;
  private filter: (FilterSession & { layer: Layer; rect: { x: number; y: number; w: number; h: number }; orig: ImageData; out: ImageData; pending: boolean }) | null = null;
  private clipboard: { surface: Surface; x: number; y: number } | null = null;
  private selPath: { src: number[]; path: Path2D } | null = null;
  private temp: Surface | null = null;
  private pixel: Surface | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private ctx: CanvasRenderingContext2D | null = null;
  private viewW = 0;
  private viewH = 0;
  private dpr = 1;
  private workspace = '#8a8f99';
  private workspaceOverride: string | null = null;
  private hoverAt: Point | null = null;
  /** Pipette temporaire en cours (point écran), pour afficher la loupe. */
  private pickAt: Point | null = null;
  private raf = 0;
  private listeners = new Set<() => void>();
  private hoverListeners = new Set<() => void>();
  private pixelListeners = new Set<(layer: Layer, rect: { x: number; y: number; w: number; h: number }) => void>();
  private strokeListeners = new Set<(p: InputPoint | null, brush: BrushSettings) => void>();
  private fitted = false;

  constructor(opts: EditorOptions) {
    this.doc = new DrawingDocument(opts.width, opts.height);
    this.history = new History({ maxBytes: opts.historyBytes ?? 256 * 2 ** 20, maxSteps: opts.historySteps ?? 200 });
    this.ownerId = opts.ownerId ?? null;
    this.history.onApply = (cmd) => {
      for (const a of cmd.affected?.() ?? []) for (const fn of this.pixelListeners) fn(a.layer, a.rect);
    };
    this.stroke = new StrokeRenderer(opts.width, opts.height);
    this.live = new LiveEdit(opts.width, opts.height);
    this.selection = new Selection(opts.width, opts.height);
    this.transform = new TransformController(opts.width, opts.height);
    this.liquifyStroke = new LiquifyStroke(opts.width, opts.height);
  }

  /** Abonnement aux changements (calques, historique, vue, couleur). Renvoie la fonction de désabonnement. */
  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed(): void {
    // Tout changement autre qu'un trait en cours invalide le cache des calques
    this.renderVersion++;
    this.requestRender();
    for (const fn of this.listeners) fn();
  }

  /** La vue a bougé (défilement, zoom, rotation) : le dessin n'a pas changé, le cache des calques reste bon. */
  private viewChanged(): void {
    this.requestRender();
    for (const fn of this.listeners) fn();
  }

  // ---------- Cache des calques (performances) ----------

  private renderVersion = 0;
  private cache: { version: number; activeIndex: number; below: Surface | null; above: Surface | null; w: number; h: number } | null = null;

  /**
   * Pendant qu'on dessine, seuls le calque actif et le trait changent : on assemble une fois
   * les calques du dessous (et ceux du dessus s'ils sont tous en mode normal) au lieu de tous les redessiner.
   */
  private layerCache(): { below: HTMLCanvasElement | null; above: HTMLCanvasElement | null; activeIndex: number } | null {
    const doc = this.doc;
    const ai = doc.indexOf(doc.activeId);
    const nBelow = ai;
    const nAbove = doc.layers.length - ai - 1;
    if (doc.layers.length < 3 || ai < 0) return null;
    // Masque d'écrêtage à cheval sur le calque actif : on dessine tout le groupe ensemble
    if (doc.layers[ai].clip || doc.layers[ai + 1]?.clip) return null;
    const c = this.cache;
    if (c && c.version === this.renderVersion && c.activeIndex === ai && c.w === doc.width && c.h === doc.height) {
      return c.below || c.above ? { below: c.below?.canvas ?? null, above: c.above?.canvas ?? null, activeIndex: ai } : null;
    }
    // Cache périmé hors d'un trait (curseur d'opacité, mode de fusion, outil de transformation…) :
    // on dessine les calques un par un à la taille de l'écran, et on refait le cache au calme.
    // Assembler toute la toile à chaque image coûterait bien plus cher sur une grande toile.
    if (!this.stroke.active) {
      this.scheduleCache();
      return null;
    }
    this.buildCache(ai, nBelow, nAbove);
    const b = this.cache!;
    return b.below || b.above ? { below: b.below?.canvas ?? null, above: b.above?.canvas ?? null, activeIndex: ai } : null;
  }

  private cacheTimer: ReturnType<typeof setTimeout> | null = null;

  private scheduleCache(): void {
    if (this.cacheTimer) clearTimeout(this.cacheTimer);
    this.cacheTimer = setTimeout(() => {
      this.cacheTimer = null;
      if (!this.ctx) return;
      const doc = this.doc;
      const ai = doc.indexOf(doc.activeId);
      if (doc.layers.length < 3 || ai < 0 || doc.layers[ai].clip || doc.layers[ai + 1]?.clip) return;
      const c = this.cache;
      if (c && c.version === this.renderVersion && c.activeIndex === ai && c.w === doc.width && c.h === doc.height) return;
      this.buildCache(ai, ai, doc.layers.length - ai - 1);
    }, 250);
  }

  /** Assemble les calques sous le calque actif (et au-dessus s'ils sont tous en mode normal). */
  private buildCache(ai: number, nBelow: number, nAbove: number): void {
    const doc = this.doc;
    const c = this.cache;
    const reuse = (s: Surface | null | undefined) =>
      s && s.canvas.width === doc.width && s.canvas.height === doc.height ? s : createSurface(doc.width, doc.height);
    let below: Surface | null = null;
    if (nBelow >= 2) {
      below = reuse(c?.below);
      below.ctx.clearRect(0, 0, doc.width, doc.height);
      renderComposite(below.ctx, doc, false, 0, ai);
    }
    let above: Surface | null = null;
    const normalAbove = doc.layers.slice(ai + 1).every((l) => l.blend === 'normal');
    if (nAbove >= 2 && normalAbove) {
      above = reuse(c?.above);
      above.ctx.clearRect(0, 0, doc.width, doc.height);
      renderComposite(above.ctx, doc, false, ai + 1);
    }
    this.cache = { version: this.renderVersion, activeIndex: ai, below, above, w: doc.width, h: doc.height };
  }

  /** Pixels d'un calque modifiés par une action terminée (trait, remplissage, annulation…). */
  subscribePixels(fn: (layer: Layer, rect: { x: number; y: number; w: number; h: number }) => void): () => void {
    this.pixelListeners.add(fn);
    return () => this.pixelListeners.delete(fn);
  }

  /** Points du trait en cours (document) pendant qu'on dessine ; null = fin du trait. */
  subscribeStroke(fn: (p: InputPoint | null, brush: BrushSettings) => void): () => void {
    this.strokeListeners.add(fn);
    return () => this.strokeListeners.delete(fn);
  }

  private emitStroke(p: InputPoint | null): void {
    const b = this.gestureTool === 'eraser' ? this.eraser : this.gestureTool === 'brush' ? this.brush : null;
    if (b) for (const fn of this.strokeListeners) fn(p, b);
  }

  /**
   * Change la taille de la toile (ajout de place sur les bords) : le contenu est décalé de (dx, dy).
   * L'historique est vidé (les anciennes positions ne sont plus valables).
   */
  resizeDocument(width: number, height: number, dx: number, dy: number, scale?: (layer: Layer) => void): void {
    this.finishTransform(false);
    this.finishPolygon(false);
    this.cancelFilter();
    if (this.stroke.active) this.stroke.cancel();
    const anchor = this.view.toScreen({ x: 0, y: 0 });
    if (scale) {
      for (const l of this.doc.layers) scale(l);
      this.doc.width = width;
      this.doc.height = height;
    } else {
      this.doc.resize(width, height, dx, dy);
    }
    this.stroke = new StrokeRenderer(width, height);
    this.live = new LiveEdit(width, height);
    this.selection = new Selection(width, height);
    this.transform = new TransformController(width, height);
    this.liquifyStroke = new LiquifyStroke(width, height);
    this.temp = null;
    this.selPath = null;
    this.history.clear();
    this.history.version++;
    // Le dessin reste au même endroit à l'écran
    this.view.anchor({ x: dx, y: dy }, anchor);
    this.changed();
  }

  /** Mode partagé : la pile de calques n'est pas modifiable localement. */
  get sharedLayers(): boolean {
    return this.ownerId !== null;
  }

  private refuseStructure(): boolean {
    if (!this.sharedLayers) return false;
    this.notice = 'sharedLayers';
    this.changed();
    return true;
  }

  /** Applique des pixels reçus d'un autre joueur sur son calque (hors historique local). */
  applyRemotePixels(layer: Layer, x: number, y: number, img: CanvasImageSource, w: number, h: number): void {
    const ctx = layer.surface.ctx;
    ctx.save();
    ctx.clearRect(x, y, w, h);
    ctx.drawImage(img, x, y);
    ctx.restore();
    this.changed();
  }

  /** Abonnement aux déplacements du pointeur (barre d'état). */
  subscribeHover(fn: () => void): () => void {
    this.hoverListeners.add(fn);
    return () => this.hoverListeners.delete(fn);
  }

  /** Prévient l'interface et redessine (après un changement fait de l'extérieur). */
  notify(): void {
    this.changed();
  }

  /** Change les options d'un outil. */
  configure<K extends 'fill' | 'shape' | 'text' | 'selectOpts' | 'liquifyOpts' | 'gradient' | 'symmetry' | 'grid'>(key: K, patch: Partial<Editor[K]>): void {
    if (key === 'shape') this.finishPolygon(true);
    Object.assign(this[key], patch);
    this.changed();
  }

  // ---------- Affichage ----------

  attach(canvas: HTMLCanvasElement): () => void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    const resize = () => {
      const r = canvas.getBoundingClientRect();
      const prev = { w: this.viewW, h: this.viewH };
      // Au-delà de 2, la différence ne se voit pas mais coûte cher (téléphones à 3×)
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      this.viewW = r.width;
      this.viewH = r.height;
      canvas.width = Math.max(1, Math.round(r.width * this.dpr));
      canvas.height = Math.max(1, Math.round(r.height * this.dpr));
      this.workspace = this.workspaceOverride ?? (getComputedStyle(canvas).getPropertyValue('--workspace').trim() || this.workspace);
      if (!this.fitted && r.width > 0) {
        this.fit();
        this.fitted = true;
      } else {
        // Garde le centre de la vue au même endroit (rotation d'écran, barre d'adresse mobile…)
        this.view.panBy((r.width - prev.w) / 2, (r.height - prev.h) / 2);
      }
      this.viewChanged();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    resize();

    const detachInput = attachInput(canvas, {
      view: this.view,
      viewChanged: () => this.viewChanged(),
      strokeStart: (p, type) => this.pointerDown(p, type),
      strokeMove: (ps) => this.pointerMove(ps),
      strokeEnd: () => this.pointerUp(),
      strokeCancel: () => this.pointerCancel(),
      hover: (p) => this.hover(p),
      undo: () => this.undo(),
      redo: () => this.redo(),
      key: (e) => this.key(e),
      canPick: () => this.tool === 'brush' || this.tool === 'eraser' || this.tool === 'fill',
      pick: (p) => {
        this.pickAt = p;
        if (p) this.pick(this.view.toDoc(p));
        this.requestRender();
      },
      multiTap: (n) => this.runGesture(n === 2 ? this.gestures.tap2 : n === 3 ? this.gestures.tap3 : n === 4 ? this.gestures.tap4 : 'none'),
      longPressPick: () => this.gestures.longPress,
      secondaryButton: () => this.rightClickPaints,
    });

    // Animation des « fourmis » autour de la sélection
    const ants = setInterval(() => {
      if (this.selection.active || this.selectDraft) this.requestRender();
    }, 120);

    return () => {
      clearInterval(ants);
      if (this.cacheTimer) clearTimeout(this.cacheTimer);
      this.cacheTimer = null;
      ro.disconnect();
      detachInput();
      cancelAnimationFrame(this.raf);
      this.raf = 0;
      this.canvas = null;
      this.ctx = null;
    };
  }

  requestRender(): void {
    if (this.raf || !this.ctx) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      this.renderNow();
    });
  }

  private renderNow(): void {
    if (!this.ctx) return;
    this.stroke.flush();
    const size = this.activeBrush?.size ?? (this.tool === 'liquify' ? this.liquifyOpts.size : 0);
    render(this.ctx, this.viewW, this.viewH, this.dpr, this.doc, this.view, {
      workspace: this.workspace,
      cursor: this.hoverAt && size ? { at: this.hoverAt, diameter: size * this.view.zoom } : null,
      overlay: (ctx) => this.drawOverlay(ctx),
      cache: this.layerCache(),
    });
  }

  /**
   * Bords de la vue recouverts par l'interface (px CSS) : barres flottantes du téléphone.
   * « Ajuster » centre alors la toile dans la partie vraiment visible.
   */
  fitInsets = { top: 0, right: 0, bottom: 0, left: 0 };

  fit(): void {
    const { top, right, bottom, left } = this.fitInsets;
    const w = this.viewW - left - right;
    const h = this.viewH - top - bottom;
    // Zone libre trop petite (clavier ouvert, très petit écran) : on ajuste sur toute la vue
    if (w < 120 || h < 120) this.view.fit(this.doc.width, this.doc.height, this.viewW, this.viewH);
    else {
      this.view.fit(this.doc.width, this.doc.height, w, h);
      this.view.panBy(left, top);
    }
    this.viewChanged();
  }

  /** Taille de la zone d'affichage (px CSS). */
  get viewSize(): { width: number; height: number } {
    return { width: this.viewW, height: this.viewH };
  }

  /** Centre la vue sur un point du document (navigateur). */
  centerOn(p: Point): void {
    this.view.anchor(p, { x: this.viewW / 2, y: this.viewH / 2 });
    this.viewChanged();
  }

  /** Position du pointeur dans le document (barre d'état), ou null hors de la toile. */
  get pointerDoc(): Point | null {
    return this.hoverAt ? this.view.toDoc(this.hoverAt) : null;
  }

  /** Couleur de l'espace autour de la toile (suivant le thème). */
  setWorkspaceColor(color: string): void {
    this.workspaceOverride = color;
    this.workspace = color;
    this.requestRender();
  }

  setZoom(zoom: number): void {
    this.view.setZoomAt(zoom, { x: this.viewW / 2, y: this.viewH / 2 });
    this.viewChanged();
  }

  setRotation(radians: number): void {
    this.view.setRotationAt(radians, { x: this.viewW / 2, y: this.viewH / 2 });
    this.viewChanged();
  }

  // ---------- Outils ----------

  /** Réglages du pinceau de l'outil actif (null si l'outil n'est pas un pinceau). */
  get activeBrush(): BrushSettings | null {
    return this.tool === 'brush' ? this.brush : this.tool === 'eraser' ? this.eraser : null;
  }

  setTool(tool: ToolId): void {
    if (tool === this.tool) return;
    this.finishPolygon(true);
    this.finishTransform(true);
    this.textRequest = null;
    this.tool = tool;
    if (tool === 'transform') this.startTransform();
    this.changed();
  }

  /** Remplace les réglages du pinceau (`which` = pinceau ou gomme). */
  setBrush(settings: Partial<BrushSettings>, which: 'brush' | 'eraser' = 'brush'): void {
    Object.assign(which === 'eraser' ? this.eraser : this.brush, settings);
    this.changed();
  }

  setColor(color: string): void {
    this.color = color;
    this.changed();
  }

  /** Vérifie que le calque actif accepte le dessin ; sinon affiche un message. */
  private editableLayer(): Layer | null {
    const layer = this.doc.active;
    const notice: Notice =
      this.ownerId && layer.owner !== this.ownerId ? 'notYourLayer' : layer.locked ? 'layerLocked' : !this.doc.shown(layer) ? 'layerHidden' : null;
    if (notice !== this.notice) {
      this.notice = notice;
      this.changed();
    }
    return notice ? null : layer;
  }

  /** Outil du geste en cours : celui choisi, ou la gomme si le bouton du stylet est enfoncé. */
  private gestureTool: ToolId = 'brush';

  private pointerDown(screen: InputPoint, pointerType: string): boolean {
    const p = this.toDocPoint(screen);
    const tool: ToolId = screen.erase ? 'eraser' : this.tool;
    this.gestureTool = tool;
    this.gestureColor = screen.secondary ? this.secondaryColor : this.color;
    this.gestureColor2 = screen.secondary ? this.color : this.secondaryColor;
    switch (tool) {
      case 'brush':
      case 'eraser': {
        const settings = tool === 'eraser' ? this.eraser : this.brush;
        // Tampon de duplication : Ctrl+clic (ou le bouton « Choisir la source ») désigne la zone à recopier
        if (settings.mode === 'clone' && (screen.ctrl || this.clonePick)) {
          this.setCloneSource(p);
          return false;
        }
        if (settings.mode === 'clone' && !this.cloneSource) {
          this.notice = 'cloneNoSource';
          this.changed();
          return false;
        }
        const layer = this.editableLayer();
        if (!layer) return false;
        if (settings.mode === 'clone') this.cloneOffset ??= { x: this.cloneSource!.x - p.x, y: this.cloneSource!.y - p.y };
        this.stroke.symmetry = { ...this.symmetry };
        this.stroke.secondary = this.secondaryColor;
        this.stroke.zoom = this.view.zoom;
        this.stroke.cloneOffset = this.cloneOffset;
        const color = this.gestureColor;
        // Maj+clic : ligne droite depuis la fin du trait précédent
        const from = screen.shift && this.lastStrokeEnd && settings.mode !== 'clone' ? { ...this.lastStrokeEnd, pressure: p.pressure, t: p.t } : null;
        this.stroke.begin(layer, settings, color, from ?? p, pointerType !== 'pen', this.selection.canvas);
        if (from) {
          this.emitStroke(from);
          this.stroke.add([p]);
        }
        this.emitStroke(p);
        this.lastBrushPoint = p;
        // Aérographe : la peinture continue de sortir quand le pinceau reste immobile
        clearInterval(this.airTimer);
        if (settings.airbrush > 0) {
          this.airTimer = setInterval(() => {
            this.stroke.hold();
            this.requestRender();
          }, Math.max(16, 1000 / settings.airbrush));
        }
        this.requestRender();
        return true;
      }
      case 'eyedropper':
        this.pick(p);
        return true;
      case 'gradient': {
        const layer = this.editableLayer();
        if (!layer) return false;
        this.live.begin(layer);
        this.gradLine = { a: p, b: p };
        return true;
      }
      case 'fill': {
        const layer = this.editableLayer();
        if (layer) this.floodFill(layer, p);
        return false;
      }
      case 'shape': {
        const layer = this.editableLayer();
        if (!layer) return false;
        if (this.shape.kind === 'polygon') {
          if (!this.poly.length) {
            this.live.begin(layer);
            this.poly = [p];
          }
          this.polyFloat = this.constrainPoly(p, screen.shift);
          this.drawPolygon(false);
        } else if (this.curve) {
          this.bendCurve(p);
        } else {
          this.live.begin(layer);
          this.shapeStart = p;
          this.drawShapePreview(p, false);
        }
        return true;
      }
      case 'text': {
        if (!this.editableLayer()) return false;
        this.textRequest = p;
        this.changed();
        return false;
      }
      case 'select': {
        const mode: SelectMode = screen.shift ? 'add' : screen.alt ? 'subtract' : this.selectOpts.mode;
        if (this.selectOpts.kind === 'wand') {
          this.magicWand(p, mode);
          return false;
        }
        this.selectDraft = { mode, points: [p, p] };
        this.requestRender();
        return true;
      }
      case 'transform': {
        if (!this.transform.active && !this.startTransform()) return false;
        this.transform.pointerDown(p, screen, this.view);
        return true;
      }
      case 'liquify': {
        const layer = this.editableLayer();
        if (!layer) return false;
        this.liquifyStroke.begin(layer, this.liquifyOpts, p, this.selection.canvas);
        this.requestRender();
        return true;
      }
    }
  }

  private pointerMove(points: InputPoint[]): void {
    const last = points[points.length - 1];
    switch (this.gestureTool) {
      case 'brush':
      case 'eraser':
        {
          const pts = points.map((p) => this.toDocPoint(p));
          this.stroke.add(pts);
          for (const p of pts) this.emitStroke(p);
          this.lastBrushPoint = pts[pts.length - 1] ?? this.lastBrushPoint;
        }
        this.requestRender();
        break;
      case 'eyedropper':
        this.pick(this.toDocPoint(last));
        break;
      case 'gradient':
        this.drawGradient(this.toDocPoint(last), !!last.shift);
        break;
      case 'shape':
        if (this.shape.kind === 'polygon') {
          this.polyFloat = this.constrainPoly(this.toDocPoint(last), last.shift);
          this.drawPolygon(false);
        } else if (this.curve) {
          this.bendCurve(this.toDocPoint(last));
        } else {
          this.drawShapePreview(this.toDocPoint(last), !!last.shift);
        }
        break;
      case 'select':
        if (this.selectDraft) {
          const pts = this.selectDraft.points;
          for (const q of points) {
            const d = this.toDocPoint(q);
            if (this.selectOpts.kind === 'lasso' || this.selectOpts.kind === 'smart') pts.push(d);
            else pts[1] = d;
          }
          this.requestRender();
        }
        break;
      case 'transform':
        this.transform.pointerMove(this.toDocPoint(last), !!last.shift);
        this.requestRender();
        break;
      case 'liquify':
        for (const q of points) this.liquifyStroke.move(this.toDocPoint(q));
        this.requestRender();
        break;
    }
  }

  private pointerUp(): void {
    switch (this.gestureTool) {
      case 'brush':
      case 'eraser': {
        clearInterval(this.airTimer);
        const cmd = this.stroke.end();
        this.emitStroke(null);
        this.lastStrokeEnd = this.lastBrushPoint;
        if (cmd) this.history.push(cmd);
        this.changed();
        break;
      }
      case 'shape':
        if (this.shape.kind === 'polygon') this.polygonVertex();
        else if (this.curve) {
          if (this.curve.stage === 1) this.curve.stage = 2;
          else this.finishCurve(true);
        } else if (this.shapeStart && this.shapeEnd) {
          const [a, b] = [this.shapeStart, this.shapeEnd];
          this.shapeStart = this.shapeEnd = null;
          if (this.shape.kind === 'curve') {
            // Ligne posée : il reste à la courber (ou Entrée pour la garder droite)
            if (this.view.zoom * Math.hypot(b.x - a.x, b.y - a.y) < 3) this.live.cancel();
            else {
              this.curve = { a, b, c1: a, c2: b, stage: 1, color: this.gestureColor, color2: this.gestureColor2 };
              this.notice = 'curveBend';
            }
            this.changed();
          } else this.commitShape([a, b]);
        }
        break;
      case 'select':
        this.finishSelectDraft();
        break;
      case 'transform':
        this.transform.pointerUp();
        break;
      case 'liquify':
        this.pushCommand(this.liquifyStroke.end());
        break;
      case 'gradient':
        this.gradLine = null;
        this.pushCommand(this.live.commit('fill'));
        break;
    }
  }

  private pointerCancel(): void {
    clearInterval(this.airTimer);
    if (this.stroke.active) {
      this.stroke.cancel();
      this.emitStroke(null);
    }
    if (this.liquifyStroke.active) this.liquifyStroke.cancel();
    if (this.gradLine) {
      this.gradLine = null;
      this.live.cancel();
    }
    this.selectDraft = null;
    this.transform.pointerUp();
    if (this.tool === 'shape' && this.shape.kind !== 'polygon' && this.shapeStart) {
      this.shapeStart = this.shapeEnd = null;
      this.live.cancel();
    }
    this.changed();
  }

  /**
   * Pointe de pinceau faite à partir du dessin : la sélection, sinon tout le contenu du calque actif.
   * Renvoie l'image de la pointe (data URL), ou null si la zone est vide.
   */
  tipFromLayer(): string | null {
    const layer = this.doc.active;
    const r = this.selection.bounds ?? contentBounds(layer, this.doc.width, this.doc.height);
    if (!r) return null;
    let src: HTMLCanvasElement = layer.surface.canvas;
    if (this.selection.canvas) {
      // Seulement ce qui est dans la sélection
      const tmp = createSurface(r.w, r.h);
      tmp.ctx.drawImage(layer.surface.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      tmp.ctx.globalCompositeOperation = 'destination-in';
      tmp.ctx.drawImage(this.selection.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      return tipFromImage(tmp.canvas, r.w, r.h);
    }
    const tmp = createSurface(r.w, r.h);
    tmp.ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    src = tmp.canvas;
    return tipFromImage(src, r.w, r.h);
  }

  /** Tampon de duplication : la prochaine touche sur la toile choisit la zone à recopier. */
  armCloneSource(): void {
    this.clonePick = true;
    this.notice = 'clonePick';
    this.changed();
  }

  private setCloneSource(p: Point): void {
    this.cloneSource = { x: p.x, y: p.y };
    this.cloneOffset = null;
    this.clonePick = false;
    if (this.notice === 'clonePick' || this.notice === 'cloneNoSource') this.notice = null;
    this.changed();
    this.requestRender();
  }

  private hover(p: Point | null): void {
    this.hoverAt = p;
    for (const fn of this.hoverListeners) fn();
    if (p && this.tool === 'shape' && this.shape.kind === 'polygon' && this.poly.length) {
      this.polyFloat = this.view.toDoc(p);
      this.drawPolygon(false);
    }
    this.requestRender();
  }

  /** Tape à plusieurs doigts : action choisie dans les préférences. */
  runGesture(a: GestureAction): void {
    if (a === 'undo') this.undo();
    else if (a === 'redo') this.redo();
    else if (a === 'hideUi') this.uiAction?.('hideUi');
  }

  private key(e: KeyboardEvent): boolean {
    const mod = e.ctrlKey || e.metaKey;
    const k = e.key.toLowerCase();
    if (e.key === 'Escape' && this.filter) {
      // Échap annule le filtre en cours d'aperçu (comme le bouton « Annuler »)
      this.cancelFilter();
      return true;
    }
    if (e.key === 'Enter' || e.key === 'Escape') {
      if (this.poly.length) this.finishPolygon(e.key === 'Enter');
      else if (this.curve) this.finishCurve(e.key === 'Enter');
      else if (this.transform.active) this.finishTransform(e.key === 'Enter');
      else return false;
      return true;
    }
    if (mod && k === 'a' && !e.shiftKey) this.selectAll();
    else if (mod && (k === 'd' || (k === 'a' && e.shiftKey))) this.deselect();
    else if (mod && k === 'i' && e.shiftKey) this.invertSelection();
    else if (mod && k === 'c') this.copy();
    else if (mod && k === 'x') this.cut();
    else if (mod && k === 't') this.setTool('transform');
    else if (!mod && (e.key === 'Delete' || e.key === 'Backspace')) this.deleteSelection();
    else return false;
    return true;
  }

  private toDocPoint(p: InputPoint): InputPoint {
    const d: InputPoint = { ...this.view.toDoc(p), pressure: p.pressure, shift: p.shift, ctrl: p.ctrl, secondary: p.secondary, t: p.t };
    if (p.tilt !== undefined) {
      // Direction du stylet ramenée dans le repère du document (vue pivotée ou retournée)
      const a = (p.azimuth ?? 0) - this.view.rotation;
      d.tilt = p.tilt;
      d.azimuth = this.view.flipped ? Math.PI - a : a;
    }
    return d;
  }

  private pushCommand(cmd: Command | null): void {
    if (cmd) this.history.push(cmd);
    this.changed();
  }

  // --- Pipette ---

  /** Couleur visible (tous les calques + fond) au point du document, ou null si transparent. */
  colorAt(p: Point): string | null {
    const x = Math.floor(p.x);
    const y = Math.floor(p.y);
    if (x < 0 || y < 0 || x >= this.doc.width || y >= this.doc.height) return null;
    this.pixel ??= createSurface(1, 1);
    const ctx = this.pixel.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, 1, 1);
    ctx.setTransform(1, 0, 0, 1, -x, -y);
    renderComposite(ctx, this.doc, true);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return d[3] === 0 ? null : rgbToHex(d[0], d[1], d[2]);
  }

  private pick(p: Point): void {
    const c = this.colorAt(p);
    if (c && c !== this.color) this.setColor(c);
  }

  // --- Remplissage ---

  private floodFill(layer: Layer, p: Point): void {
    const { width: w, height: h } = this.doc;
    let src: ImageData;
    if (this.fill.source === 'canvas') {
      this.temp ??= createSurface(w, h);
      this.temp.ctx.clearRect(0, 0, w, h);
      renderComposite(this.temp.ctx, this.doc, false);
      src = this.temp.ctx.getImageData(0, 0, w, h);
    } else {
      src = layer.surface.ctx.getImageData(0, 0, w, h);
    }
    if (!this.selection.isSelected(p.x, p.y)) return;
    let mask = floodMask(src.data, w, h, p.x, p.y, this.fill.tolerance);
    if (!mask) return;
    if (this.fill.expand > 0) mask = dilate(mask, w, h, this.fill.expand);
    const sel = this.selection.mask;
    if (sel) for (let i = 0; i < mask.length; i++) mask[i] &= sel[i];
    const r = maskBounds(mask, w, h);
    if (!r) return;

    const patch = createSurface(r.w, r.h);
    const img = patch.ctx.createImageData(r.w, r.h);
    const [cr, cg, cb] = hexToRgb(this.gestureColor);
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        if (!mask[(r.y + y) * w + r.x + x]) continue;
        const i = (y * r.w + x) * 4;
        img.data[i] = cr;
        img.data[i + 1] = cg;
        img.data[i + 2] = cb;
        img.data[i + 3] = 255;
      }
    }
    patch.ctx.putImageData(img, 0, 0);
    const ctx = layer.surface.ctx;
    const before = ctx.getImageData(r.x, r.y, r.w, r.h);
    ctx.save();
    ctx.globalAlpha = this.fill.opacity;
    ctx.drawImage(patch.canvas, r.x, r.y);
    ctx.restore();
    const after = ctx.getImageData(r.x, r.y, r.w, r.h);
    this.pushCommand(new PixelPatch('fill', layer, r, before, after));
  }

  // --- Dégradé ---

  private drawGradient(to: Point, shift: boolean): void {
    const g = this.gradLine;
    if (!g) return;
    let b = to;
    if (shift) {
      // Maj : angle par pas de 15°
      const ang = Math.round(Math.atan2(to.y - g.a.y, to.x - g.a.x) / (Math.PI / 12)) * (Math.PI / 12);
      const len = Math.hypot(to.x - g.a.x, to.y - g.a.y);
      b = { x: g.a.x + Math.cos(ang) * len, y: g.a.y + Math.sin(ang) * len };
    }
    g.b = b;
    const { width: w, height: h } = this.doc;
    const r = this.selection.bounds ?? { x: 0, y: 0, w, h };
    const len = Math.hypot(b.x - g.a.x, b.y - g.a.y);
    if (len < 1) {
      this.live.update(null, () => {});
      this.requestRender();
      return;
    }
    const from = this.color;
    const toColor = this.gradient.toTransparent ? null : this.secondaryColor;
    const opts = this.gradient;
    this.live.update(r, (ctx) => {
      const grad = opts.kind === 'radial'
        ? ctx.createRadialGradient(g.a.x, g.a.y, 0, g.a.x, g.a.y, len)
        : ctx.createLinearGradient(g.a.x, g.a.y, b.x, b.y);
      const [cr, cg, cb] = hexToRgb(from);
      grad.addColorStop(0, from);
      grad.addColorStop(1, toColor ?? `rgba(${cr},${cg},${cb},0)`);
      ctx.globalAlpha = opts.opacity;
      ctx.fillStyle = grad;
      ctx.fillRect(r.x, r.y, r.w, r.h);
    }, this.selection.canvas);
    this.requestRender();
  }

  // --- Formes ---

  private drawShapePreview(to: Point, shift: boolean): void {
    if (!this.shapeStart) return;
    const a = this.shapeStart;
    const b = shift ? constrain(this.shape.kind, a, to) : to;
    this.shapeEnd = b;
    this.previewShape([a, b], true, this.gestureColor, this.gestureColor2);
  }

  private previewShape(points: Point[], closed: boolean, color: string, color2: string): void {
    const opts = this.shape;
    this.live.update(
      shapeBounds(shapeHull(opts.kind, points), opts.width),
      (ctx) => drawShape(ctx, opts, points, color, closed, color2),
      this.selection.canvas,
    );
    this.requestRender();
  }

  /** Courbe : la touche tire la ligne (1re fois : les deux poignées, 2e fois : la seconde). */
  private bendCurve(p: Point): void {
    const c = this.curve;
    if (!c) return;
    if (c.stage === 1) c.c1 = c.c2 = p;
    else c.c2 = p;
    this.previewShape([c.a, c.b, c.c1, c.c2], true, c.color, c.color2);
  }

  /** Termine la courbe (commit = l'enregistrer, sinon l'abandonner). */
  finishCurve(commit: boolean): void {
    const c = this.curve;
    if (!c) return;
    this.curve = null;
    if (this.notice === 'curveBend') this.notice = null;
    if (commit) {
      this.gestureColor = c.color;
      this.gestureColor2 = c.color2;
      this.commitShape([c.a, c.b, c.c1, c.c2]);
    } else {
      this.live.cancel();
      this.changed();
    }
  }

  /**
   * Enregistre la forme en cours d'aperçu. Contour ou fond « texturés » (crayon gras, huile… ou le pinceau
   * actuel) : ils sont repeints avec ce pinceau, le fond en hachures limitées à la forme. Une seule étape d'annulation.
   */
  private commitShape(points: Point[], closed = true): void {
    const opts = this.shape;
    const parts = shapeParts(opts, closed);
    const outlineBrush = parts.outline ? this.shapeBrush(opts.outlineBrush, opts.width) : null;
    const fillBrush = parts.fill ? this.shapeBrush(opts.fillBrush, null) : null;
    if (!outlineBrush && !fillBrush) {
      this.pushCommand(this.live.commit('shape'));
      return;
    }
    const layer = this.live.layerInUse ?? this.doc.active;
    const paths = shapePaths(opts.kind, points, closed);
    const fillColor = parts.fill === 'color2' ? this.gestureColor2 : this.gestureColor;
    const bounds = shapeBounds(shapeHull(opts.kind, points), opts.width);
    const cmds: Command[] = [];
    const add = (c: Command | null) => c && cmds.push(c);
    const solid = (fill: string | null, stroke: string | null) => {
      this.live.begin(layer);
      this.live.update(bounds, (ctx) => paintPaths(ctx, paths, fill, stroke, opts.width), this.selection.canvas);
      add(this.live.commit('shape'));
    };
    this.live.cancel();
    this.stroke.symmetry = { x: false, y: false, radial: 1 };
    this.stroke.secondary = this.secondaryColor;
    this.stroke.zoom = this.view.zoom;
    this.stroke.cloneOffset = null;
    // Le fond d'abord, le contour par-dessus
    if (parts.fill) {
      if (fillBrush) add(this.hatchFill(layer, paths, fillBrush, fillColor));
      else solid(fillColor, null);
    }
    if (parts.outline) {
      if (outlineBrush) {
        for (const path of paths) {
          const pts = (path.closed ? [...path.pts, path.pts[0]] : path.pts).map((q) => ({ x: q.x, y: q.y, pressure: 1 }));
          this.stroke.begin(layer, outlineBrush, this.gestureColor, pts[0], false, this.selection.canvas);
          this.stroke.add(pts.slice(1));
          add(this.stroke.end());
        }
      } else solid(null, this.gestureColor);
    }
    this.pushCommand(cmds.length > 1 ? new CompoundCommand('shape', cmds) : (cmds[0] ?? null));
  }

  /** Réglages du pinceau d'une texture de forme ('' : aucune). `size` : épaisseur imposée. */
  private shapeBrush(id: string | undefined, size: number | null): BrushSettings | null {
    if (!id) return null;
    const base = id === 'current' ? this.brush : getPreset(id)?.settings;
    if (!base || base.mode === 'clone') return null;
    return {
      ...BASE_BRUSH,
      ...base,
      ...(size ? { size } : {}),
      // Une forme se trace d'un coup : pas d'affinement, d'aérographe, de lissage ni de peinture qui s'épuise
      taperPen: false,
      airbrush: 0,
      smoothing: 0,
      stabilizer: 'smooth',
      fade: 0,
    };
  }

  /** Fond hachuré au pinceau : un trait aller-retour en diagonale, gardé dans la forme (et la sélection). */
  private hatchFill(layer: Layer, paths: ShapePath[], settings: BrushSettings, color: string): Command | null {
    const pts = paths.flatMap((p) => p.pts);
    const box = shapeBounds(pts, 0);
    const size = Math.max(settings.size, Math.hypot(box.w, box.h) / 40);
    const mask = (this.shapeMask ??= createSurface(this.doc.width, this.doc.height));
    if (mask.canvas.width !== this.doc.width || mask.canvas.height !== this.doc.height) {
      mask.canvas.width = this.doc.width;
      mask.canvas.height = this.doc.height;
    }
    mask.ctx.clearRect(0, 0, this.doc.width, this.doc.height);
    paintPaths(mask.ctx, paths, '#000', null, 0);
    if (this.selection.canvas) {
      mask.ctx.globalCompositeOperation = 'destination-in';
      mask.ctx.drawImage(this.selection.canvas, 0, 0);
      mask.ctx.globalCompositeOperation = 'source-over';
    }
    const hatch = hatchPath({ x: box.x - size / 2, y: box.y - size / 2, w: box.w + size, h: box.h + size }, size * 0.5).map((q) => ({ ...q, pressure: 1 }));
    if (hatch.length < 2) return null;
    this.stroke.begin(layer, { ...settings, size }, color, hatch[0], false, mask.canvas);
    this.stroke.add(hatch.slice(1));
    return this.stroke.end();
  }

  private constrainPoly(p: Point, shift?: boolean): Point {
    const last = this.poly[this.poly.length - 1];
    return shift && last ? constrain('polygon', last, p) : p;
  }

  private drawPolygon(closed: boolean): void {
    const pts = this.polyFloat && !closed ? [...this.poly, this.polyFloat] : this.poly;
    if (pts.length < 2) {
      this.live.update(null, () => {});
    } else {
      this.previewShape(pts, closed, this.gestureColor, this.gestureColor2);
      return;
    }
    this.requestRender();
  }

  /** Doigt / clic relâché : fixe un sommet ; ferme si on revient au premier point ou double-clic. */
  private polygonVertex(): void {
    const p = this.polyFloat;
    if (!p) return;
    const now = performance.now();
    const screenDist = (a: Point, b: Point) => {
      const sa = this.view.toScreen(a);
      const sb = this.view.toScreen(b);
      return Math.hypot(sa.x - sb.x, sa.y - sb.y);
    };
    const last = this.poly[this.poly.length - 1];
    const doubleClick = now - this.lastPolyUp < 350 && screenDist(p, last) < CLOSE_DIST;
    this.lastPolyUp = now;
    if (this.poly.length >= 3 && (screenDist(p, this.poly[0]) < CLOSE_DIST || doubleClick)) {
      this.finishPolygon(true);
      return;
    }
    if (this.poly.length === 1 && screenDist(p, last) < 2) return; // simple appui sur le premier point
    if (!doubleClick) this.poly.push(p);
    this.drawPolygon(false);
  }

  /** Termine le polygone (commit = l'enregistrer, sinon l'abandonner). */
  finishPolygon(commit: boolean): void {
    this.finishCurve(commit);
    if (!this.poly.length) return;
    this.polyFloat = null;
    if (commit && this.poly.length >= 2) {
      const closed = this.poly.length >= 3;
      this.drawPolygon(closed);
      this.commitShape(this.poly, closed);
    } else {
      this.live.cancel();
      this.changed();
    }
    this.poly = [];
  }

  // --- Texte ---

  /** Écrit le texte à la position demandée (textRequest), en une étape annulable. */
  commitText(text: string): void {
    const at = this.textRequest;
    this.textRequest = null;
    const layer = this.doc.active;
    if (!at || !text.trim() || layer.locked) {
      this.changed();
      return;
    }
    const size = measureText(layer.surface.ctx, text, this.text);
    this.live.begin(layer);
    this.live.update({ x: at.x - 2, y: at.y - 2, w: size.w + 4 + this.text.size * 0.3, h: size.h + 4 }, (ctx) =>
      drawText(ctx, text, at.x, at.y, this.text, this.color),
      this.selection.canvas,
    );
    this.pushCommand(this.live.commit('text'));
  }

  cancelText(): void {
    this.textRequest = null;
    this.changed();
  }


  // --- Sélection ---

  /** Remplace la sélection (étape annulable). */
  setSelection(mask: Uint8Array | null): void {
    this.finishTransform(true);
    const before = this.selection.copyMask();
    this.selection.set(mask);
    this.pushCommand(new SelectionChange(this.selection, before, this.selection.copyMask()));
  }

  selectAll(): void {
    this.setSelection(new Uint8Array(this.doc.width * this.doc.height).fill(1));
  }

  deselect(): void {
    if (this.selection.active) this.setSelection(null);
  }

  invertSelection(): void {
    const n = this.doc.width * this.doc.height;
    const cur = this.selection.mask;
    const inv = new Uint8Array(n);
    for (let i = 0; i < n; i++) inv[i] = cur ? cur[i] ^ 1 : 0;
    this.setSelection(inv);
  }

  private finishSelectDraft(): void {
    const d = this.selectDraft;
    this.selectDraft = null;
    if (!d) return;
    const { width: w, height: h } = this.doc;
    const [a, b] = d.points;
    let mask: Uint8Array | null = null;
    if (this.selectOpts.kind === 'lasso') {
      if (d.points.length > 3) mask = polygonMask(d.points, w, h);
    } else if (this.selectOpts.kind === 'smart') {
      if (d.points.length > 3) {
        mask = this.smartLasso(polygonMask(d.points, w, h));
        if (!mask) {
          this.notice = 'smartEmpty';
          this.changed();
          return;
        }
      }
    } else if (Math.abs(b.x - a.x) >= 1 && Math.abs(b.y - a.y) >= 1) {
      mask = rasterMask(w, h, (ctx) => {
        ctx.beginPath();
        if (this.selectOpts.kind === 'ellipse') {
          ctx.ellipse((a.x + b.x) / 2, (a.y + b.y) / 2, Math.abs(b.x - a.x) / 2, Math.abs(b.y - a.y) / 2, 0, 0, Math.PI * 2);
        } else {
          ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
        }
        ctx.fill();
      });
    }
    if (!mask) {
      // Simple clic : désélectionne (en mode « remplacer »)
      if (d.mode === 'replace') this.deselect();
      else this.changed();
      return;
    }
    this.setSelection(combineMasks(this.selection.mask, mask, d.mode));
  }

  /** Lasso dessin : dans le lasso, seulement les traits et ce qu'ils enferment (voir smartLasso.ts). */
  private smartLasso(lasso: Uint8Array): Uint8Array | null {
    // Tout le dessin visible (les traits sont souvent sur un autre calque que la couleur)
    const { width: w, height: h } = this.doc;
    this.temp ??= createSurface(w, h);
    this.temp.ctx.clearRect(0, 0, w, h);
    renderComposite(this.temp.ctx, this.doc, false);
    const data = this.temp.ctx.getImageData(0, 0, w, h);
    const mask = smartLassoMask(data.data, w, h, lasso, gapForSensitivity(this.selectOpts.sensitivity, w, h));
    if (!mask) return null;
    // +1 px : couvre le bord adouci des traits, sans sortir du lasso
    const grown = dilate(mask, w, h, 1);
    for (let i = 0; i < grown.length; i++) grown[i] &= lasso[i];
    return grown;
  }

  private magicWand(p: Point, mode: SelectMode): void {
    const { width: w, height: h } = this.doc;
    let data: ImageData;
    if (this.selectOpts.source === 'canvas') {
      this.temp ??= createSurface(w, h);
      this.temp.ctx.clearRect(0, 0, w, h);
      renderComposite(this.temp.ctx, this.doc, false);
      data = this.temp.ctx.getImageData(0, 0, w, h);
    } else {
      data = this.doc.active.surface.ctx.getImageData(0, 0, w, h);
    }
    const mask = floodMask(data.data, w, h, p.x, p.y, this.selectOpts.tolerance);
    // +1 px : inclut le bord anticrénelé (sinon un liseré reste en place quand on déplace)
    if (mask) this.setSelection(combineMasks(this.selection.mask, dilate(mask, w, h, 1), mode));
  }

  /** Efface le contenu sélectionné (ou tout le calque) du calque actif. */
  deleteSelection(): void {
    const layer = this.editableLayer();
    if (!layer) return;
    const { width: w, height: h } = this.doc;
    const r = this.selection.bounds ?? { x: 0, y: 0, w, h };
    const ctx = layer.surface.ctx;
    const before = ctx.getImageData(r.x, r.y, r.w, r.h);
    if (this.selection.canvas) {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(this.selection.canvas, 0, 0);
      ctx.restore();
    } else {
      ctx.clearRect(r.x, r.y, r.w, r.h);
    }
    this.pushCommand(new PixelPatch('delete', layer, r, before, ctx.getImageData(r.x, r.y, r.w, r.h)));
  }

  /** Remplit la sélection (ou tout le calque) avec la couleur actuelle. */
  fillSelection(): void {
    const layer = this.editableLayer();
    if (!layer) return;
    const { width: w, height: h } = this.doc;
    const r = this.selection.bounds ?? { x: 0, y: 0, w, h };
    const ctx = layer.surface.ctx;
    const before = ctx.getImageData(r.x, r.y, r.w, r.h);
    const tmp = createSurface(r.w, r.h);
    tmp.ctx.fillStyle = this.color;
    tmp.ctx.fillRect(0, 0, r.w, r.h);
    if (this.selection.canvas) {
      tmp.ctx.globalCompositeOperation = 'destination-in';
      tmp.ctx.drawImage(this.selection.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    }
    ctx.drawImage(tmp.canvas, r.x, r.y);
    this.pushCommand(new PixelPatch('fill', layer, r, before, ctx.getImageData(r.x, r.y, r.w, r.h)));
  }

  // --- Presse-papiers (interne) ---

  get hasClipboard(): boolean {
    return this.clipboard !== null;
  }

  copy(): boolean {
    this.finishTransform(true);
    const layer = this.doc.active;
    const r = this.selection.bounds ?? contentBounds(layer, this.doc.width, this.doc.height);
    if (!r) return false;
    const s = createSurface(r.w, r.h);
    s.ctx.drawImage(layer.surface.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    if (this.selection.canvas) {
      s.ctx.globalCompositeOperation = 'destination-in';
      s.ctx.drawImage(this.selection.canvas, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
    }
    this.clipboard = { surface: s, x: r.x, y: r.y };
    this.changed();
    return true;
  }

  cut(): void {
    if (this.copy()) this.deleteSelection();
  }

  /** Colle dans un nouveau calque, à la même position, prêt à être déplacé. */
  paste(): void {
    const c = this.clipboard;
    if (!c) return;
    this.placeOnNewLayer(c.surface.canvas, c.x, c.y);
  }

  /** Importe une image dans un nouveau calque (réduite si plus grande que le document), puis la transforme. */
  importImage(img: CanvasImageSource, width: number, height: number): void {
    const { width: w, height: h } = this.doc;
    const k = Math.min(1, w / width, h / height);
    const s = createSurface(Math.max(1, Math.round(width * k)), Math.max(1, Math.round(height * k)));
    s.ctx.imageSmoothingQuality = 'high';
    s.ctx.drawImage(img, 0, 0, s.canvas.width, s.canvas.height);
    this.placeOnNewLayer(s.canvas, Math.round((w - s.canvas.width) / 2), Math.round((h - s.canvas.height) / 2));
  }

  private placeOnNewLayer(src: HTMLCanvasElement, x: number, y: number): void {
    this.finishTransform(true);
    this.finishPolygon(true);
    if (this.selection.active) this.setSelection(null);
    if (this.sharedLayers) {
      // Toile partagée : pas de nouveau calque, l'image arrive sur son propre calque, sélectionnée pour être placée.
      const own = this.doc.layers.find((l) => l.owner === this.ownerId);
      if (!own) return;
      this.doc.activeId = own.id;
      const mask = rasterMask(this.doc.width, this.doc.height, (ctx) => ctx.drawImage(src, x, y));
      const before = own.surface.ctx.getImageData(0, 0, this.doc.width, this.doc.height);
      own.surface.ctx.drawImage(src, x, y);
      const after = own.surface.ctx.getImageData(0, 0, this.doc.width, this.doc.height);
      this.pushCommand(new PixelPatch('paste', own, { x: 0, y: 0, w: this.doc.width, h: this.doc.height }, before, after));
      this.selection.set(mask);
    } else {
      const layer = this.addLayer();
      layer.surface.ctx.drawImage(src, x, y);
    }
    this.tool = 'transform';
    this.startTransform();
    this.changed();
  }

  // --- Déplacer / transformer ---

  private startTransform(): boolean {
    if (this.transform.active) return true;
    const layer = this.editableLayer();
    if (!layer) return false;
    const ok = this.transform.begin(layer, this.selection);
    if (!ok) this.notice = 'transformEmpty';
    this.changed();
    return ok;
  }

  /** Valide (commit) ou annule la transformation en cours. */
  finishTransform(commit: boolean): void {
    if (!this.transform.active) return;
    if (commit) this.pushCommand(this.transform.commit(this.selection));
    else {
      this.transform.cancel();
      this.changed();
    }
  }

  // --- Filtres et effets ---

  get filterSession(): FilterSession | null {
    return this.filter ? { kind: this.filter.kind, params: { ...this.filter.params } } : null;
  }

  /** Ouvre un filtre avec aperçu en direct sur le calque actif (dans la sélection). */
  beginFilter(kind: FilterKind): boolean {
    this.cancelFilter();
    this.finishTransform(true);
    const layer = this.editableLayer();
    if (!layer) return false;
    const { width: w, height: h } = this.doc;
    const rect = this.selection.bounds ?? { x: 0, y: 0, w, h };
    const ctx = layer.surface.ctx;
    this.filter = {
      kind,
      params: defaultParams(kind),
      layer,
      rect,
      orig: ctx.getImageData(rect.x, rect.y, rect.w, rect.h),
      out: ctx.createImageData(rect.w, rect.h),
      pending: false,
    };
    this.computeFilter();
    return true;
  }

  setFilterParams(params: Record<string, number>): void {
    const f = this.filter;
    if (!f) return;
    f.params = { ...f.params, ...params };
    if (f.pending) return;
    f.pending = true;
    requestAnimationFrame(() => this.computeFilter());
  }

  private computeFilter(): void {
    const f = this.filter;
    if (!f) return;
    f.pending = false;
    const { rect: r, orig, out } = f;
    runFilter(f.kind, orig.data, out.data, r.w, r.h, f.params);
    const sel = this.selection.mask;
    if (sel) {
      const W = this.doc.width;
      for (let y = 0; y < r.h; y++) {
        for (let x = 0; x < r.w; x++) {
          if (sel[(r.y + y) * W + r.x + x]) continue;
          const i = (y * r.w + x) * 4;
          out.data[i] = orig.data[i];
          out.data[i + 1] = orig.data[i + 1];
          out.data[i + 2] = orig.data[i + 2];
          out.data[i + 3] = orig.data[i + 3];
        }
      }
    }
    f.layer.surface.ctx.putImageData(out, r.x, r.y);
    this.changed();
  }

  applyFilter(): void {
    const f = this.filter;
    if (!f) return;
    if (f.pending) this.computeFilter();
    this.filter = null;
    const r = f.rect;
    this.pushCommand(new PixelPatch('filter', f.layer, r, f.orig, f.layer.surface.ctx.getImageData(r.x, r.y, r.w, r.h)));
  }

  cancelFilter(): void {
    const f = this.filter;
    if (!f) return;
    this.filter = null;
    f.layer.surface.ctx.putImageData(f.orig, f.rect.x, f.rect.y);
    this.changed();
  }

  // --- Projet ---

  /** Remplace le contenu par un projet enregistré (même taille de document). */
  async loadProject(data: ProjectData): Promise<void> {
    await loadProject(this.doc, data);
    this.history.clear();
    this.selection.set(null);
    this.changed();
  }

  // --- Affichage par-dessus la toile ---

  private drawOverlay(ctx: CanvasRenderingContext2D): void {
    const z = this.view.zoom;
    const [a, b, c, d, e, f] = this.view.matrix();
    ctx.save();
    ctx.transform(a, b, c, d, e, f);
    // « Fourmis » : trait sombre continu + tirets blancs qui défilent (visible sur tout fond)
    const ants = (path: Path2D) => {
      const dash = 4 / z;
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(0,0,0,0.85)';
      ctx.stroke(path);
      ctx.setLineDash([dash, dash]);
      ctx.lineDashOffset = ((performance.now() / 60) % 8) / z;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke(path);
    };
    // Grille (seulement si les cases restent lisibles à l'écran)
    if (this.grid.on && this.grid.size * z >= 6) {
      const { width: dw, height: dh } = this.doc;
      const step = this.grid.size;
      const path = new Path2D();
      for (let x = step; x < dw; x += step) {
        path.moveTo(x, 0);
        path.lineTo(x, dh);
      }
      for (let y = step; y < dh; y += step) {
        path.moveTo(0, y);
        path.lineTo(dw, y);
      }
      ctx.lineWidth = 1 / z;
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(40,110,200,0.35)';
      ctx.stroke(path);
    }
    // Axes de symétrie (quand on dessine)
    const radial = Math.max(1, this.symmetry.radial ?? 1);
    if ((this.symmetry.x || this.symmetry.y || radial > 1) && (this.tool === 'brush' || this.tool === 'eraser')) {
      const { width: dw, height: dh } = this.doc;
      const path = new Path2D();
      if (radial > 1) {
        const R = Math.hypot(dw, dh) / 2;
        for (let k = 0; k < radial; k++) {
          const a = (k * 2 * Math.PI) / radial - Math.PI / 2;
          path.moveTo(dw / 2, dh / 2);
          path.lineTo(dw / 2 + Math.cos(a) * R, dh / 2 + Math.sin(a) * R);
        }
      }
      if (this.symmetry.x) {
        path.moveTo(dw / 2, 0);
        path.lineTo(dw / 2, dh);
      }
      if (this.symmetry.y) {
        path.moveTo(0, dh / 2);
        path.lineTo(dw, dh / 2);
      }
      ctx.lineWidth = 1.5 / z;
      ctx.setLineDash([8 / z, 6 / z]);
      ctx.strokeStyle = 'rgba(220,60,160,0.8)';
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
    // Stabilisateur à corde : le fil entre le stylet et le pinceau
    const bp = this.stroke.brushPos;
    if (bp && this.lastBrushPoint && this.activeBrush?.stabilizer === 'rope') {
      const q = this.lastBrushPoint;
      ctx.lineWidth = 1.5 / z;
      ctx.strokeStyle = 'rgba(40,110,200,0.8)';
      ctx.beginPath();
      ctx.moveTo(bp.x, bp.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bp.x, bp.y, this.activeBrush.rope / z, 0, Math.PI * 2);
      ctx.setLineDash([4 / z, 4 / z]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Tampon de duplication : la zone recopiée (croix), qui suit le pinceau pendant le trait
    if (this.activeBrush?.mode === 'clone' && this.cloneSource && (this.tool === 'brush' || this.tool === 'eraser')) {
      const at = this.stroke.active && this.cloneOffset && this.lastBrushPoint
        ? { x: this.lastBrushPoint.x + this.cloneOffset.x, y: this.lastBrushPoint.y + this.cloneOffset.y }
        : this.cloneSource;
      const r = 9 / z;
      ctx.lineWidth = 3 / z;
      ctx.strokeStyle = '#ffffff';
      const cross = new Path2D();
      cross.moveTo(at.x - r, at.y);
      cross.lineTo(at.x + r, at.y);
      cross.moveTo(at.x, at.y - r);
      cross.lineTo(at.x, at.y + r);
      cross.arc(at.x, at.y, r * 0.6, 0, Math.PI * 2);
      ctx.stroke(cross);
      ctx.lineWidth = 1.5 / z;
      ctx.strokeStyle = '#d0306a';
      ctx.stroke(cross);
    }
    if (this.gradLine) {
      const { a, b } = this.gradLine;
      ctx.lineWidth = 1.5 / z;
      ctx.strokeStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([4 / z, 4 / z]);
      ctx.strokeStyle = '#000000';
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const segs = this.selection.segments;
    if (segs.length && !this.transform.active) {
      if (this.selPath?.src !== segs) {
        const path = new Path2D();
        for (let i = 0; i < segs.length; i += 4) {
          path.moveTo(segs[i], segs[i + 1]);
          path.lineTo(segs[i + 2], segs[i + 3]);
        }
        this.selPath = { src: segs, path };
      }
      ants(this.selPath.path);
    }
    const draft = this.selectDraft;
    if (draft) {
      const path = new Path2D();
      const [p, q] = draft.points;
      if (this.selectOpts.kind === 'lasso' || this.selectOpts.kind === 'smart') {
        draft.points.forEach((pt, i) => (i ? path.lineTo(pt.x, pt.y) : path.moveTo(pt.x, pt.y)));
        path.closePath();
      } else if (this.selectOpts.kind === 'ellipse') {
        path.ellipse((p.x + q.x) / 2, (p.y + q.y) / 2, Math.abs(q.x - p.x) / 2, Math.abs(q.y - p.y) / 2, 0, 0, Math.PI * 2);
      } else {
        path.rect(Math.min(p.x, q.x), Math.min(p.y, q.y), Math.abs(q.x - p.x), Math.abs(q.y - p.y));
      }
      ants(path);
    }
    ctx.restore();
    this.transform.drawOverlay(ctx, this.view);
    if (this.externalOverlay) {
      ctx.save();
      this.externalOverlay(ctx, this.view);
      ctx.restore();
    }
    if (this.pickAt) {
      // Anneau de la pipette, au-dessus du doigt pour rester visible
      const { x, y } = this.pickAt;
      const cy = y - 70;
      ctx.save();
      ctx.lineWidth = 14;
      ctx.strokeStyle = this.color;
      ctx.beginPath();
      ctx.arc(x, cy, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      for (const r of [27, 41]) {
        ctx.beginPath();
        ctx.arc(x, cy, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---------- Historique ----------

  undo(): void {
    if (this.curve) {
      this.finishCurve(false);
      return;
    }
    if (this.transform.active) {
      this.finishTransform(false);
      return;
    }
    if (this.filter) this.cancelFilter();
    if (this.stroke.active || this.live.active) return;
    if (this.history.undo()) this.changed();
  }

  redo(): void {
    if (this.stroke.active || this.live.active || this.transform.active) return;
    if (this.history.redo()) this.changed();
  }

  // ---------- Calques ----------

  setActiveLayer(id: number): void {
    const target = this.doc.get(id);
    if (target && this.ownerId && target.owner !== this.ownerId) {
      this.notice = 'notYourLayer';
      this.changed();
      return;
    }
    if (target) {
      this.finishPolygon(true);
      this.finishTransform(true);
      this.doc.activeId = id;
      this.changed();
    }
  }

  addLayer(): Layer {
    if (this.refuseStructure()) return this.doc.active;
    const layer = this.doc.createLayer();
    const index = this.doc.indexOf(this.doc.activeId) + 1;
    // Nouveau calque dans le groupe du calque actif
    layer.group = this.doc.active.group;
    this.exec(new AddLayer(this.doc, layer, index, this.doc.activeId));
    return layer;
  }

  duplicateLayer(id = this.doc.activeId): void {
    if (this.refuseStructure()) return;
    const src = this.doc.get(id);
    if (!src) return;
    const copy = this.doc.createLayer();
    copy.surface.ctx.drawImage(src.surface.canvas, 0, 0);
    Object.assign(copy, {
      name: src.name, number: src.number, opacity: src.opacity, blend: src.blend, visible: src.visible, clip: src.clip, alphaLock: src.alphaLock, group: src.group,
    });
    this.exec(new AddLayer(this.doc, copy, this.doc.indexOf(id) + 1, this.doc.activeId));
  }

  removeLayer(id = this.doc.activeId): void {
    if (this.refuseStructure()) return;
    const layer = this.doc.get(id);
    if (!layer || this.doc.layers.length <= 1) return;
    this.exec(new RemoveLayer(this.doc, layer));
  }

  /** Déplace un calque d'un cran vers le haut (+1) ou le bas (-1). */
  moveLayer(id: number, dir: 1 | -1): void {
    if (this.refuseStructure()) return;
    const from = this.doc.indexOf(id);
    const to = from + dir;
    if (from < 0 || to < 0 || to >= this.doc.layers.length) return;
    this.moveWithGroups(id, from, to);
  }

  /** Déplace un calque à une position donnée (index 0 = en bas). */
  moveLayerTo(id: number, to: number): void {
    if (this.refuseStructure()) return;
    const from = this.doc.indexOf(id);
    to = Math.max(0, Math.min(this.doc.layers.length - 1, to));
    if (from < 0 || from === to) return;
    this.moveWithGroups(id, from, to);
  }

  /**
   * Déplacement d'un calque, en gardant les groupes d'un seul tenant : un calque qui n'a plus de voisin
   * de son groupe en sort ; un calque posé entre deux calques d'un groupe y entre.
   */
  private moveWithGroups(id: number, from: number, to: number): void {
    const before = groupSnapshot(this.doc);
    const move = new MoveLayer(this.doc, id, from, to);
    move.redo();
    const layer = this.doc.layers[to];
    const above = this.doc.layers[to + 1];
    const below = this.doc.layers[to - 1];
    if (layer.group !== null && above?.group !== layer.group && below?.group !== layer.group
      && this.doc.layers.some((l) => l !== layer && l.group === layer.group)) layer.group = null;
    if (above && below && above.group !== null && above.group === below.group) layer.group = above.group;
    const changed = before.members.some(([l, g]) => l.group !== g);
    move.undo();
    if (!changed) return this.exec(move);
    const after = groupSnapshot(this.doc);
    for (const [l, g] of before.members) l.group = g;
    this.exec(new CompoundCommand('moveLayer', [move, new SetGroups(this.doc, before, after)]));
  }

  // ---------- Groupes de calques ----------

  /** Change les groupes (fonction `f`) en une étape d'annulation. */
  private editGroups(f: () => void, mergeKey: string | null = null): void {
    if (this.refuseStructure()) return;
    const before = groupSnapshot(this.doc);
    f();
    this.doc.pruneGroups();
    const after = groupSnapshot(this.doc);
    this.doc.setGroups(before.groups);
    for (const [l, g] of before.members) l.group = g;
    this.exec(new SetGroups(this.doc, before, after, mergeKey));
  }

  /** Met le calque dans un groupe avec le calque du dessous (crée le groupe au besoin). */
  groupWithBelow(id = this.doc.activeId): void {
    const i = this.doc.indexOf(id);
    if (i <= 0) return;
    const layer = this.doc.layers[i];
    const below = this.doc.layers[i - 1];
    this.editGroups(() => {
      const target = below.group ?? layer.group ?? this.doc.createGroup().id;
      layer.group = target;
      below.group = target;
    });
  }

  /** Nouveau groupe avec seulement ce calque (s'il n'est pas déjà dans un groupe). */
  newGroup(id = this.doc.activeId): void {
    const layer = this.doc.get(id);
    if (!layer || layer.group !== null) return;
    this.editGroups(() => {
      layer.group = this.doc.createGroup().id;
    });
  }

  /** Sort le calque de son groupe (il passe juste au-dessus du groupe). */
  ungroupLayer(id = this.doc.activeId): void {
    const layer = this.doc.get(id);
    if (!layer || layer.group === null) return;
    if (this.refuseStructure()) return;
    const before = groupSnapshot(this.doc);
    const from = this.doc.indexOf(id);
    let top = from;
    this.doc.layers.forEach((l, i) => l.group === layer.group && (top = Math.max(top, i)));
    const parts: Command[] = [];
    if (top !== from) {
      const mv = new MoveLayer(this.doc, id, from, top);
      mv.redo();
      parts.push(mv);
    }
    layer.group = null;
    this.doc.pruneGroups();
    const after = groupSnapshot(this.doc);
    const sg = new SetGroups(this.doc, before, after);
    sg.undo();
    for (let k = parts.length - 1; k >= 0; k--) parts[k].undo();
    parts.push(sg);
    const cmd = parts.length > 1 ? new CompoundCommand('groups', parts) : sg;
    this.exec(cmd);
  }

  /** Défait le groupe : ses calques restent, sans dossier. */
  dissolveGroup(groupId: number): void {
    this.editGroups(() => {
      for (const l of this.doc.layers) if (l.group === groupId) l.group = null;
    });
  }

  /** Nom, visibilité, opacité d'un groupe. */
  setGroupProps(groupId: number, props: Partial<Pick<LayerGroup, 'name' | 'visible' | 'opacity'>>): void {
    const key = 'opacity' in props ? `opacity:${groupId}` : null;
    this.editGroups(() => {
      const g = this.doc.groups.find((x) => x.id === groupId);
      if (g) Object.assign(g, props);
    }, key);
  }

  /** Replie / déplie un groupe dans la liste (affichage seulement, pas d'annulation). */
  toggleGroupCollapsed(groupId: number): void {
    const g = this.doc.groups.find((x) => x.id === groupId);
    if (!g) return;
    g.collapsed = !g.collapsed;
    this.changed();
  }

  mergeDown(id = this.doc.activeId): void {
    if (this.refuseStructure()) return;
    const index = this.doc.indexOf(id);
    if (index <= 0) return;
    this.exec(new MergeDown(this.doc, this.doc.layers[index], this.doc.layers[index - 1]));
  }

  clearLayer(id = this.doc.activeId): void {
    const layer = this.doc.get(id);
    if (!layer || layer.locked) return;
    const { width: w, height: h } = this.doc;
    const ctx = layer.surface.ctx;
    const before = ctx.getImageData(0, 0, w, h);
    ctx.clearRect(0, 0, w, h);
    const after = ctx.getImageData(0, 0, w, h);
    this.pushCommand(new PixelPatch('clear', layer, { x: 0, y: 0, w, h }, before, after));
  }

  /** Bordure de `size` px de la couleur actuelle autour du contenu du calque (derrière le dessin). */
  addBorder(size: number, id = this.doc.activeId): boolean {
    const layer = this.doc.get(id);
    if (!layer || layer.locked || size <= 0) return false;
    const { width: w, height: h } = this.doc;
    const ctx = layer.surface.ctx;
    const before = ctx.getImageData(0, 0, w, h);
    const after = ctx.getImageData(0, 0, w, h);
    if (!addBorder(after, Math.round(size), hexToRgb(this.color))) return false;
    ctx.putImageData(after, 0, 0);
    this.pushCommand(new PixelPatch('border', layer, { x: 0, y: 0, w, h }, before, after));
    return true;
  }

  /** Vue retournée horizontalement (le dessin lui-même ne change pas). */
  get viewFlipped(): boolean {
    return this.view.flipped;
  }

  flipView(): void {
    this.view.flipAt({ x: this.viewW / 2, y: this.viewH / 2 });
    this.viewChanged();
  }

  /**
   * Taille de la toile : `anchor` (0 à 1 sur chaque axe) dit où reste le dessin
   * (0,0 = en haut à gauche, 0.5,0.5 = centré). L'historique d'annulation est vidé.
   */
  resizeCanvas(width: number, height: number, anchor: { x: number; y: number }): boolean {
    if (this.refuseStructure()) return false;
    width = Math.round(width);
    height = Math.round(height);
    if (width < 1 || height < 1 || (width === this.doc.width && height === this.doc.height)) return false;
    const dx = Math.round((width - this.doc.width) * anchor.x);
    const dy = Math.round((height - this.doc.height) * anchor.y);
    this.resizeDocument(width, height, dx, dy);
    return true;
  }

  /** Agrandit (px > 0) ou réduit (px < 0) la sélection. */
  growSelection(px: number): void {
    const mask = this.selection.mask;
    if (!mask || !px) return;
    const { width: w, height: h } = this.doc;
    const out = new Uint8Array(mask.length);
    if (px > 0) {
      const d = distanceField(mask, w, h);
      for (let i = 0; i < out.length; i++) out[i] = d[i] <= px ? 1 : 0;
    } else {
      const inv = new Uint8Array(mask.length);
      for (let i = 0; i < inv.length; i++) inv[i] = mask[i] ^ 1;
      const d = distanceField(inv, w, h);
      for (let i = 0; i < out.length; i++) out[i] = d[i] > -px ? 1 : 0;
    }
    this.setSelection(out);
  }

  /** Sélectionne tout ce qui est dessiné sur le calque actif. */
  selectLayerContent(): void {
    const { width: w, height: h } = this.doc;
    const data = this.doc.active.surface.ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = data[i * 4 + 3] > 8 ? 1 : 0;
    this.setSelection(mask);
  }

  /** Rogne la toile au rectangle de la sélection. */
  cropToSelection(): boolean {
    const b = this.selection.bounds;
    if (!b || this.refuseStructure()) return false;
    this.resizeDocument(b.w, b.h, -b.x, -b.y);
    this.fit();
    return true;
  }

  /** Redimensionne l'image (tous les calques sont étirés). L'historique d'annulation est vidé. */
  scaleImage(width: number, height: number): boolean {
    if (this.refuseStructure()) return false;
    width = Math.round(width);
    height = Math.round(height);
    if (width < 1 || height < 1 || (width === this.doc.width && height === this.doc.height)) return false;
    const { width: ow, height: oh } = this.doc;
    this.resizeDocument(width, height, 0, 0, (layer) => {
      const src = layer.surface;
      const next = createSurface(width, height);
      next.ctx.imageSmoothingQuality = 'high';
      next.ctx.drawImage(src.canvas, 0, 0, ow, oh, 0, 0, width, height);
      layer.surface = next;
    });
    this.fit();
    return true;
  }

  /** Aplatit l'image : tous les calques visibles en un seul (annulable). */
  flatten(): void {
    if (this.refuseStructure() || this.doc.layers.length < 2) return;
    this.exec(new FlattenImage(this.doc));
  }

  setLayerProps(id: number, props: LayerProps): void {
    const layer = this.doc.get(id);
    if (!layer) return;
    const before: LayerProps = {};
    for (const k of Object.keys(props) as (keyof LayerProps)[]) {
      (before as Record<string, unknown>)[k] = layer[k];
    }
    this.exec(new SetLayerProps(layer, before, props));
  }

  setBackground(color: string | null): void {
    this.doc.background = color;
    this.history.version++; // pour la sauvegarde automatique
    this.changed();
  }

  private exec(cmd: Command & { redo(): void }): void {
    cmd.redo();
    this.history.push(cmd);
    this.changed();
  }
}
