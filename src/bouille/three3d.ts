import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { FLAT_HEAD_BOX, GLASS, HAIR, PAINT_BOX, PAINT_SCALE, PAINT_SHEETS, SKIN, colorOf, pantsOf, shirtOf, type BouilleData, type PaintSheet } from './model';
import { buildHairGeometries } from './hair3d';
import { FACE_SHAPES, eyeLayout, faceOutline, renderBouille, shade, toDataUrl, type Expression, type View } from './render';
import META from './body-meta.json';
import type { Pose } from './poses';
import { BouilleV2 } from './v2';

/**
 * Bouille en 3D (three.js). Tête et cheveux sont calculés ici (leur forme suit le dessin 2D) ;
 * le corps, d'une seule pièce, vient de Blender (public/models/bouille-body.glb, formes Grandeur / Carrure).
 * Repère : 1 unité = 62 px du dessin 2D ; y = 0 à la hauteur y = 100 du dessin ; la Bouille regarde vers +z.
 *
 * Peintures : 4 feuilles (visage, arrière de la tête, corps devant, dos), plaquées par projection de face / de dos.
 */

const S = 62;
const TOP = 26;
const toY = (ySvg: number) => (100 - ySvg) / S;
const FRONT_DEPTH = 0.8;
const BACK_DEPTH = 0.93;
const HEAD_TEX = 1024; // côté d'une demi-texture de tête (avant | arrière)
const BODY_TEX = { w: 256, h: 416 }; // une feuille du corps dans la texture (devant | dos)

/** Demi-largeur du visage (px du dessin 2D) à une hauteur donnée. */
export function faceHalfWidth(ySvg: number, shape: number): number {
  const [cw, jw, cy, round] = FACE_SHAPES[shape] ?? FACE_SHAPES[0];
  if (ySvg <= 92) return 62 * Math.sqrt(Math.max(0, 1 - ((92 - ySvg) / 66) ** 2));
  if (ySvg <= 128) {
    const t = (ySvg - 92) / 36;
    return 62 + (cw - 62) * t * t * (3 - 2 * t);
  }
  const s = Math.min(1, (ySvg - 128) / (cy - 128));
  const base = cw + (jw - cw) * s ** 1.3;
  const close = Math.max(0, 1 - s ** (2 + round * 4)) ** (0.5 + 0.3 * round);
  return base * close;
}

/**
 * Surface (tête ou coque de cheveux) en deux moitiés : l'avant (UV : moitié gauche, projection de face)
 * et l'arrière (moitié droite, projection de dos). Les colonnes de couture sont doublées puis lissées.
 * `edge(xSvg, back)` limite la hauteur (cheveux) ; sans lui, du sommet au menton.
 */
function shellGeometry(shape: number, grow = 1, edge?: (xs: number, back: number) => number): THREE.BufferGeometry {
  const chin = FACE_SHAPES[shape]?.[2] ?? 174;
  const R = 72;
  const H = 40; // colonnes par moitié
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const half = (backSide: boolean) => {
    const start = pos.length / 3;
    for (let i = 0; i <= R; i++) {
      for (let j = 0; j <= H; j++) {
        const th = (backSide ? Math.PI / 2 : -Math.PI / 2) + (Math.PI * j) / H;
        const c = Math.cos(th);
        const back = Math.max(0, -c);
        const x0 = 62 * Math.sin(th) + 100;
        const bottom = edge ? edge(x0, back) : chin;
        const t = i / R;
        const ySvg = edge ? TOP + (bottom - TOP) * (1 - Math.cos((t * Math.PI) / 2)) : TOP + (chin - TOP) * (1 - Math.cos(t * Math.PI)) / 2;
        const r = (faceHalfWidth(ySvg, shape) / S) * grow;
        const x = r * Math.sin(th);
        const z = r * c * (c >= 0 ? FRONT_DEPTH : BACK_DEPTH) * grow;
        pos.push(x, toY(ySvg), z);
        const xs = x * S + 100;
        uv.push(backSide ? 0.5 + ((200 - xs) / 200) * 0.5 : (xs / 200) * 0.5, 1 - ySvg / 200);
      }
    }
    for (let i = 0; i < R; i++) {
      for (let j = 0; j < H; j++) {
        const a = start + i * (H + 1) + j;
        const b = a + H + 1;
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
  };
  half(false);
  half(true);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Lissage de la couture : moyenne des normales des sommets doublés
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const per = (R + 1) * (H + 1);
  for (let i = 0; i <= R; i++) {
    for (const [a, b] of [[i * (H + 1) + H, per + i * (H + 1)], [i * (H + 1), per + i * (H + 1) + H]]) {
      const v = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize();
      n.setXYZ(a, v.x, v.y, v.z);
      n.setXYZ(b, v.x, v.y, v.z);
    }
  }
  return g;
}

/** Profondeur (z) de la surface du visage en (x, y) du dessin 2D. */
function surfaceZ(xSvg: number, ySvg: number, shape: number): number {
  const r = faceHalfWidth(ySvg, shape) / S;
  const x = (xSvg - 100) / S;
  return Math.sqrt(Math.max(0, r * r - x * x)) * FRONT_DEPTH;
}

// ---------- Rendu cartoon (planches de docs/bouille-refs) ----------

/** Ombrage en aplats doux : trois tons (ombre, mi-teinte, lumière) plutôt qu'un dégradé plastique. */
let toonRamp: THREE.DataTexture | null = null;
function ramp(): THREE.DataTexture {
  if (toonRamp) return toonRamp;
  // Avec les lumières de Bouille3D (ambiance 1 + lampe 2,14 ≈ π), le ton clair rend exactement la couleur choisie
  const tones = [173, 218, 255];
  const data = new Uint8Array(tones.length * 4);
  tones.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  toonRamp = new THREE.DataTexture(data, tones.length, 1, THREE.RGBAFormat);
  toonRamp.minFilter = toonRamp.magFilter = THREE.NearestFilter;
  toonRamp.needsUpdate = true;
  return toonRamp;
}
// Couleurs franches : pas de compression de tons (toneMapped) sur les aplats
const toon = (p: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ gradientMap: ramp(), toneMapped: false, ...p });
const mat = (color: string, _rough = 0.6) => toon({ color: new THREE.Color(color) });

/** Couleur du contour : brun foncé chaud, comme sur les planches */
const OUTLINE = '#3b2620';
interface OutlineUniforms {
  uOutPx: { value: number };
  uRes: { value: THREE.Vector2 };
}
/**
 * Contour par « coque inversée » : une copie de la pièce, faces arrière seulement, poussée vers l'extérieur
 * d'une épaisseur constante en pixels (pas en unités 3D : même trait quelle que soit la taille de l'image).
 * `pose` : le corps se déforme (marche, gestes) ; son contour doit suivre.
 */
function outlineMaterial(u: OutlineUniforms, pose?: PoseUniforms): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(OUTLINE), side: THREE.BackSide });
  m.userData.shared = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, pose ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uOutPx; uniform vec2 uRes;\n${pose ? POSE_GLSL : ''}`)
      .replace('#include <project_vertex>', `${pose ? 'transformed = bodyPose(transformed, position, 1.0);' : ''}
#include <project_vertex>
vec3 oN = ${pose ? 'bodyPose(normal, position, 0.0)' : 'normal'};
vec4 oC = projectionMatrix * vec4(normalMatrix * oN, 0.0);
float oL = length(oC.xy);
if (oL > 1e-5) gl_Position.xy += oC.xy / oL * uOutPx * 2.0 / uRes * gl_Position.w;
// Coque un peu reculée : visible au bord de la silhouette, pas dans les creux entre les mèches
gl_Position.z += 0.006 * gl_Position.w;`);
  };
  m.customProgramCacheKey = () => (pose ? 'outline-pose' : 'outline');
  return m;
}
/**
 * Normales « sphère » (astuce du dessin animé) : la tête est éclairée comme une boule, sans marche d'ombre
 * sur la mâchoire ni le menton ; l'ombre ne vient que sur le bord opposé à la lumière.
 */
function sphericalNormals(g: THREE.BufferGeometry, center: THREE.Vector3): THREE.BufferGeometry {
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(center).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
  }
  n.needsUpdate = true;
  return g;
}

/** Ajoute le contour d'une pièce (enfant de la pièce : il en suit la position et l'échelle). */
function withOutline(mesh: THREE.Mesh, material: THREE.Material): THREE.Mesh {
  const o = new THREE.Mesh(mesh.geometry, material);
  o.userData.outline = true;
  o.renderOrder = -1;
  mesh.add(o);
  return o;
}

function addMesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material, p: [number, number, number] = [0, 0, 0], s?: [number, number, number], r?: [number, number, number]) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(...p);
  if (s) m.scale.set(...s);
  if (r) m.rotation.set(...r);
  parent.add(m);
  return m;
}

// ---------- Cheveux (voir hair3d.ts) ----------

function buildHair(root: THREE.Object3D, b: BouilleData, outline: THREE.Material) {
  const geos = buildHairGeometries(b.hair.s, b.face.s);
  if (!geos.length) return;
  const color = new THREE.Color(colorOf(b.hair, HAIR));
  // Couleurs de sommets = ombre des sillons entre les mèches
  const m = toon({ color, side: THREE.FrontSide, vertexColors: true });
  const group = new THREE.Group();
  if (b.hair.f) group.scale.x = -1;
  root.add(group);
  const skin = new THREE.Color(colorOf(b.face, SKIN));
  for (const g of geos) {
    // Cheveux rasés : la peau transparaît
    const mm = g.userData.skin ? toon({ color: color.clone().lerp(skin, g.userData.skin), side: THREE.FrontSide, vertexColors: true }) : m;
    if (b.hair.f) mm.side = THREE.DoubleSide; // miroir : faces retournées
    const mesh = new THREE.Mesh(g, mm);
    group.add(mesh);
    withOutline(mesh, outline);
  }
  if (b.hair.f) m.side = THREE.DoubleSide;
}

// ---------- Lunettes ----------

function buildGlasses(root: THREE.Object3D, b: BouilleData) {
  const s = b.glasses.s;
  if (!s) return;
  const { dx, glassY, glassK } = eyeLayout(b);
  const frame = mat(colorOf(b.glasses, GLASS), 0.35);
  const y = toY(glassY);
  const z = Math.max(surfaceZ(100 - dx, glassY, b.face.s), surfaceZ(100 + dx, glassY, b.face.s)) + 0.07;
  const square = s === 2 || s === 6 || s === 8;
  const r = (s === 4 ? 0.25 : 0.2) * glassK;
  for (const side of [-1, 1]) {
    const x = (side * dx) / S;
    const m = addMesh(root, new THREE.TorusGeometry(r, 0.028, 10, square ? 4 : 40, s === 3 ? Math.PI : Math.PI * 2), frame, [x, y, z]);
    if (square) m.rotation.z = Math.PI / 4;
    if (s === 3) m.rotation.z = Math.PI;
    if (s === 6) m.scale.set(1.15, 0.9, 1);
    if (s === 7) m.scale.set(1.2, 0.75, 1);
    if (s === 8) m.scale.set(1.2, 0.55, 1);
    if (s === 5 || s === 1 || s === 4 || s === 2) {
      const lens = new THREE.MeshStandardMaterial({ color: s === 5 ? 0x20242a : 0xbfe3ff, transparent: true, opacity: s === 5 ? 0.88 : 0.15, roughness: 0.1 });
      const disc = addMesh(root, new THREE.CircleGeometry(r * (square ? 1.1 : 1), square ? 4 : 32), lens, [x, y, z - 0.005]);
      if (square) disc.rotation.z = Math.PI / 4;
    }
    addMesh(root, new THREE.CylinderGeometry(0.02, 0.02, 0.9, 6), frame, [side * (dx / S + r * 0.95), y + 0.02, z - 0.45], undefined, [Math.PI / 2, 0, 0]);
  }
  const gap = (2 * dx) / S - 2 * r;
  if (gap > 0.01) addMesh(root, new THREE.CylinderGeometry(0.022, 0.022, gap, 6), frame, [0, y + 0.04, z + 0.01], undefined, [0, 0, Math.PI / 2]);
}

// ---------- Corps (modèle Blender) ----------

let bodyModel: Promise<THREE.Mesh> | null = null;
function loadBody(): Promise<THREE.Mesh> {
  bodyModel ??= new GLTFLoader().loadAsync(new URL('models/bouille-body.glb', document.baseURI).href).then((g) => {
    let mesh: THREE.Mesh | null = null;
    g.scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !mesh) mesh = o as THREE.Mesh;
    });
    if (!mesh) throw new Error('body');
    return mesh;
  });
  return bodyModel;
}

/** Matière du corps : la couleur dépend de la zone (cou, mains, haut, bas, chaussures) d'après la pose de base ; peinture par-dessus. */
/** Pose du corps : uniformes partagés avec le shader (pivots dans le repère déformé par Grandeur / Carrure). */
interface PoseUniforms {
  uPose: { value: number };
  uLeg: { value: THREE.Vector2 };
  uKneeA: { value: THREE.Vector2 };
  uArmX: { value: THREE.Vector2 };
  uArmZ: { value: THREE.Vector2 };
  uHip: { value: number };
  uKnee: { value: number };
  uSh: { value: THREE.Vector2 };
}

/**
 * Poses sans squelette (marche, gestes : voir poses.ts) : jambes et bras pivotent (hanches, genoux, épaules) dans le shader.
 * Les poids viennent de la pose de base : repères hipY, kneeY, shX, shY de body-meta.json (squelette de
 * tools/blender/build_body.py). Angles par côté : x = gauche (x < 0), y = droite.
 */
/** Repères des poses dans le corps de base (tools/blender/build_body.py) */
const Z = META.zones;
const f3 = (v: number) => v.toFixed(3);
const POSE_GLSL = `
uniform float uPose; uniform vec2 uLeg; uniform vec2 uKneeA; uniform vec2 uArmX; uniform vec2 uArmZ;
uniform float uHip; uniform float uKnee; uniform vec2 uSh;
vec3 rotX(vec3 v, float py, float a, float n) {
  vec2 q = v.yz - vec2(py * n, 0.0);
  float c = cos(a), s = sin(a);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  return vec3(v.x, q + vec2(py * n, 0.0));
}
vec3 rotZ(vec3 v, vec2 p, float a, float n) {
  vec2 q = v.xy - p * n;
  float c = cos(a), s = sin(a);
  q = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
  return vec3(q + p * n, v.z);
}
vec3 bodyPose(vec3 v, vec3 b, float n) {
  if (uPose == 0.0) return v;
  float ax = abs(b.x);
  float side = b.x < 0.0 ? -1.0 : 1.0;
  float r = step(0.0, b.x);
  float leg = smoothstep(${f3(Z.hipY + 0.06)}, ${f3(Z.hipY - 0.2)}, b.y) * smoothstep(0.02, 0.16, ax) * (1.0 - smoothstep(0.6, 0.68, ax));
  float shin = smoothstep(${f3(Z.kneeY + 0.08)}, ${f3(Z.kneeY - 0.1)}, b.y) * leg;
  v = rotX(v, uKnee, mix(uKneeA.x, uKneeA.y, r) * shin, n);
  v = rotX(v, uHip, -mix(uLeg.x, uLeg.y, r) * leg, n);
  float arm = smoothstep(${f3(Z.shX - 0.06)}, ${f3(Z.shX + 0.08)}, ax) * smoothstep(${f3(Z.shY + 0.06)}, ${f3(Z.shY - 0.24)}, b.y);
  v = rotX(v, uSh.y, mix(uArmX.x, uArmX.y, r) * arm, n);
  v = rotZ(v, vec2(side * uSh.x, uSh.y), side * mix(uArmZ.x, uArmZ.y, r) * arm, n);
  return v;
}`;

function bodyMaterial(skin: string, shirt: string, pants: string, paint: THREE.Texture, pose: PoseUniforms): THREE.MeshToonMaterial {
  const m = toon();
  const z = META.zones;
  const col = (c: string) => new THREE.Color(c);
  m.defines = { USE_UV: '' };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, {
      uSkin: { value: col(skin) }, uNeck: { value: col(shade(skin, -0.06)) }, uShirt: { value: col(shirt) },
      uPants: { value: col(pants) }, uShoes: { value: col('#7a4528') }, uPaint: { value: paint }, ...pose,
    });
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vBase;\n${POSE_GLSL}`)
      .replace('#include <morphnormal_vertex>', '#include <morphnormal_vertex>\nobjectNormal = bodyPose(objectNormal, position, 0.0);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBase = position;')
      .replace('#include <project_vertex>', 'transformed = bodyPose(transformed, position, 1.0);\n#include <project_vertex>');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vBase;
uniform vec3 uSkin; uniform vec3 uNeck; uniform vec3 uShirt; uniform vec3 uPants; uniform vec3 uShoes;
uniform sampler2D uPaint;`)
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `
vec3 zc = uShirt;
float ax = abs(vBase.x);
if (vBase.y < ${z.waist.toFixed(3)} && ax < ${z.hand.toFixed(3)}) zc = uPants;
if (vBase.y < ${z.feet.toFixed(3)}) zc = uShoes;
if (vBase.y < ${z.wrist.toFixed(3)} && ax > ${z.hand.toFixed(3)}) zc = uSkin;
if (vBase.y > ${z.neck.toFixed(3)}) zc = uNeck;
vec4 pt = texture2D(uPaint, vUv);
vec4 diffuseColor = vec4(mix(zc, pt.rgb, pt.a), opacity);`);
  };
  return m;
}

// ---------- Peintures ----------

export class PaintSheets {
  canvases = {} as Record<PaintSheet, HTMLCanvasElement>;
  private sources = {} as Record<PaintSheet, string | undefined>;
  constructor() {
    for (const [k, s] of Object.entries(PAINT_SHEETS) as [PaintSheet, (typeof PAINT_SHEETS)[PaintSheet]][]) {
      const c = document.createElement('canvas');
      c.width = s.w;
      c.height = s.h;
      this.canvases[k] = c;
    }
  }
  /** Charge les peintures de la Bouille (seulement celles qui ont changé). */
  async load(b: BouilleData): Promise<void> {
    for (const [k, s] of Object.entries(PAINT_SHEETS) as [PaintSheet, (typeof PAINT_SHEETS)[PaintSheet]][]) {
      const src = b[s.key as keyof BouilleData] as string | undefined;
      if (src === this.sources[k]) continue;
      this.sources[k] = src;
      const ctx = this.canvases[k].getContext('2d')!;
      ctx.clearRect(0, 0, s.w, s.h);
      if (!src) continue;
      const url = src.startsWith('data:') ? src : await toDataUrl(src).catch(() => '');
      if (!url) continue;
      const img = new Image();
      img.src = url;
      await img.decode().catch(() => {});
      ctx.drawImage(img, 0, 0, s.w, s.h);
    }
  }
  /** Contenu d'une feuille (data URL), ou undefined si elle est vide. */
  export(k: PaintSheet): string | undefined {
    const c = this.canvases[k];
    const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    for (let i = 3; i < d.length; i += 4) if (d[i]) return c.toDataURL('image/png');
    return undefined;
  }
  /** Retient qu'une feuille vient d'être exportée (évite de la recharger). */
  remember(k: PaintSheet, src: string | undefined) {
    this.sources[k] = src;
  }
}

export interface Brush {
  color: string | null; // null = gomme
  size: number;
  mirror: boolean;
  /** 0..1 : le trait entier est posé avec cette opacité (les touches ne s'additionnent pas) */
  opacity?: number;
}

export interface Options3D {
  view: View;
  expr: Expression;
}

export class Bouille3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  private char = new THREE.Group();
  private headGroup = new THREE.Group();
  private body: THREE.Mesh | null = null;
  private headMesh: THREE.Mesh | null = null;
  private seq = 0;
  private frame = 0;
  private bottom = -4;
  private view: View = 'bust';
  private topY = 1.45;
  private bouille: BouilleData | null = null;
  private featuresImg: HTMLImageElement | null = null;
  private headCanvas = document.createElement('canvas');
  private bodyCanvas = document.createElement('canvas');
  private headTex: THREE.CanvasTexture;
  private bodyTex: THREE.CanvasTexture;
  private ray = new THREE.Raycaster();
  /** Calques plats (devant / derrière la tête et le corps) */
  private flats = {} as Record<'flatFace' | 'flatHead' | 'flatBody' | 'flatBack', { mesh: THREE.Mesh; tex: THREE.CanvasTexture }>;
  sheets = new PaintSheets();
  /** Rotation (radians) autour de l'axe vertical. */
  yaw = 0;
  /** Balancement automatique (désactivé pendant la peinture). */
  get idle() {
    return this.idleOn;
  }
  set idle(v: boolean) {
    if (v === this.idleOn) return;
    this.idleOn = v;
    this.frameCamera();
  }
  private idleOn = true;
  private shownYaw = 0;
  private poseU: PoseUniforms = {
    uPose: { value: 0 }, uLeg: { value: new THREE.Vector2() }, uKneeA: { value: new THREE.Vector2() }, uArmX: { value: new THREE.Vector2() },
    uArmZ: { value: new THREE.Vector2() }, uHip: { value: META.zones.hipY }, uKnee: { value: META.zones.kneeY }, uSh: { value: new THREE.Vector2(META.zones.shX, META.zones.shY) },
  };
  private t0 = performance.now();
  /** Personnage v2 (copie de la référence, voir v2.ts) : affiché partout sauf pendant la peinture sur le modèle */
  private v2 = new BouilleV2(this.sheets.canvases);
  private get v2On() {
    return true;
  }
  /** Navigation libre (surtout pour peindre) : zoom, inclinaison (tangage), déplacement de la vue */
  zoom = 1;
  pitch = 0;
  pan = new THREE.Vector2();
  private camBase = new THREE.Vector3();
  private lookBase = new THREE.Vector3();
  /** Revient à la vue de départ */
  resetView() {
    this.yaw = 0;
    this.zoom = 1;
    this.pitch = 0;
    this.pan.set(0, 0);
  }
  /** Contour : épaisseur en pixels (rendu), taille du rendu */
  private outlineU: OutlineUniforms = { uOutPx: { value: 1.5 }, uRes: { value: new THREE.Vector2(1, 1) } };
  private outlineHead = outlineMaterial(this.outlineU);
  private outlineBody = outlineMaterial(this.outlineU, this.poseU);

  constructor(private canvas: HTMLCanvasElement, animate = true) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environmentIntensity = 0.55;
    // Lumière presque de face (le visage reste d'une couleur, l'ombre vient sur les côtés et dessous)
    this.scene.add(new THREE.HemisphereLight(0xffffff, 0xe8ddd0, 1.0));
    const key = new THREE.DirectionalLight(0xffffff, 2.14);
    key.position.set(1.6, 2.6, 6);
    this.scene.add(key);
    this.headCanvas.width = HEAD_TEX * 2;
    this.headCanvas.height = HEAD_TEX;
    this.bodyCanvas.width = BODY_TEX.w * 2;
    this.bodyCanvas.height = BODY_TEX.h;
    this.headTex = new THREE.CanvasTexture(this.headCanvas);
    this.headTex.colorSpace = THREE.SRGBColorSpace;
    this.headTex.anisotropy = 4;
    this.bodyTex = new THREE.CanvasTexture(this.bodyCanvas);
    this.bodyTex.colorSpace = THREE.SRGBColorSpace;
    this.bodyTex.magFilter = THREE.NearestFilter;
    this.bodyTex.flipY = false; // les UV glTF ont l'origine en haut
    this.scene.add(this.char);
    this.scene.add(this.v2.root);
    this.char.add(this.headGroup);
    // Calques : plans transparents (pixels nets), dessin visible seulement côté extérieur
    const fh = FLAT_HEAD_BOX;
    const headSize = fh.s / S;
    const headCenterY = toY(fh.y + fh.s / 2);
    for (const k of ['flatFace', 'flatHead', 'flatBody', 'flatBack'] as const) {
      const tex = new THREE.CanvasTexture(this.sheets.canvases[k]);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.LinearFilter;
      const m = toon({ map: tex, transparent: true, alphaTest: 0.5 });
      const head = k === 'flatFace' || k === 'flatHead';
      const box = META.box;
      const geo = head ? new THREE.PlaneGeometry(headSize, headSize) : new THREE.PlaneGeometry((box.x1 - box.x0) * 1.4, (box.z1 - box.z0) * 1.1);
      const mesh = new THREE.Mesh(geo, m);
      const back = k === 'flatHead' || k === 'flatBack';
      if (back) mesh.rotation.y = Math.PI;
      if (head) {
        // Au ras du visage / de la nuque (comme une feuille posée dessus)
        mesh.position.set(0, headCenterY, back ? -1.02 : 0.84);
        this.headGroup.add(mesh);
      } else {
        mesh.position.set(0, 0, back ? -0.36 : 0.36);
        this.char.add(mesh);
      }
      this.flats[k] = { mesh, tex };
    }
    if (!animate) return;
    const loop = () => {
      this.frame = requestAnimationFrame(loop);
      this.tick();
    };
    this.frame = requestAnimationFrame(loop);
  }

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.frameCamera();
  }

  private frameCamera() {
    const full = this.view === 'full';
    const headOnly = this.view === 'head';
    const v2 = this.v2On;
    const topY = v2 ? this.v2.headY(Math.max(this.v2.top, this.v2.flatTop)) + 0.06 : this.topY;
    const top = headOnly ? Math.min(topY, v2 ? 2.2 : 1.6) : topY;
    const bottom = v2 ? (full ? this.v2.bottom - 0.05 : headOnly ? -1.12 : -1.95) : full ? this.bottom - 0.05 : headOnly ? -1.45 : -2.1;
    const h = top - bottom;
    const mid = (top + bottom) / 2;
    const fov = (this.camera.fov * Math.PI) / 180;
    const fitH = h / 2 / Math.tan(fov / 2);
    const fitW = (full ? 3.2 : headOnly ? 2.9 : 3.6) / 2 / Math.tan(fov / 2) / this.camera.aspect;
    const d = Math.max(fitH, fitW) * 1.06 + 1;
    this.camera.position.set(0, mid + (headOnly ? 0.1 : 0.35), d);
    this.camera.lookAt(0, mid, 0);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    this.camBase.copy(this.camera.position);
    this.lookBase.set(0, mid, 0);
  }

  /** Applique zoom et déplacement à la caméra de base (vue interactive seulement). */
  private applyNav() {
    this.camera.zoom = this.zoom;
    this.camera.position.set(this.camBase.x + this.pan.x, this.camBase.y + this.pan.y, this.camBase.z);
    this.camera.lookAt(this.lookBase.x + this.pan.x, this.lookBase.y + this.pan.y, 0);
    this.camera.updateProjectionMatrix();
  }

  /** Rendu d'une image : le contour garde la même épaisseur à l'écran quelle que soit la taille. */
  private draw(cam: THREE.Camera = this.camera, outline = true) {
    const size = this.renderer.getDrawingBufferSize(this.outlineU.uRes.value);
    const v2 = this.v2On && cam === this.camera;
    this.char.visible = !v2;
    this.v2.root.visible = v2;
    this.v2.setOutline(size.x, size.y);
    this.v2.root.rotation.y = this.char.rotation.y;
    this.v2.root.rotation.x = this.char.rotation.x;
    this.v2.root.position.y = this.char.position.y;
    this.outlineU.uOutPx.value = outline ? Math.max(1.2, Math.min(size.x, size.y) / 150) : 0;
    this.renderer.render(this.scene, cam);
  }

  private dispose3D(o: THREE.Object3D) {
    o.traverse((x) => {
      const m = x as THREE.Mesh;
      if (m.geometry && m !== this.body && !m.userData.outline) m.geometry.dispose();
      const mm = m.material as THREE.Material | THREE.Material[] | undefined;
      if (mm) for (const one of Array.isArray(mm) ? mm : [mm]) if (!one.userData.shared) one.dispose();
    });
  }

  /** Dessine les traits du visage (sans la peinture) en image. */
  private async features(b: BouilleData, expr: Expression): Promise<HTMLImageElement> {
    const svg = renderBouille({ ...b, paint: undefined }, { featuresOnly: true, expr, withGlasses: true }).replace('width="100%" height="100%"', `width="${HEAD_TEX}" height="${HEAD_TEX}"`);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = url;
    await img.decode().catch(() => {});
    URL.revokeObjectURL(url);
    return img;
  }

  /** Recompose les textures de la tête et du corps (traits + peintures). */
  private composite() {
    const b = this.bouille;
    if (!b) return;
    const k = HEAD_TEX / 200;
    const h = this.headCanvas.getContext('2d')!;
    h.imageSmoothingEnabled = false;
    h.fillStyle = colorOf(b.face, SKIN);
    h.fillRect(0, 0, this.headCanvas.width, this.headCanvas.height);
    // Visage : peinture (découpée au contour du visage) puis traits
    h.save();
    h.scale(k, k);
    h.clip(new Path2D(faceOutline(b.face.s)));
    h.drawImage(this.sheets.canvases.face, PAINT_BOX.x, PAINT_BOX.y, PAINT_BOX.s, PAINT_BOX.s);
    h.restore();
    if (this.featuresImg) {
      h.imageSmoothingEnabled = true;
      h.drawImage(this.featuresImg, 0, 0, HEAD_TEX, HEAD_TEX);
      h.imageSmoothingEnabled = false;
    }
    // Arrière de la tête (vu de dos)
    h.drawImage(this.sheets.canvases.head, HEAD_TEX + PAINT_BOX.x * k, PAINT_BOX.y * k, PAINT_BOX.s * k, PAINT_BOX.s * k);
    this.headTex.needsUpdate = true;
    const c = this.bodyCanvas.getContext('2d')!;
    c.imageSmoothingEnabled = false;
    c.clearRect(0, 0, this.bodyCanvas.width, this.bodyCanvas.height);
    c.drawImage(this.sheets.canvases.body, 0, 0, BODY_TEX.w, BODY_TEX.h);
    c.drawImage(this.sheets.canvases.back, BODY_TEX.w, 0, BODY_TEX.w, BODY_TEX.h);
    this.bodyTex.needsUpdate = true;
    for (const f of Object.values(this.flats)) f.tex.needsUpdate = true;
    this.v2.refreshPaint();
  }

  /** Reconstruit le personnage (rapide) ; les images (traits, peintures, corps) se chargent en parallèle. */
  async set(b: BouilleData, opt: Options3D, keepSheets = false): Promise<void> {
    const seq = ++this.seq;
    this.view = opt.view;
    const [img, body] = await Promise.all([this.features(b, opt.expr), loadBody(), keepSheets ? null : this.sheets.load(b), this.v2.ready.then(() => this.v2.setHair(b.hair.s))]);
    if (seq !== this.seq) return;
    this.bouille = b;
    this.featuresImg = img;
    this.topY = b.flatFace || b.flatHead ? 2.3 : 1.45;
    const keep = new Set<THREE.Object3D>(Object.values(this.flats).map((f) => f.mesh));
    for (const o of [...this.headGroup.children]) {
      if (keep.has(o)) continue;
      this.headGroup.remove(o);
      this.dispose3D(o);
    }
    const skin = colorOf(b.face, SKIN);
    this.headMesh = addMesh(this.headGroup, sphericalNormals(shellGeometry(b.face.s), new THREE.Vector3(0, toY(108), -0.35)), toon({ map: this.headTex }));
    withOutline(this.headMesh, this.outlineHead);
    const cw = FACE_SHAPES[b.face.s]?.[0] ?? 58;
    for (const side of [-1, 1]) withOutline(addMesh(this.headGroup, new THREE.SphereGeometry(1, 20, 14), mat(skin, 0.55), [side * (cw / S + 0.02), toY(113), -0.02], [0.11, 0.2, 0.09]), this.outlineHead);
    buildHair(this.headGroup, b, this.outlineHead);
    buildGlasses(this.headGroup, b);
    // Corps : formes Grandeur / Carrure, posé sous le menton
    if (!this.body) {
      this.body = body.clone();
      this.char.add(this.body);
      const o = withOutline(this.body, this.outlineBody);
      o.morphTargetInfluences = this.body.morphTargetInfluences;
      o.morphTargetDictionary = this.body.morphTargetDictionary;
    }
    (this.body.material as THREE.Material).dispose();
    this.body.material = bodyMaterial(skin, shirtOf(b), pantsOf(b), this.bodyTex, this.poseU);
    const dict = this.body.morphTargetDictionary ?? {};
    const inf = this.body.morphTargetInfluences ?? [];
    const hk = b.body.h / 4;
    const wk = b.body.w / 4;
    inf[dict.tall] = Math.max(0, hk);
    inf[dict.short] = Math.max(0, -hk);
    inf[dict.wide] = Math.max(0, wk);
    inf[dict.thin] = Math.max(0, -wk);
    // Pivots de la marche, déplacés comme le corps par Grandeur / Carrure
    const kh = 1 + 0.48 * hk;
    const stretch = (y: number) => -META.neck + (y + META.neck) * kh;
    this.poseU.uHip.value = stretch(META.zones.hipY);
    this.poseU.uKnee.value = stretch(META.zones.kneeY);
    this.poseU.uSh.value.set(META.zones.shX * (1 + 0.4 * wk), stretch(META.zones.shY));
    const chinY = toY(FACE_SHAPES[b.face.s]?.[2] ?? 174);
    this.body.position.y = chinY + 0.28;
    const bottomAt = (v: number, plus: number, minus: number) => (v >= 0 ? META.bottom + (plus - META.bottom) * v : META.bottom + (minus - META.bottom) * -v);
    this.bottom = this.body.position.y + bottomAt(hk, META.variants.tall.bottom, META.variants.short.bottom);
    // Calques du corps : alignés sur le corps (cadre = feuille de peinture élargie)
    const box = META.box;
    for (const k of ['flatBody', 'flatBack'] as const) {
      const m = this.flats[k].mesh;
      const hgt = (box.z1 - box.z0) * 1.1;
      const sy = 1 + Math.max(-0.48, b.body.h * 0.12);
      m.scale.set(1 + b.body.w * 0.05, sy, 1);
      m.position.y = this.body.position.y + 0.25 - (hgt * sy) / 2;
    }
    this.composite();
    this.v2.set(b, opt.expr, img);
    this.frameCamera();
  }

  // ---------- Peinture directement sur le modèle ----------

  /** Point du modèle sous le doigt → feuille et pixel (même projection que l'affichage : voir v2.ts). */
  private hit(clientX: number, clientY: number): { sheet: PaintSheet; x: number; y: number } | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1), this.camera);
    const h = this.ray.intersectObjects(this.v2.targets(), false)[0];
    if (!h || h.faceIndex == null) return null;
    const p = this.v2.restPoint(h);
    if (!p) return null;
    const name = h.object.name;
    if (name === 'head' || name === 'ears' || name === 'nose') {
      const sheet: PaintSheet = name === 'head' && p.z < -0.05 ? 'head' : 'face';
      const xs = sheet === 'head' ? 100 - p.x * 62 : 100 + p.x * 62;
      const ys = 100 - p.y * 74;
      const s = PAINT_SHEETS[sheet];
      return { sheet, x: ((xs - PAINT_BOX.x) / PAINT_BOX.s) * s.w, y: ((ys - PAINT_BOX.y) / PAINT_BOX.s) * s.h };
    }
    if (name.startsWith('hair_')) {
      // Sur les cheveux : calque de la tête (devant / derrière), collé sur les cheveux à l'affichage
      const local = (h.object as THREE.Mesh).worldToLocal(h.point.clone());
      const sheet: PaintSheet = local.z < -0.05 ? 'flatHead' : 'flatFace';
      const xs = sheet === 'flatHead' ? 100 - local.x * 62 : 100 + local.x * 62;
      const ys = 100 - local.y * 74;
      const s = PAINT_SHEETS[sheet];
      return { sheet, x: ((xs - FLAT_HEAD_BOX.x) / FLAT_HEAD_BOX.s) * s.w, y: ((ys - FLAT_HEAD_BOX.y) / FLAT_HEAD_BOX.s) * s.h };
    }
    const back = (h.face?.normal.z ?? 1) < 0;
    const sheet: PaintSheet = back ? 'back' : 'body';
    const ox = p.x * 1.244;
    const oz = (p.y + 0.86) * 1.244;
    const s = PAINT_SHEETS[sheet];
    return { sheet, x: (((back ? -ox : ox) + 1) / 2) * s.w, y: (1 - (oz + 3.15) / 3.25) * s.h };
  }

  private last: { sheet: PaintSheet; x: number; y: number } | null = null;

  /** Trait en cours avec opacité : feuille d'avant le trait + calque du trait, par feuille touchée */
  private stroke = new Map<PaintSheet, { base: ImageData; layer: HTMLCanvasElement }>();

  private layerOf(sheet: PaintSheet) {
    let st = this.stroke.get(sheet);
    if (!st) {
      const c = this.sheets.canvases[sheet];
      const layer = document.createElement('canvas');
      layer.width = c.width;
      layer.height = c.height;
      st = { base: c.getContext('2d')!.getImageData(0, 0, c.width, c.height), layer };
      this.stroke.set(sheet, st);
    }
    return st;
  }

  private dab(sheet: PaintSheet, x: number, y: number, brush: Brush) {
    const s = PAINT_SHEETS[sheet];
    const soft = (brush.opacity ?? 1) < 1;
    const ctx = soft ? this.layerOf(sheet).layer.getContext('2d')! : this.sheets.canvases[sheet].getContext('2d')!;
    // Pinceau rond, à l'échelle des feuilles fines
    const r = Math.max(0.75, (brush.size * PAINT_SCALE) / 2);
    const put = (px: number) => {
      ctx.beginPath();
      ctx.arc(px, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    ctx.save();
    ctx.globalCompositeOperation = brush.color || soft ? 'source-over' : 'destination-out';
    ctx.fillStyle = brush.color ?? '#000';
    put(x);
    if (brush.mirror) put(s.w - x);
    ctx.restore();
  }

  /** Pose les calques du trait (opacité) sur les feuilles touchées. */
  private flushStroke(brush: Brush) {
    for (const [sheet, st] of this.stroke) {
      const ctx = this.sheets.canvases[sheet].getContext('2d')!;
      ctx.putImageData(st.base, 0, 0);
      ctx.save();
      ctx.globalAlpha = brush.opacity ?? 1;
      ctx.globalCompositeOperation = brush.color ? 'source-over' : 'destination-out';
      ctx.drawImage(st.layer, 0, 0);
      ctx.restore();
    }
  }

  /** Peint au point touché ; renvoie la feuille modifiée (ou null si on a touché le vide). */
  paint(clientX: number, clientY: number, brush: Brush, start: boolean): PaintSheet | null {
    if (start) this.stroke.clear();
    const p = this.hit(clientX, clientY);
    if (!p) {
      this.last = null;
      return null;
    }
    const prev = !start && this.last && this.last.sheet === p.sheet ? this.last : null;
    const steps = prev ? Math.max(1, Math.ceil(Math.hypot(p.x - prev.x, p.y - prev.y) / Math.max(1, brush.size * PAINT_SCALE * 0.3))) : 1;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      this.dab(p.sheet, prev ? prev.x + (p.x - prev.x) * t : p.x, prev ? prev.y + (p.y - prev.y) * t : p.y, brush);
    }
    if ((brush.opacity ?? 1) < 1) this.flushStroke(brush);
    this.last = p;
    this.composite();
    return p.sheet;
  }
  endStroke() {
    this.last = null;
    this.stroke.clear();
  }
  /** Redessine après une modification des feuilles (annuler, feuille 2D…). */
  refreshPaint() {
    this.composite();
  }

  /** Image de la Bouille cadrée comme une feuille (fond du dessin 2D) : peinture du corps ou calques. */
  guide(sheet: 'body' | 'back' | 'flatFace' | 'flatHead' | 'flatBody' | 'flatBack'): string {
    const s = PAINT_SHEETS[sheet];
    const box = META.box;
    const head = sheet === 'flatFace' || sheet === 'flatHead';
    const back = sheet === 'back' || sheet === 'flatHead' || sheet === 'flatBack';
    const by = this.body?.position.y ?? 0;
    let cam: THREE.OrthographicCamera;
    if (head) {
      const f = FLAT_HEAD_BOX;
      cam = new THREE.OrthographicCamera(-f.s / 2 / S, f.s / 2 / S, toY(f.y), toY(f.y + f.s), 0.1, 20);
    } else if (sheet === 'flatBody' || sheet === 'flatBack') {
      const m = this.flats[sheet].mesh;
      const w = ((box.x1 - box.x0) * 1.4 * m.scale.x) / 2;
      const h = ((box.z1 - box.z0) * 1.1 * m.scale.y) / 2;
      cam = new THREE.OrthographicCamera(-w, w, m.position.y + h, m.position.y - h, 0.1, 20);
    } else {
      cam = new THREE.OrthographicCamera(box.x0, box.x1, by + box.z1, by + box.z0, 0.1, 20);
    }
    cam.position.set(0, 0, back ? -8 : 8);
    cam.lookAt(0, 0, back ? -9 : 9);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    const saved = {
      head: this.headGroup.visible, body: this.body?.visible ?? true, size: this.renderer.getSize(new THREE.Vector2()), pr: this.renderer.getPixelRatio(),
      morph: [...(this.body?.morphTargetInfluences ?? [])], flats: Object.values(this.flats).map((f) => f.mesh.visible),
    };
    this.char.rotation.y = 0;
    this.char.position.y = 0;
    for (const f of Object.values(this.flats)) f.mesh.visible = false;
    if (sheet === 'body' || sheet === 'back') {
      this.headGroup.visible = false;
      if (this.body?.morphTargetInfluences) this.body.morphTargetInfluences.fill(0);
    }
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(s.w * 3, s.h * 3, false);
    this.draw(cam, false);
    const url = this.canvas.toDataURL('image/png');
    this.headGroup.visible = saved.head;
    Object.values(this.flats).forEach((f, i) => (f.mesh.visible = saved.flats[i]));
    if (this.body?.morphTargetInfluences) saved.morph.forEach((v, i) => (this.body!.morphTargetInfluences![i] = v));
    this.renderer.setPixelRatio(saved.pr);
    this.renderer.setSize(saved.size.x, saved.size.y, false);
    return url;
  }

  private tick() {
    this.shownYaw += (this.yaw - this.shownYaw) * 0.2;
    const t = (performance.now() - this.t0) / 1000;
    const sway = this.idle ? 1 : 0;
    this.char.rotation.y = this.shownYaw + Math.sin(t * 0.8) * 0.04 * sway;
    this.char.position.y = Math.sin(t * 1.6) * 0.015 * sway;
    this.char.rotation.x = this.pitch;
    this.applyNav();
    this.draw();
  }

  /** Image fixe (PNG en data URL) de la Bouille : vue, expression, rotation, taille en pixels. */
  async still(b: BouilleData, opt: Options3D & { yaw?: number; w: number; h: number; background?: string | null }): Promise<string> {
    await this.set(b, { view: opt.view, expr: opt.expr });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(opt.w, opt.h, false);
    this.camera.aspect = opt.w / opt.h;
    this.frameCamera();
    this.char.rotation.y = opt.yaw ?? 0;
    this.char.position.y = 0;
    this.renderer.setClearColor(opt.background ?? 0x000000, opt.background ? 1 : 0);
    this.draw();
    return this.canvas.toDataURL('image/png');
  }

  /** Applique une pose (voir poses.ts) ; sans argument, revient à la pose de base. */
  private applyPose(p: Pose | null, yaw: number) {
    const u = this.poseU;
    u.uPose.value = p ? 1 : 0;
    u.uLeg.value.fromArray(p?.leg ?? [0, 0]);
    u.uKneeA.value.fromArray(p?.knee ?? [0, 0]);
    u.uArmX.value.fromArray(p?.armX ?? [0, 0]);
    u.uArmZ.value.fromArray(p?.armZ ?? [0, 0]);
    this.char.rotation.y = yaw + (p?.rotY ?? 0);
    this.char.position.y = p?.y ?? 0;
    this.headGroup.rotation.set(p?.headX ?? 0, 0, p?.headZ ?? 0);
    this.v2.pose(p);
  }

  /**
   * Planche d'animation (data URL) : une ligne par rotation, `frames` images par ligne (t = f / frames).
   * Rendue une seule fois puis jouée en CSS : rien à calculer pendant que les Bouilles bougent.
   * `above` : hauteur en plus au-dessus du cadre habituel (fraction de h), pour les sauts et les bras levés ;
   * le cadre habituel reste en bas de chaque image, à l'identique de l'image fixe.
   */
  async animSheet(
    b: BouilleData,
    opt: { expr: Expression; yaws: number[]; frames: number; w: number; h: number; above?: number; pose: (t: number, yaw: number) => Pose },
  ): Promise<string> {
    await this.set(b, { view: 'full', expr: opt.expr });
    const { w, h, frames, yaws } = opt;
    const extra = Math.round(h * (opt.above ?? 0));
    const fh = h + extra;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(w, fh, false);
    this.camera.aspect = w / h;
    this.frameCamera();
    if (extra) this.camera.setViewOffset(w, h, 0, -extra, w, fh);
    this.renderer.setClearColor(0x000000, 0);
    const out = document.createElement('canvas');
    out.width = w * frames;
    out.height = fh * yaws.length;
    const ctx = out.getContext('2d')!;
    try {
      yaws.forEach((yaw, row) => {
        for (let f = 0; f < frames; f++) {
          this.applyPose(opt.pose(f / frames, yaw), yaw);
          this.draw();
          ctx.drawImage(this.canvas, f * w, row * fh, w, fh);
        }
      });
    } finally {
      this.applyPose(null, 0);
      this.camera.clearViewOffset();
    }
    return out.toDataURL('image/webp');
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.dispose3D(this.char);
    this.headTex.dispose();
    this.bodyTex.dispose();
    this.renderer.dispose();
  }
}

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

