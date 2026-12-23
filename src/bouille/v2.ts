import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { FLAT_HEAD_BOX, GLASS, HAIR, HAT, PAINT_BOX, SKIN, colorOf, pantsOf, shirtOf, type BouilleData, type PaintSheet } from './model';
import { renderBouille, type Expression } from './render';
import { eyesOf, layoutOf, type FeatureLayout, type HeadShape } from './tetes';
import { NOSES } from './noses';
import { GOLD, HAT_W, hatSpot, LEAF, RED, STRAW } from './hats';
import { hatGeometry, type HatTone } from './hats3d';
import type { Pose } from './poses';
import B3 from './bouille3.json';

/**
 * Bouille v2 : personnage 3D au rendu « jouet » de la référence (docs/bouille-refs/01).
 * - Corps : public/models/bouille3/corps.glb (tools/bouille/corps.py), pièces rigides animées en bloc.
 * - Tête, oreilles, coiffures, lunettes, barbes, moustaches : public/models/bouille3/ (tools/meshy/extraire.py),
 *   tirés des planches Meshy. Les 12 formes de tête sont des cartes radiales (rayon selon la direction) ; chaque
 *   pièce est recalée sur la tête moyenne et suit la forme choisie en se décalant le long des rayons.
 * - Traits du visage : le dessin 2D (render.ts, yeux de eyes.ts) placé sur la tête par projection de face.
 * Rendu : deux tons chauds, ombres portées (carte d'ombre refaite à chaque image), reflets satinés sur les mèches,
 * occlusion cuite (couleurs de sommets), contour brun à épaisseur constante.
 * Repère : unité = demi-largeur du crâne ; centre de la tête en (0, 0, 0) ; la Bouille regarde vers +z.
 */

/** Corps (tools/bouille/corps.py) : hauteur du sol, épaules et hanches (côté x > 0) */
const GROUND = -2.58;
const PIVOT = { arm: [0.33, -1.1, 0.13], leg: [0.218, -1.88, 0.1] } as const;

// ---------- Matières ----------

/** Zones (canal rouge des couleurs de sommets : (zone + 0,5) / 8) */
const ZONE_SKIN = 0, ZONE_NOSE = 1, ZONE_HAIR = 2, ZONE_SHIRT = 3, ZONE_PANTS = 4, ZONE_SHOE = 5, ZONE_FRAME = 6, ZONE_WHITE = 7, ZONE_BEARD = 8;
const ZONES = 9;
/** Tons des accessoires de tête → zones du shader (leur matière a ses propres couleurs) */
const HAT_ZONES: Record<HatTone, number> = { main: ZONE_SHIRT, dark: ZONE_PANTS, light: ZONE_SHOE, white: ZONE_WHITE, gold: ZONE_FRAME, accent: ZONE_NOSE };

export interface V2Uniforms {
  uColors: { value: THREE.Color[] };
  uShadow: { value: THREE.Color[] };
  uLight: { value: THREE.Vector3 };
  uFace: { value: THREE.Texture | null };
  uUseFace: { value: number };
  uHairline: { value: number };
  uHairDeep: { value: THREE.Color };
  uHL: { value: THREE.Vector3 };
  uShaved: { value: number };
  uSFace: { value: THREE.Texture | null };
  uSHead: { value: THREE.Texture | null };
  uSBody: { value: THREE.Texture | null };
  uSBack: { value: THREE.Texture | null };
  uPB: { value: THREE.Vector3 };
  uShadowT: { value: THREE.Texture | null };
  uShadowM: { value: THREE.Matrix4 };
  uShadowOn: { value: number };
}

const vert = /* glsl */ `
attribute vec4 color;
attribute vec3 rest;
varying vec3 vR;
varying vec3 vRN;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec3 vP;
varying vec3 vS;
varying vec3 vV;
uniform mat4 uShadowM;
void main() {
  vC = color.rgb;
  vP = position;
  vR = rest;
  vRN = normal;
  vUv = uv;
  vN = normalize(normalMatrix * normal);
  // Place du point dans la carte d'ombre, décalé le long de la normale (pas de rayures sur les surfaces rasantes)
  vec4 w = modelMatrix * vec4(position, 1.0);
  vec3 wn = normalize(mat3(modelMatrix) * normal);
  vS = (uShadowM * vec4(w.xyz + wn * 0.035, 1.0)).xyz * 0.5 + 0.5;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vV = -mv.xyz;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform vec3 uColors[${ZONES}];
uniform vec3 uShadow[${ZONES}];
uniform vec3 uLight;
uniform sampler2D uFace;
uniform float uUseFace;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec3 vP;
uniform float uHairline;
uniform vec3 uHairDeep;
uniform vec3 uHL;
uniform float uShaved;
varying vec3 vS;
varying vec3 vV;
uniform sampler2D uShadowT;
uniform float uShadowOn;
/** Part de lumière reçue (0 à 1) : ombre portée des mèches sur le front, de la tête sur le pull, des bras… */
float sunlit() {
  if (uShadowOn < 0.5) return 1.0;
  float s = 0.0;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
    float d = texture2D(uShadowT, vS.xy + vec2(float(i), float(j)) * 0.0016).r;
    s += step(vS.z - 0.0035, d);
  }
  return smoothstep(0.15, 0.85, s / 9.0);
}
varying vec3 vR;
varying vec3 vRN;
// Peintures (feuilles de l'éditeur) : 1 = tête (visage devant, arrière de la tête derrière), 2 = corps, 3 = oreilles/nez
uniform float uPart;
uniform sampler2D uSFace;
uniform sampler2D uSHead;
uniform sampler2D uSBody;
uniform sampler2D uSBack;
uniform vec3 uPB; // cadre de la peinture du visage (repère 2D : x, y, taille)
vec4 sheet(sampler2D t, vec2 st) {
  if (st.x < 0.0 || st.y < 0.0 || st.x > 1.0 || st.y > 1.0) return vec4(0.0);
  return texture2D(t, st);
}
vec4 paintAt() {
  if (uPart > 0.5 && uPart < 1.5 || uPart > 2.5) {
    // Repère 2D de la tête : x = 100 + 62·x, y = 100 − 74·y
    float ys = 100.0 - vR.y * 74.0;
    bool back = uPart < 1.5 && vR.z < -0.05;
    float xs = back ? 100.0 - vR.x * 62.0 : 100.0 + vR.x * 62.0;
    vec2 st = vec2((xs - uPB.x) / uPB.z, (ys - uPB.y) / uPB.z);
    return back ? sheet(uSHead, st) : sheet(uSFace, st);
  }
  if (uPart > 1.5) {
    // Corps : même cadre que l'ancien corps (x −1..1, z −3,15..0,1, cou à z = 0)
    float ox = vR.x * 1.244;
    float oz = (vR.y + 0.86) * 1.244;
    bool back = vRN.z < 0.0;
    vec2 st = vec2(((back ? -ox : ox) + 1.0) / 2.0, 1.0 - (oz + 3.15) / 3.25);
    return back ? sheet(uSBack, st) : sheet(uSBody, st);
  }
  return vec4(0.0);
}
void main() {
  // Zone 8 (barbes) : canal rouge saturé à 1, que l'interpolation peut ramener juste sous 1
  int z = vC.r > 0.97 ? 8 : int(floor(vC.r * 8.0));
  vec3 lit = uColors[0]; vec3 sh = uShadow[0];
  if (z == 1) { lit = uColors[1]; sh = uShadow[1]; }
  else if (z == 2) { lit = uColors[2]; sh = uShadow[2]; }
  else if (z == 3) { lit = uColors[3]; sh = uShadow[3]; }
  else if (z == 4) { lit = uColors[4]; sh = uShadow[4]; }
  else if (z == 5) { lit = uColors[5]; sh = uShadow[5]; }
  else if (z == 6) { lit = uColors[6]; sh = uShadow[6]; }
  else if (z == 7) { lit = uColors[7]; sh = uShadow[7]; }
  else if (z >= 8) { lit = uColors[8]; sh = uShadow[8]; }
  bool hairy = z == 2 || z >= 8;
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 view = normalize(vV);
  float ndl = dot(n, normalize(uLight));
  // Deux tons, bord doux ; l'intérieur des mèches (faces de dos) reste à l'ombre
  float k = gl_FrontFacing ? smoothstep(-0.02, 0.16, ndl) : 0.0;
  // Occlusion cuite : assombrit les creux (entre les mèches, sous la tête, sous les bras)
  float ao = vC.g;
  k *= smoothstep(0.35, 0.85, ao);
  // Ombre portée : franche sur la peau et les vêtements, plus légère entre les mèches
  k *= mix(hairy ? 0.45 : 0.0, 1.0, sunlit());
  // Lumière renvoyée par le sol dans les ombres, limite ombre / lumière un peu plus chaude sur la peau
  vec3 dim = sh * (1.0 + 0.10 * smoothstep(0.1, -0.8, n.y));
  vec3 col = mix(dim, lit, k);
  if (z <= 1) col += vec3(0.055, -0.012, -0.02) * 4.0 * k * (1.0 - k);
  col *= mix(0.72, 1.0, smoothstep(0.15, 0.7, ao));
  // Reflets : satinés sur le dessus des mèches, liseré clair du côté opposé à la lumière
  vec3 hv = normalize(normalize(vec3(-0.28, 0.86, 0.42)) + view);
  float gloss = smoothstep(0.945, 0.975, dot(n, hv));
  if (hairy) col = mix(col, lit * 1.45 + vec3(0.05, 0.04, 0.03), gloss * 0.5 * k * vC.b);
  float edge = 1.0 - max(dot(n, view), 0.0);
  float rim = smoothstep(0.62, 0.80, edge) * smoothstep(0.15, 0.55, dot(n, normalize(vec3(0.85, 0.35, -0.2))));
  if (gl_FrontFacing) col += (lit * 0.35 + 0.05) * rim * (hairy ? 0.55 : 0.4) * ao;
  // Montures : reflet net sur le dessus
  if (z == 6) col += vec3(0.22) * smoothstep(0.55, 0.75, ndl);
  // Peinture de l'éditeur, ombrée comme la surface
  vec4 pt = paintAt();
  col = mix(col, pt.rgb * mix(0.8, 1.0, k), pt.a);
  // Sillons entre les mèches (canal bleu) : traits sombres comme sur les planches (cheveux, barbes)
  col = mix(col, sh * (hairy ? 0.62 : 0.86), 1.0 - vC.b);
  if (uUseFace > 0.5) {
    // Cuir chevelu au-dessus de la lisière : couleur sombre des cheveux (rien ne transparaît entre les mèches)
    vec3 q = normalize(vP);
    float th = degrees(acos(clamp(q.y, -1.0, 1.0)));
    float ph = degrees(atan(abs(q.x), q.z));
    float hl = ph < 40.0 ? uHL.x : ph < 95.0 ? uHL.x + (ph - 40.0) / 55.0 * (uHL.y - uHL.x) : ph < 120.0 ? uHL.y + (ph - 95.0) / 25.0 * min(6.0, uHL.z - uHL.y) : ph < 155.0 ? uHL.y + min(6.0, uHL.z - uHL.y) + (ph - 120.0) / 35.0 * (uHL.z - uHL.y - min(6.0, uHL.z - uHL.y)) : uHL.z;
    // Rasé : la couleur des cheveux sur la peau, jusqu'à la lisière ; sinon cuir chevelu sombre sous les mèches
    if (uShaved > 0.5) col = mix(col, mix(col, uHairDeep * 1.7, 0.7), smoothstep(hl + 1.0, hl - 3.0, th));
    else if (uHairline > 0.5 && th < hl - 18.0) col = uHairDeep;
    vec4 f = texture2D(uFace, vUv);
    f.a *= smoothstep(0.0, 0.12, vP.z);
    // Traits du visage : posés sur la peau, à peine ombrés
    col = mix(col, f.rgb * mix(0.86, 1.0, k), f.a);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const outVert = /* glsl */ `
uniform float uOutPx;
uniform vec2 uRes;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec3 n = normalMatrix * normal;
  vec4 c = projectionMatrix * vec4(n, 0.0);
  float l = length(c.xy);
  if (l > 1e-5) p.xy += c.xy / l * uOutPx * 2.0 / uRes * p.w;
  p.z += 0.004 * p.w;
  gl_Position = p;
}`;
const outFrag = /* glsl */ `
uniform vec3 uInk;
void main() { gl_FragColor = vec4(uInk, 1.0);
  #include <colorspace_fragment>
}`;

/** Verres des lunettes : teinte transparente, bord plus opaque, reflet. */
const lensVert = /* glsl */ `
varying vec3 vN;
varying vec3 vV;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal);
  vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const lensFrag = /* glsl */ `
uniform vec3 uTint;
uniform float uAlpha;
varying vec3 vN;
varying vec3 vV;
void main() {
  vec3 n = normalize(vN);
  if (!gl_FrontFacing) n = -n;
  vec3 v = normalize(vV);
  float f = 1.0 - abs(dot(n, v));
  float sp = pow(max(dot(reflect(-v, n), normalize(vec3(-0.4, 0.7, 0.6))), 0.0), 24.0);
  vec3 col = mix(uTint, vec3(1.0), clamp(sp + f * 0.25, 0.0, 1.0));
  gl_FragColor = vec4(col, clamp(uAlpha + f * f * 0.3 + sp * 0.7, 0.0, 0.95));
  #include <colorspace_fragment>
}`;

/** Ombre propre à chaque couleur : plus sombre et plus chaude (comme sur la référence). */
function shadowOf(c: THREE.Color, zone: number): THREE.Color {
  const k = zone === ZONE_NOSE ? [0.85, 0.72, 0.7] : zone === ZONE_HAIR || zone === ZONE_BEARD ? [0.66, 0.54, 0.52] : zone === ZONE_SHIRT ? [0.9, 0.84, 0.74]
    : zone === ZONE_SHOE ? [0.78, 0.68, 0.64] : zone === ZONE_PANTS ? [0.8, 0.8, 0.86] : zone === ZONE_FRAME ? [0.55, 0.52, 0.52] : zone === ZONE_WHITE ? [0.8, 0.8, 0.86] : [0.83, 0.72, 0.71];
  return new THREE.Color(c.r * k[0], c.g * k[1], c.b * k[2]);
}

/** Calque three.js des pièces qui portent une ombre */
const SHADOW_LAYER = 1;

// ---------- Têtes : cartes radiales ----------

const H = B3.heads;
export const HEAD_COUNT = H.shapes.length;
type Shape = HeadShape;

/** Rayon de la tête selon la direction (θ depuis le haut, φ : 0 devant, +π/2 vers +x), lu dans une carte NT × NP. */
export class RadialMap {
  constructor(readonly r: Float32Array) {}
  static parse(buf: ArrayBuffer): RadialMap {
    const q = new Uint16Array(buf);
    const r = new Float32Array(q.length);
    for (let i = 0; i < q.length; i++) r[i] = H.R0 + (q[i] / 65535) * (H.R1 - H.R0);
    return new RadialMap(r);
  }
  private v(i: number, j: number): number {
    const NP = H.NP;
    i = Math.min(H.NT - 1, Math.max(0, i));
    return this.r[i * NP + (((j % NP) + NP) % NP)];
  }
  /** Interpolation bilinéaire */
  at(th: number, ph: number): number {
    const fi = Math.min(H.NT - 1, Math.max(0, (th / Math.PI) * H.NT - 0.5));
    const fj = ((ph + Math.PI) / (2 * Math.PI)) * H.NP;
    const i0 = Math.floor(fi), j0 = Math.floor(fj);
    const ti = fi - i0, tj = fj - j0;
    const a = this.v(i0, j0) * (1 - tj) + this.v(i0, j0 + 1) * tj;
    const b = this.v(i0 + 1, j0) * (1 - tj) + this.v(i0 + 1, j0 + 1) * tj;
    return a * (1 - ti) + b * ti;
  }
  /** Interpolation bicubique (Catmull-Rom) : surface lisse pour le maillage de la tête */
  smooth(th: number, ph: number): number {
    const fi = Math.min(H.NT - 1, Math.max(0, (th / Math.PI) * H.NT - 0.5));
    const fj = ((ph + Math.PI) / (2 * Math.PI)) * H.NP;
    const i0 = Math.floor(fi), j0 = Math.floor(fj);
    const ti = fi - i0, tj = fj - j0;
    const cr = (p0: number, p1: number, p2: number, p3: number, t: number) =>
      p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
    const row = (i: number) => cr(this.v(i, j0 - 1), this.v(i, j0), this.v(i, j0 + 1), this.v(i, j0 + 2), tj);
    return cr(row(i0 - 1), row(i0), row(i0 + 1), row(i0 + 2), ti);
  }
  /** Rayon dans la direction du point (x, y, z) */
  dir(x: number, y: number, z: number): number {
    const l = Math.hypot(x, y, z) || 1;
    return this.at(Math.acos(Math.min(1, Math.max(-1, y / l))), Math.atan2(x, z));
  }
  /** Profondeur (z) de la surface de devant au point (x, y) vu de face. */
  frontZ(x: number, y: number): number {
    let lo = 0, hi = 2;
    for (let i = 0; i < 24; i++) {
      const z = (lo + hi) / 2;
      if (Math.hypot(x, y, z) < this.dir(x, y, z)) lo = z;
      else hi = z;
    }
    return (lo + hi) / 2;
  }
}

/**
 * Profil plus rond que celui des planches 3D (très plates d'avant en arrière, menton qui avance, arrière du crâne en
 * biais) : la profondeur est corrigée selon la hauteur, la vue de face ne change pas.
 */
function depthAt(y: number, z: number): number {
  const front = 1.2 - 0.36 / (1 + Math.exp((y + 0.76) / 0.16));
  const back = 1.14 + 0.48 / (1 + Math.exp((y + 0.32) / 0.15));
  const w = smooth((z + 0.3) / 0.6);
  return back * (1 - w) + front * w;
}
function rounder(m: RadialMap): RadialMap {
  const out = new Float32Array(m.r.length);
  for (let i = 0; i < H.NT; i++) {
    const th = ((i + 0.5) / H.NT) * Math.PI;
    for (let j = 0; j < H.NP; j++) {
      const ph = (j / H.NP) * 2 * Math.PI - Math.PI;
      const x = Math.sin(th) * Math.sin(ph), y = Math.cos(th), z = Math.sin(th) * Math.cos(ph);
      // Rayon r tel que le point, ramené à la profondeur d'origine, soit sur l'ancienne surface
      let lo = 0.2, hi = 2.4;
      for (let n = 0; n < 18; n++) {
        const r = (lo + hi) / 2;
        const q = (z * r) / depthAt(y * r, z * r);
        if (Math.hypot(x * r, y * r, q) < m.dir(x * r, y * r, q)) lo = r;
        else hi = r;
      }
      out[i * H.NP + j] = (lo + hi) / 2;
    }
  }
  return new RadialMap(out);
}

const url = (f: string) => new URL(`models/bouille3/${f}`, document.baseURI).href;

const mapCache = new Map<string, Promise<RadialMap>>();
function loadMap(name: string): Promise<RadialMap> {
  let p = mapCache.get(name);
  if (!p) {
    p = fetch(url(`tete_${name}.bin`)).then((r) => {
      if (!r.ok) throw new Error(`tete_${name}`);
      return r.arrayBuffer();
    }).then(RadialMap.parse);
    p.catch(() => mapCache.delete(name));
    mapCache.set(name, p);
  }
  return p;
}

/** Couleurs de sommets d'une zone unie (pas d'occlusion, pas de sillon). */
function zoneColors(n: number, zone: number): THREE.BufferAttribute {
  const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set([(zone + 0.5) / 8, 1, 1], i * 3);
  return new THREE.BufferAttribute(c, 3);
}

/** Projection de face de la texture du visage : carré de ±1,3 autour du centre de la tête. */
const FACE_BOX = 1.3;

/** Maillage de la tête : grille (θ, φ) deux fois plus fine que la carte, pôles en éventail. */
function headGeometry(m: RadialMap): THREE.BufferGeometry {
  const U = 2;
  const nt = H.NT * U, np = H.NP * U;
  const n = nt * np + 2;
  const pos = new Float32Array(n * 3);
  const put = (k: number, th: number, ph: number, r: number) => {
    const s = Math.sin(th);
    pos[k * 3] = r * s * Math.sin(ph);
    pos[k * 3 + 1] = r * Math.cos(th);
    pos[k * 3 + 2] = r * s * Math.cos(ph);
  };
  let top = 0, bottom = 0;
  for (let i = 0; i < nt; i++) {
    const th = ((i + 0.5) / nt) * Math.PI;
    for (let j = 0; j < np; j++) {
      const ph = (j / np) * 2 * Math.PI - Math.PI;
      const r = m.smooth(th, ph);
      put(i * np + j, th, ph, r);
      if (i === 0) top += r / np;
      if (i === nt - 1) bottom += r / np;
    }
  }
  const P = nt * np, Q = P + 1;
  put(P, 0, 0, top);
  put(Q, Math.PI, 0, bottom);
  const idx: number[] = [];
  for (let i = 0; i < nt - 1; i++) {
    for (let j = 0; j < np; j++) {
      const a = i * np + j, b = i * np + ((j + 1) % np), c = a + np, d = b + np;
      idx.push(a, c, b, b, c, d);
    }
  }
  for (let j = 0; j < np; j++) {
    idx.push(P, j, (j + 1) % np);
    const a = (nt - 1) * np;
    idx.push(a + j, Q, a + ((j + 1) % np));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const uv = new Float32Array(n * 2);
  for (let k = 0; k < n; k++) {
    uv[k * 2] = 0.5 + pos[k * 3] / (2 * FACE_BOX);
    uv[k * 2 + 1] = 0.5 - pos[k * 3 + 1] / (2 * FACE_BOX);
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', zoneColors(n, ZONE_SKIN));
  g.setAttribute('rest', new THREE.BufferAttribute(pos.slice(), 3));
  return g;
}

const headCache = new Map<number, Promise<{ map: RadialMap; geo: THREE.BufferGeometry }>>();
function loadHead(k: number) {
  let p = headCache.get(k);
  if (!p) {
    p = loadMap(String(k)).then(rounder).then((map) => ({ map, geo: headGeometry(map) }));
    p.catch(() => headCache.delete(k));
    headCache.set(k, p);
  }
  return p;
}

// ---------- Pièces (glTF) ----------

const gltfCache = new Map<string, Promise<Map<string, THREE.BufferGeometry>>>();
/** Géométries d'un fichier glTF, par nom de pièce (repère du fichier appliqué). */
function loadGltf(href: string): Promise<Map<string, THREE.BufferGeometry>> {
  let p = gltfCache.get(href);
  if (!p) {
    p = new GLTFLoader().loadAsync(href).then((g) => {
      const out = new Map<string, THREE.BufferGeometry>();
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh) out.set(m.name, m.geometry.clone().applyMatrix4(m.matrixWorld));
      });
      return out;
    });
    p.catch(() => gltfCache.delete(href));
    gltfCache.set(href, p);
  }
  return p;
}
const piece = (file: string, name: string) => loadGltf(url(file)).then((m) => m.get(name) ?? null).catch(() => null);

/** Normales en flottants (le fichier les range sur 8 bits) : le corps se déforme en les relisant. */
function floatNormals(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const a = g.getAttribute('normal');
  const out = new Float32Array(a.count * 3);
  for (let i = 0; i < a.count; i++) out.set([a.getX(i), a.getY(i), a.getZ(i)], i * 3);
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
  return g;
}

let modelP: Promise<THREE.Group> | null = null;
function loadModel(): Promise<THREE.Group> {
  modelP ??= new GLTFLoader().loadAsync(url('corps.glb')).then((g) => g.scene);
  return modelP;
}

/**
 * Pièce recalée sur la tête moyenne → tête `to` : chaque sommet glisse le long de son rayon de l'écart entre
 * les deux têtes dans sa direction. `flip` : coiffure en miroir (x → −x, faces retournées).
 */
function fitRadial(src: THREE.BufferGeometry, from: RadialMap, to: RadialMap, flip: boolean): THREE.BufferGeometry {
  const g = src.clone();
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = (flip ? -1 : 1) * p.getX(i), y = p.getY(i), z = p.getZ(i);
    const l = Math.hypot(x, y, z) || 1;
    const k = (l + to.dir(x, y, z) - from.dir(x, y, z)) / l;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  if (flip) mirrorRest(g);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
/** Après x → −x : normales en miroir, faces retournées */
function mirrorRest(g: THREE.BufferGeometry) {
  const nrm = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
  if (nrm) for (let i = 0; i < nrm.count; i++) nrm.setX(i, -nrm.getX(i));
  const ix = g.getIndex();
  if (ix) {
    for (let t = 0; t + 2 < ix.count; t += 3) {
      const b = ix.getX(t + 1);
      ix.setX(t + 1, ix.getX(t + 2));
      ix.setX(t + 2, b);
    }
  }
}

const mean = (f: (s: Shape) => number) => H.shapes.reduce((t, s) => t + f(s), 0) / H.shapes.length;
/** Bouche moyenne (les moustaches sont posées dessus) */
const MOUTH_Y = mean((s) => s.mouth[1]);

/**
 * Lunettes : pièce rigide. Largeur mise à celle de la tête au niveau des yeux, avant posé sur le visage
 * (l'arrière des branches suit moins, pour rester sur les oreilles).
 */
function fitGlasses(src: THREE.BufferGeometry, from: RadialMap, to: RadialMap, s: Shape): THREE.BufferGeometry {
  const g = src.clone();
  const e = eyesOf(s);
  const th = Math.acos(e.y / 0.95);
  const sx = (to.at(th, Math.PI / 2) + to.at(th, -Math.PI / 2)) / (from.at(th, Math.PI / 2) + from.at(th, -Math.PI / 2));
  const dz = (to.frontZ(e.x, e.y) + to.frontZ(-e.x, e.y) - from.frontZ(e.x, e.y) - from.frontZ(-e.x, e.y)) / 2;
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const w = THREE.MathUtils.smoothstep(z, -0.2, 0.4);
    p.setXYZ(i, p.getX(i) * sx, p.getY(i) + e.y - EYE_Y0, z + dz * (0.35 + 0.65 * w));
  }
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}
/** Avancée de la tête par rapport au corps */
const HEAD_Z = 0.12;
/** Hauteur des yeux de la tête moyenne (repère de recalage des pièces) */
const EYE_Y0 = -0.126;

/** Petit cache des pièces recalées (forme × pièce × miroir) */
const fitted = new Map<string, Promise<THREE.BufferGeometry | null>>();
function cached(key: string, make: () => Promise<THREE.BufferGeometry | null>) {
  let p = fitted.get(key);
  if (!p) {
    p = make();
    fitted.set(key, p);
    if (fitted.size > 48) fitted.delete(fitted.keys().next().value!);
  }
  return p;
}

// ---------- Visage (texture) ----------

const FACE = 1024;
/** Repère de la texture : x = 100 + T·x, y = 100 − T·y (200 × 200, comme le dessin 2D) */
const T = 200 / (2 * FACE_BOX);

/** Place des traits sur une forme de tête (repère de la texture). */
export const faceLayout = (k: number): FeatureLayout => layoutOf(k, T);

/** Traits du visage (SVG du rendu 2D) en image, pour la texture. */
async function featureImage(b: BouilleData, expr: Expression): Promise<HTMLImageElement | null> {
  const svg = renderBouille({ ...b, paint: undefined }, { featuresOnly: true, noPaint: true, expr, layout: faceLayout(b.face.s) })
    .replace('width="100%" height="100%"', `width="${FACE}" height="${FACE}"`);
  const src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = src;
    await img.decode();
    return img;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(src);
  }
}

/** Barbes de trois jours : masques en niveaux de gris (blanc = poils) → canevas blanc à transparence. */
const stubbleCache = new Map<number, Promise<HTMLCanvasElement | null>>();
function loadStubble(n: number): Promise<HTMLCanvasElement | null> {
  let p = stubbleCache.get(n);
  if (!p) {
    p = new Promise<HTMLImageElement>((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = rej;
      img.src = url(`stubble_${n}.png`);
    }).then((img) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height);
      for (let i = 0; i < d.data.length; i += 4) {
        d.data[i + 3] = d.data[i];
        d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
      }
      ctx.putImageData(d, 0, 0);
      return c;
    }).catch(() => null);
    stubbleCache.set(n, p);
  }
  return p;
}

type BeardInfo = { paint: boolean; box?: number[] };
const BEARDS = B3.beards.beard as Record<string, BeardInfo>;
type HairInfo = { hl: number[]; shaved: boolean; geo: boolean; top: number; bottom?: number };
const HAIRS = B3.hair as Record<string, HairInfo>;
type GlassInfo = { frame: string; tint: string; alpha: number };
const GLASSES = B3.glasses as Record<string, GlassInfo>;

// ---------- Personnage ----------

/** Personnage v2 prêt à rendre : groupe three.js, pièces animables, matières partagées. */
export class BouilleV2 {
  root = new THREE.Group();
  private head = new THREE.Group();
  private pivots: Record<'arm_L' | 'arm_R' | 'leg_L' | 'leg_R', THREE.Group> = {} as never;
  /** Haut de la coiffure (pour le cadrage : afro, chignons…) */
  top = 1.05;
  /** Bas de la tête (menton) */
  chin = -1.2;
  /** Demi-largeur de la tête et de ce qu'elle porte (pour le cadrage : couettes, cheveux bouffants…) */
  half = 1.2;
  /** Haut des calques plats de la tête (0 s'il n'y en a pas) */
  flatTop = 0;
  private faceCanvas = document.createElement('canvas');
  private faceTex: THREE.CanvasTexture;
  u: V2Uniforms;
  outlineU = { uOutPx: { value: 1.6 }, uRes: { value: new THREE.Vector2(1, 1) }, uInk: { value: new THREE.Color('#1e120d') } };
  private mat: THREE.ShaderMaterial;
  private mustMat: THREE.ShaderMaterial;
  private hatMat: THREE.ShaderMaterial;
  private hatColors = Array.from({ length: ZONES }, () => new THREE.Color());
  private hatShadow = Array.from({ length: ZONES }, () => new THREE.Color());
  private hat: THREE.Mesh;
  private mustColors = Array.from({ length: ZONES }, () => new THREE.Color());
  private mustShadow = Array.from({ length: ZONES }, () => new THREE.Color());
  private faceMat: THREE.ShaderMaterial;
  private bodyMat: THREE.ShaderMaterial;
  private earMat: THREE.ShaderMaterial;
  private outMat: THREE.ShaderMaterial;
  private lensU = { uTint: { value: new THREE.Color() }, uAlpha: { value: 0.2 } };
  private sheetTex = {} as Record<PaintSheet, THREE.CanvasTexture>;
  private flats: THREE.Mesh[] = [];
  private flatBody: THREE.Mesh[] = [];
  private flatTex: THREE.CanvasTexture[] = [];
  private headMesh: THREE.Mesh;
  private ears: THREE.Mesh;
  private nose: THREE.Mesh;
  private noseBase = noseBall();
  private hair: THREE.Mesh;
  private beard: THREE.Mesh;
  private must: THREE.Mesh;
  private glasses = new THREE.Group();
  private frame: THREE.Mesh;
  private lens: THREE.Mesh;
  private seq = 0;
  /** Carte d'ombre : la Bouille vue depuis la lumière (profondeur seule) */
  private shadow = new THREE.WebGLRenderTarget(1024, 1024, { depthTexture: new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType) });
  private sunCam = new THREE.OrthographicCamera(-2.35, 2.35, 2.35, -2.35, 0.1, 12);
  private sunMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
  /** Pièces du corps et ce qu'il faut pour les déformer (Grandeur, Carrure) */
  private limbs: Limb[] = [];
  /** Grandeur et Carrure appliquées (crans −4…4) */
  shape = { h: 0, w: 0 };
  /** Bas des chaussures (repère three) : bouge avec la Grandeur */
  ground = GROUND;
  /** Pièces peignables (pour viser au pinceau) */
  paintable: THREE.Mesh[] = [];
  ready: Promise<void>;

  /** `sheets` : feuilles de peinture de l'éditeur (canevas partagés avec Bouille3D). */
  constructor(sheets?: Record<PaintSheet, HTMLCanvasElement>) {
    this.faceCanvas.width = this.faceCanvas.height = FACE;
    this.faceTex = new THREE.CanvasTexture(this.faceCanvas);
    this.faceTex.colorSpace = THREE.SRGBColorSpace;
    this.faceTex.flipY = false;
    this.faceTex.anisotropy = 4;
    const colors = Array.from({ length: ZONES }, () => new THREE.Color());
    this.u = {
      uColors: { value: colors },
      uShadow: { value: colors.map((c) => c.clone()) },
      uLight: { value: new THREE.Vector3(-0.3, 0.8, 0.5).normalize() },
      uFace: { value: this.faceTex },
      uUseFace: { value: 0 },
      uHairline: { value: 1 },
      uHairDeep: { value: new THREE.Color() },
      uHL: { value: new THREE.Vector3(70, 100, 147) },
      uShaved: { value: 0 },
      uSFace: { value: null }, uSHead: { value: null }, uSBody: { value: null }, uSBack: { value: null },
      uPB: { value: new THREE.Vector3(PAINT_BOX.x, PAINT_BOX.y, PAINT_BOX.s) },
      uShadowT: { value: this.shadow.depthTexture },
      uShadowM: { value: new THREE.Matrix4() },
      uShadowOn: { value: 0 },
    };
    if (sheets) {
      for (const k of Object.keys(sheets) as PaintSheet[]) {
        const t = new THREE.CanvasTexture(sheets[k]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.magFilter = THREE.NearestFilter;
        t.flipY = false;
        this.sheetTex[k] = t;
      }
      this.u.uSFace.value = this.sheetTex.face ?? null;
      this.u.uSHead.value = this.sheetTex.head ?? null;
      this.u.uSBody.value = this.sheetTex.body ?? null;
      this.u.uSBack.value = this.sheetTex.back ?? null;
    }
    const mk = (part: number, face = 0, extra: Record<string, THREE.IUniform> = {}) =>
      new THREE.ShaderMaterial({ uniforms: { ...this.u, uUseFace: { value: face }, uPart: { value: sheets ? part : 0 }, ...extra }, vertexShader: vert, fragmentShader: frag });
    // Cheveux, barbes, lunettes : surfaces souvent à simple épaisseur, vues des deux côtés
    this.mat = mk(0);
    this.mustMat = mk(0, 0, { uColors: { value: this.mustColors }, uShadow: { value: this.mustShadow } });
    this.hatMat = mk(0, 0, { uColors: { value: this.hatColors }, uShadow: { value: this.hatShadow } });
    this.mat.side = this.mustMat.side = this.hatMat.side = THREE.DoubleSide;
    this.faceMat = mk(1, 1);
    this.bodyMat = mk(2);
    this.earMat = mk(3);
    this.outMat = new THREE.ShaderMaterial({ uniforms: this.outlineU, vertexShader: outVert, fragmentShader: outFrag, side: THREE.BackSide });
    // Tête un peu en avant du cou : le corps tombe sous le milieu du crâne, comme sur la planche de référence
    this.head.position.z = HEAD_Z;
    this.root.add(this.head);
    const empty = new THREE.BufferGeometry();
    this.headMesh = this.part('head', this.faceMat, empty, true);
    this.ears = this.part('ears', this.earMat, empty, true);
    this.nose = this.part('nose', this.earMat, empty, true);
    this.hair = this.part('hair', this.mat, empty);
    this.beard = this.part('beard', this.mat, empty);
    this.must = this.part('must', this.mustMat, empty);
    this.hat = this.part('hat', this.hatMat, empty);
    this.head.add(this.glasses);
    this.frame = this.part('glasses', this.mat, empty, false, this.glasses);
    this.lens = new THREE.Mesh(empty, new THREE.ShaderMaterial({
      uniforms: this.lensU, vertexShader: lensVert, fragmentShader: lensFrag, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    this.lens.name = 'lens';
    this.lens.renderOrder = 2;
    this.glasses.add(this.lens);
    for (const m of [this.headMesh, this.ears, this.nose, this.hair, this.beard, this.must, this.hat, this.frame, this.lens]) m.visible = false;
    this.ready = this.build();
  }

  /** Pièce de la tête avec son contour ; `paint` : le pinceau peut la peindre. */
  private part(name: string, mat: THREE.Material, geo: THREE.BufferGeometry, paint = false, parent: THREE.Object3D = this.head): THREE.Mesh {
    const m = new THREE.Mesh(geo, mat);
    m.name = name;
    m.layers.enable(SHADOW_LAYER);
    const out = new THREE.Mesh(geo, this.outMat);
    out.renderOrder = -1;
    m.add(out);
    parent.add(m);
    if (paint) this.paintable.push(m);
    return m;
  }
  /** Change la géométrie d'une pièce (et de son contour) ; null : pièce cachée. */
  private put(m: THREE.Mesh, g: THREE.BufferGeometry | null) {
    m.visible = !!g;
    if (!g) return;
    m.geometry = g;
    for (const c of m.children) (c as THREE.Mesh).geometry = g;
  }

  private async build() {
    const scene = await loadModel();
    for (const k of ['arm_L', 'arm_R', 'leg_L', 'leg_R'] as const) {
      const g = new THREE.Group();
      const [x, y, z] = PIVOT[k.slice(0, 3) as 'arm' | 'leg'];
      g.position.set(k.endsWith('L') ? -x : x, y, z);
      this.pivots[k] = g;
      this.root.add(g);
    }
    scene.updateMatrixWorld(true);
    for (const src of [...scene.children]) {
      const mesh = src as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const name = mesh.name;
      const geo = floatNormals(mesh.geometry.clone());
      geo.applyMatrix4(mesh.matrixWorld);
      // Position de repos (avant de placer les bras et les jambes sur leur pivot) : sert à poser la peinture
      geo.setAttribute('rest', geo.getAttribute('position').clone());
      const m = new THREE.Mesh(geo, this.bodyMat);
      this.paintable.push(m);
      const out = new THREE.Mesh(geo, this.outMat);
      out.renderOrder = -1;
      m.add(out);
      m.layers.enable(SHADOW_LAYER);
      m.name = name;
      if (name in this.pivots) {
        const pv = this.pivots[name as keyof typeof this.pivots];
        geo.translate(-pv.position.x, -pv.position.y, -pv.position.z);
        pv.add(m);
        this.limbs.push(limbOf(m, pv, name.startsWith('arm') ? 'arm' : 'leg'));
      } else {
        this.root.add(m);
        this.limbs.push(limbOf(m, null, 'torso'));
      }
    }
    this.buildFlats();
    this.bodyShape(this.shape.h, this.shape.w, true);
  }

  /**
   * Grandeur et Carrure (crans −4…4, mêmes facteurs que le dessin 2D) : le corps s'allonge vers le bas
   * sous les épaules (la tête ne bouge pas), mains et chaussures gardent leur taille ; la carrure élargit
   * le torse, écarte bras et jambes. La position de repos ne change pas : la peinture reste en place.
   */
  bodyShape(h: number, w: number, force = false) {
    if (!force && h === this.shape.h && w === this.shape.w) return;
    this.shape = { h, w };
    const hf = 1 + h * 0.12, bw = 1 + w * 0.1;
    const zc = 0.13;
    const sz = 1 + (bw - 1) * 0.5;
    let drop = 0;
    for (const L of this.limbs) {
      const geo = L.m.geometry;
      const rest = geo.getAttribute('rest') as THREE.BufferAttribute;
      const pos = geo.getAttribute('position') as THREE.BufferAttribute;
      const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
      const n0 = L.n0;
      const r = new THREE.Vector3(), n = new THREE.Vector3(), a = L.axis;
      if (L.kind === 'torso') {
        for (let i = 0; i < pos.count; i++) {
          r.fromBufferAttribute(rest, i);
          // Le cou ne s'élargit pas : la carrure arrive progressivement jusqu'aux épaules
          const k = smooth((NECK_Y - r.y) / (NECK_Y - SHOULDER_Y));
          const sx = 1 + (bw - 1) * k, szv = 1 + (sz - 1) * k, sy = r.y < SHOULDER_Y ? hf : 1;
          pos.setXYZ(i, r.x * sx, r.y < SHOULDER_Y ? SHOULDER_Y + (r.y - SHOULDER_Y) * hf : r.y, zc + (r.z - zc) * szv);
          n.set(n0[i * 3] / sx, n0[i * 3 + 1] / sy, n0[i * 3 + 2] / szv).normalize();
          nor.setXYZ(i, n.x, n.y, n.z);
        }
      } else {
        // Pivot (épaule, hanche) déplacé par la carrure et, pour les hanches, par l'allongement du torse
        const p = L.p0!;
        const py = L.kind === 'leg' ? SHOULDER_Y + (p.y - SHOULDER_Y) * hf : p.y;
        L.pv!.position.set(p.x * bw, py, zc + (p.z - zc) * sz);
        if (L.kind === 'leg') drop = py - p.y - L.end * (hf - 1);
        // Épaisseur : manche, jambe de pantalon (mains et chaussures : seulement un peu plus larges)
        const kp = 1 + (bw - 1) * (L.kind === 'arm' ? 0.5 : 0.6);
        const d = new THREE.Vector3(), perp = new THREE.Vector3();
        for (let i = 0; i < pos.count; i++) {
          d.fromBufferAttribute(rest, i).sub(p);
          const t = d.dot(a);
          perp.copy(d).addScaledVector(a, -t);
          // Le long du membre : allongé jusqu'au poignet / à la cheville, la main / la chaussure suit sans s'étirer
          const t2 = t <= 0 ? t : t < L.end ? t * hf : t + L.end * (hf - 1);
          const sa = t > 0 && t < L.end ? hf : 1;
          const kb = 1 + (kp - 1) * smooth((L.end - t) / 0.12);
          if (L.kind === 'leg') perp.x *= kp; else perp.multiplyScalar(kb);
          if (L.kind === 'leg') perp.z *= 1 + (kb - 1) * 0.6;
          pos.setXYZ(i, a.x * t2 + perp.x, a.y * t2 + perp.y, a.z * t2 + perp.z);
          n.set(n0[i * 3], n0[i * 3 + 1], n0[i * 3 + 2]);
          const na = n.dot(a);
          n.addScaledVector(a, -na).multiplyScalar(1 / (L.kind === 'leg' ? kp : kb)).addScaledVector(a, na / sa).normalize();
          nor.setXYZ(i, n.x, n.y, n.z);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }
    this.ground = GROUND + drop;
    // Calques plats du corps : suivent l'allongement et l'élargissement
    const f = FLAT_BODY;
    for (const m of this.flatBody) {
      const ky = (f.h - drop) / f.h;
      m.scale.set(bw, ky, 1);
      m.position.y = f.top - (f.h * ky) / 2;
    }
  }

  /** Calques plats (devant / derrière la tête et le corps), comme dans l'ancien moteur. */
  private buildFlats() {
    const t = this.sheetTex;
    if (!t.flatFace) return;
    const f = FLAT_HEAD_BOX;
    const plane = (src: THREE.CanvasTexture, w: number, h: number, y: number, z: number, back: boolean, parent: THREE.Object3D) => {
      // Les plans ont la convention habituelle (image à l'endroit) : texture à part, non retournée
      const tex = new THREE.CanvasTexture(src.image as HTMLCanvasElement);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.magFilter = THREE.NearestFilter;
      this.flatTex.push(tex);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
      m.position.set(0, y, z);
      if (back) m.rotation.y = Math.PI;
      parent.add(m);
      this.flats.push(m);
    };
    const cy = (100 - (f.y + f.s / 2)) / 74;
    plane(t.flatFace, f.s / 62, f.s / 74, cy, 1.0, false, this.head);
    plane(t.flatHead, f.s / 62, f.s / 74, cy, -1.15, true, this.head);
    const b = FLAT_BODY;
    plane(t.flatBody, b.w, b.h, b.top - b.h / 2, 0.45, false, this.root);
    plane(t.flatBack, b.w, b.h, b.top - b.h / 2, -0.45, true, this.root);
    this.flatBody = this.flats.slice(-2);
  }

  /** Calques plats visibles ou non (rendu des guides de dessin) */
  showFlats(v: boolean) {
    for (const m of this.flats) m.visible = v;
  }
  /** Tête visible ou non (guide de la peinture du corps) */
  showHead(v: boolean) {
    this.head.visible = v;
  }

  /** Ce que le pinceau peut toucher (cheveux, barbe, lunettes bloquent : on ne les peint pas) */
  targets(): THREE.Object3D[] {
    return [...this.paintable, this.hair, this.beard, this.must, this.hat, this.frame].filter((m) => m.visible);
  }
  /** Position de repos (repère de la peinture) du point touché, interpolée sur le triangle. */
  restPoint(h: THREE.Intersection): THREE.Vector3 | null {
    const m = h.object as THREE.Mesh;
    const rest = m.geometry.getAttribute('rest') as THREE.BufferAttribute | undefined;
    if (!rest || !h.face) return m.worldToLocal(h.point.clone());
    const local = m.worldToLocal(h.point.clone());
    const pos = m.geometry.getAttribute('position') as THREE.BufferAttribute;
    const a = new THREE.Vector3().fromBufferAttribute(pos, h.face.a);
    const b = new THREE.Vector3().fromBufferAttribute(pos, h.face.b);
    const c = new THREE.Vector3().fromBufferAttribute(pos, h.face.c);
    const w = new THREE.Triangle(a, b, c).getBarycoord(local, new THREE.Vector3());
    if (!w) return null;
    const p = new THREE.Vector3().fromBufferAttribute(rest, h.face.a).multiplyScalar(w.x)
      .add(new THREE.Vector3().fromBufferAttribute(rest, h.face.b).multiplyScalar(w.y))
      .add(new THREE.Vector3().fromBufferAttribute(rest, h.face.c).multiplyScalar(w.z));
    // Le nez est recentré : on le replace sur le visage
    return m === this.nose ? p.multiply(m.scale).add(m.position) : p;
  }

  /** Les feuilles de peinture ont changé (chargement, coup de pinceau) : textures à renvoyer à la carte graphique. */
  refreshPaint() {
    for (const t of Object.values(this.sheetTex)) t.needsUpdate = true;
    for (const t of this.flatTex) t.needsUpdate = true;
  }

  private hairGeo(n: number, k: number, flip: boolean, map: RadialMap, moy: RadialMap) {
    const info = HAIRS[String(n)];
    if (!n || !info?.geo) return Promise.resolve(null);
    return cached(`hair${n}/${k}/${+flip}`, () => piece(`hair_${n}.glb`, `hair_${n}`).then((g) => (g ? fitRadial(g, moy, map, flip) : null)));
  }

  /**
   * Toute la Bouille : forme de tête, coiffure, lunettes, barbe, moustache, couleurs et visage.
   * Les pièces se chargent à la première utilisation ; un appel plus récent remplace celui-ci.
   */
  async set(b: BouilleData, expr: Expression = 'neutral'): Promise<void> {
    const seq = ++this.seq;
    const k = Math.min(HEAD_COUNT - 1, Math.max(0, b.face.s));
    const shape = H.shapes[k];
    const hn = b.hair.s, flip = b.hair.f;
    const bn = b.beard.s, mn = b.must.s, gn = b.glasses.s;
    const stubble = !!BEARDS[String(bn)]?.paint;
    await this.ready;
    const [{ map, geo }, moy] = await Promise.all([loadHead(k), loadMap('moy')]);
    const [ears, hair, beard, must, glass, lens, stub, img] = await Promise.all([
      piece('oreilles.glb', `ears_${k}`).then((g) => {
        if (g && !g.getAttribute('color')) {
          g.computeVertexNormals();
          g.setAttribute('color', zoneColors(g.getAttribute('position').count, ZONE_SKIN));
          g.setAttribute('rest', g.getAttribute('position').clone());
        }
        return g;
      }),
      this.hairGeo(hn, k, flip, map, moy),
      bn && !stubble ? cached(`beard${bn}/${k}`, () => piece(`beard_${bn}.glb`, `beard_${bn}`).then((g) => (g ? fitRadial(g, moy, map, false) : null))) : null,
      mn ? cached(`must${mn}/${k}`, () => piece(`must_${mn}.glb`, `must_${mn}`).then((g) => (g ? fitRadial(g, moy, map, false) : null))) : null,
      gn ? cached(`glasses${gn}/${k}`, () => piece(`glasses_${gn}.glb`, `glasses_${gn}_frame`).then((g) => (g ? fitGlasses(g, moy, map, shape) : null))) : null,
      gn ? cached(`lens${gn}/${k}`, () => piece(`glasses_${gn}.glb`, `glasses_${gn}_lens`).then((g) => (g ? fitGlasses(g, moy, map, shape) : null))) : null,
      stubble ? loadStubble(bn) : null,
      featureImage(b, expr),
    ]);
    if (seq !== this.seq) return;

    this.bodyShape(b.body.h ?? 0, b.body.w ?? 0);
    // Tête, oreilles, nez
    this.put(this.headMesh, geo);
    this.put(this.ears, ears);
    const e = eyesOf(shape);
    const nk = 1 + b.nose.z * 0.09;
    const ny = shape.nose[1] - b.nose.y * 0.034 + (NOSES[b.nose.s]?.dy ?? 0);
    this.put(this.nose, b.nose.s >= 0 ? noseGeo(this.noseBase, b.nose.s) : null);
    this.nose.position.set(shape.nose[0], ny, map.frontZ(shape.nose[0], ny) - 0.012 * nk);
    this.nose.scale.setScalar(nk);
    // Coiffure
    const info = HAIRS[String(hn)];
    this.u.uHL.value.fromArray(info?.hl ?? [70, 100, 147]);
    this.u.uShaved.value = info?.shaved ? 1 : 0;
    this.u.uHairline.value = hn ? 1 : 0;
    this.put(this.hair, hair);
    this.top = Math.max(map.at(0, 0), hair?.boundingBox?.max.y ?? 0, beard?.boundingBox?.max.y ?? 0);
    if (!geo.boundingBox) geo.computeBoundingBox();
    this.chin = geo.boundingBox!.min.y;
    this.half = Math.max(1, ...[geo, ears, hair, beard].map((g) => {
      if (!g) return 0;
      if (!g.boundingBox) g.computeBoundingBox();
      return Math.max(-g.boundingBox!.min.x, g.boundingBox!.max.x);
    }));
    this.placeHat(b, geo, hair);
    // Barbe, moustache (posée sous le nez, suit la bouche de la forme)
    this.put(this.beard, beard);
    this.put(this.must, must);
    const mk = 1 + b.must.z * 0.07;
    const my = shape.mouth[1] - MOUTH_Y - b.must.y * 0.03;
    const mz = map.frontZ(0, shape.mouth[1]);
    this.must.position.set(0, my + shape.mouth[1] * (1 - mk), mz * (1 - mk));
    this.must.scale.setScalar(mk);
    // Lunettes : réglage de hauteur et de taille autour des yeux
    this.put(this.frame, glass);
    this.put(this.lens, lens);
    const gk = 1 + b.glasses.z * 0.06;
    const gz = map.frontZ(e.x, e.y);
    this.glasses.scale.setScalar(gk);
    this.glasses.position.set(0, e.y * (1 - gk) - b.glasses.y * 0.027, gz * (1 - gk));
    const gi = GLASSES[String(gn)];
    if (gi) {
      this.lensU.uTint.value.set(gi.tint);
      this.lensU.uAlpha.value = gi.alpha;
    }

    // Couleurs
    const c = this.u.uColors.value;
    c[ZONE_SKIN].set(colorOf(b.face, SKIN, 1));
    c[ZONE_NOSE].copy(c[ZONE_SKIN]).lerp(new THREE.Color('#f58a6a'), 0.35);
    const hairC = colorOf(b.hair, HAIR, 1);
    c[ZONE_HAIR].set(hairC);
    c[ZONE_SHIRT].set(shirtOf(b));
    c[ZONE_PANTS].set(pantsOf(b));
    c[ZONE_SHOE].set('#a5603e');
    c[ZONE_FRAME].set(colorOf(b.glasses, GLASS));
    c[ZONE_WHITE].set('#fbf7ef');
    c[ZONE_BEARD].set(b.beard.k ?? hairC);
    c.forEach((col, i) => this.u.uShadow.value[i].copy(shadowOf(col, i)));
    this.mustColors.forEach((col, i) => col.copy(c[i]));
    this.mustColors[ZONE_BEARD].set(b.must.k ?? hairC);
    this.mustColors.forEach((col, i) => this.mustShadow[i].copy(shadowOf(col, i)));
    // Cuir chevelu sous les mèches : la couleur des cheveux dans l'ombre
    this.u.uHairDeep.value.copy(this.u.uShadow.value[ZONE_HAIR]).multiplyScalar(0.82);
    this.flatTop = b.flatFace || b.flatHead ? (100 - FLAT_HEAD_BOX.y) / 74 : 0;

    // Visage : joues, barbe de trois jours, traits
    const ctx = this.faceCanvas.getContext('2d')!;
    ctx.clearRect(0, 0, FACE, FACE);
    const px = (x: number) => (0.5 + x / (2 * FACE_BOX)) * FACE;
    const py = (y: number) => (0.5 - y / (2 * FACE_BOX)) * FACE;
    const cheekY = py(e.y - 0.25);
    for (const side of [-1, 1]) {
      const x = px(side * (e.x + 0.1));
      const g = ctx.createRadialGradient(x, cheekY, 3, x, cheekY, 60);
      g.addColorStop(0, 'rgba(248,140,118,0.8)');
      g.addColorStop(0.55, 'rgba(248,140,118,0.5)');
      g.addColorStop(1, 'rgba(248,140,118,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(x, cheekY, 62, 36, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (stub) {
      // Masque calculé sur la tête moyenne, cadre ±1,3 comme la texture
      const tmp = document.createElement('canvas');
      tmp.width = tmp.height = FACE;
      const t = tmp.getContext('2d')!;
      t.drawImage(stub, 0, 0, FACE, FACE);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = '#' + new THREE.Color(b.beard.k ?? hairC).multiplyScalar(0.8).getHexString();
      t.fillRect(0, 0, FACE, FACE);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(tmp, 0, 0);
      ctx.globalAlpha = 1;
    }
    if (img) ctx.drawImage(img, 0, 0, FACE, FACE);
    this.faceTex.needsUpdate = true;
  }

  /** Accessoire de tête : posé sur la coiffure comme dans le dessin (même hauteur, même largeur), creux à la bonne profondeur. */
  private placeHat(b: BouilleData, skull: THREE.BufferGeometry, hair: THREE.BufferGeometry | null) {
    const g = hatGeometry(b.hat.s, HAT_ZONES);
    this.put(this.hat, g);
    if (!g) return;
    const spot = hatSpot(b.hair.s, b.hair.f);
    const z = 1 + b.hat.z * 0.05;
    const y = (100 - spot.y - b.hat.y * 2) / 74;
    // Profondeur de la tête et des cheveux au bord du chapeau (sans les queues et chignons, loin derrière)
    let lo = 0, hi = 0;
    for (const m of [skull, hair]) {
      const p = m?.getAttribute('position');
      for (let i = 0; p && i < p.count; i++) {
        const py = p.getY(i), pz = p.getZ(i);
        if (py < y - 0.04 || py > y + 0.3 || Math.abs(p.getX(i)) > 0.6 || pz < -1.35) continue;
        if (pz < lo) lo = pz;
        if (pz > hi) hi = pz;
      }
    }
    const rx = (spot.k * HAT_W) / 62;
    const rz = b.hat.s === 7 ? 0.5 * rx : Math.min(1.35, Math.max(rx * 0.92, ((hi - lo) / 2) * 1.02));
    this.hat.position.set((spot.x - 100) / 62, y + (b.hat.s === 7 ? 0.1 : 0), b.hat.s === 7 ? 0.08 : (hi + lo) / 2);
    this.hat.scale.set(rx * z, ((b.hat.s === 7 ? 1 : spot.k) * HAT_W * z) / 74, rz * z);
    // Un peu relevé devant : on voit le visage de face
    this.hat.rotation.x = b.hat.s === 11 || b.hat.s === 7 ? 0 : -0.09;
    const box = g.boundingBox!;
    this.top = Math.max(this.top, y + box.max.y * this.hat.scale.y + 0.04);
    this.half = Math.max(this.half, box.max.x * this.hat.scale.x + Math.abs(this.hat.position.x));
    const main = new THREE.Color(colorOf(b.hat, HAT));
    const set = (tone: HatTone, c: THREE.Color) => {
      const i = HAT_ZONES[tone];
      this.hatColors[i].copy(c);
      this.hatShadow[i].copy(shadowOf(c, i));
    };
    set('main', main);
    set('dark', main.clone().multiplyScalar(0.62));
    set('light', main.clone().lerp(new THREE.Color('#fff4d8'), 0.42));
    set('white', new THREE.Color('#fffaf0'));
    set('gold', new THREE.Color(GOLD));
    set('accent', new THREE.Color(b.hat.s === 4 ? LEAF : b.hat.s === 6 ? STRAW : b.hat.s === 7 ? '#f7a8b8' : b.hat.s === 8 && colorOf(b.hat, HAT) === HAT[0] ? GOLD : RED));
  }

  /** Pose (voir poses.ts) : bras aux épaules, jambes aux hanches, tête ; les pièces bougent en bloc. */
  pose(p: Pose | null) {
    const pv = this.pivots;
    if (!pv.arm_L) return;
    // armX > 0 : bras vers l'arrière ; armZ > 0 : bras levé sur le côté ; leg < 0 : jambe vers l'avant
    pv.arm_L.rotation.set(p?.armX?.[0] ?? 0, 0, -(p?.armZ?.[0] ?? 0));
    pv.arm_R.rotation.set(p?.armX?.[1] ?? 0, 0, p?.armZ?.[1] ?? 0);
    pv.leg_L.rotation.set(p?.leg?.[0] ?? 0, 0, 0);
    pv.leg_R.rotation.set(p?.leg?.[1] ?? 0, 0, 0);
    this.head.rotation.set(p?.headX ?? 0, 0, p?.headZ ?? 0);
  }

  /**
   * Ombres portées : à appeler avant chaque rendu. La lumière reste accrochée à la caméra (comme l'ombrage), donc
   * la carte est refaite à chaque image ; une seule passe, sans contour, ni verres, ni calques plats.
   */
  castShadows(renderer: THREE.WebGLRenderer, scene: THREE.Scene, cam: THREE.Camera) {
    cam.updateMatrixWorld();
    const dir = this.u.uLight.value.clone().applyQuaternion(cam.getWorldQuaternion(new THREE.Quaternion()));
    const mid = new THREE.Vector3(0, (this.top + this.ground) / 2 + this.root.position.y, 0);
    const c = this.sunCam;
    const r = Math.max(2.1, (this.top - this.ground) / 2 + 0.25, this.half + 0.3);
    c.left = c.bottom = -r;
    c.right = c.top = r;
    c.position.copy(mid).addScaledVector(dir, 6);
    c.lookAt(mid);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    c.layers.set(SHADOW_LAYER);
    this.u.uShadowM.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
    const target = renderer.getRenderTarget();
    // La carte ne se lit pas pendant qu'on l'écrit : les matières du personnage sont remplacées le temps de la passe
    scene.overrideMaterial = this.sunMat;
    renderer.setRenderTarget(this.shadow);
    renderer.clear();
    renderer.render(scene, c);
    renderer.setRenderTarget(target);
    scene.overrideMaterial = null;
    this.u.uShadowOn.value = 1;
  }

  /** Libère la carte graphique */
  dispose() {
    this.shadow.dispose();
    this.sunMat.dispose();
  }

  /** Épaisseur du contour pour une image de cette taille (pixels). */
  setOutline(w: number, h: number) {
    this.outlineU.uRes.value.set(w, h);
    this.outlineU.uOutPx.value = Math.max(1.4, Math.min(w, h) / 170);
  }
}

/** Petite boule du nez de la référence, centrée ; les 10 nez en sont tirés (noseGeo) */
function noseBall(): THREE.BufferGeometry {
  const g = new THREE.SphereGeometry(0.075, 24, 16); // voir NOSE_BALL
  g.deleteAttribute('uv');
  g.scale(1.15, 0.95, 1);
  g.setAttribute('color', zoneColors(g.getAttribute('position').count, ZONE_NOSE));
  return g;
}
const noseCache = new Map<number, THREE.BufferGeometry>();
function noseGeo(base: THREE.BufferGeometry, s: number): THREE.BufferGeometry {
  let g = noseCache.get(s);
  if (g) return g;
  const n = NOSES[s] ?? NOSES[0];
  if (!base.boundingBox) base.computeBoundingBox();
  const R = (base.boundingBox!.max.z - base.boundingBox!.min.z) / 2;
  const f = (p: THREE.Vector3) => {
    const t = Math.max(0, p.z / R);
    const q = new THREE.Vector3(p.x * n.k[0], p.y * n.k[1], p.z * n.k[2]);
    if (n.point) {
      const w = 1 - n.point * 0.7 * t;
      q.x *= w;
      q.y *= w;
      q.z += n.point * R * 0.6 * t * t;
    }
    if (n.up) q.y += n.up * R * t * t;
    return q;
  };
  g = base.clone();
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const nor = g.getAttribute('normal') as THREE.BufferAttribute;
  const p = new THREE.Vector3(), nn = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
  const e = R * 0.02;
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    nn.fromBufferAttribute(nor, i).normalize();
    // Normale déformée : image de deux tangentes (la déformation garde l'orientation)
    t1.set(Math.abs(nn.x) < 0.9 ? 1 : 0, Math.abs(nn.x) < 0.9 ? 0 : 1, 0).cross(nn).normalize();
    t2.copy(nn).cross(t1);
    const a = f(p.clone().addScaledVector(t1, e)).sub(f(p.clone().addScaledVector(t1, -e)));
    const b = f(p.clone().addScaledVector(t2, e)).sub(f(p.clone().addScaledVector(t2, -e)));
    const m = a.cross(b).normalize();
    const q = f(p);
    pos.setXYZ(i, q.x, q.y, q.z);
    nor.setXYZ(i, m.x, m.y, m.z);
  }
  g.setAttribute('rest', pos.clone());
  g.computeBoundingBox();
  g.computeBoundingSphere();
  noseCache.set(s, g);
  return g;
}

/** Hauteur des épaules (pivot des bras) et bas du cou : repères de la Grandeur et de la Carrure */
const SHOULDER_Y = -1.1, NECK_Y = -0.9;
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

/** Pièce du corps : torse (fixe) ou membre sur son pivot, avec l'axe du membre et la longueur à étirer. */
interface Limb {
  m: THREE.Mesh;
  kind: 'torso' | 'arm' | 'leg';
  pv: THREE.Group | null;
  /** Pivot d'origine (épaule, hanche) */
  p0: THREE.Vector3 | null;
  /** Normales d'origine */
  n0: Float32Array;
  /** Direction du membre, de l'épaule vers la main, de la hanche vers le pied */
  axis: THREE.Vector3;
  /** Distance du pivot au poignet / à la cheville, le long de l'axe */
  end: number;
}

function limbOf(m: THREE.Mesh, pv: THREE.Group | null, kind: Limb['kind']): Limb {
  const geo = m.geometry;
  const n0 = new Float32Array((geo.getAttribute('normal') as THREE.BufferAttribute).array);
  const L: Limb = { m, kind, pv, p0: pv ? pv.position.clone() : null, n0, axis: new THREE.Vector3(0, -1, 0), end: 0 };
  if (!pv) return L;
  // Main (zone peau) ou chaussure : ce qui ne s'étire pas
  const rest = geo.getAttribute('rest') as THREE.BufferAttribute;
  const col = geo.getAttribute('color') as THREE.BufferAttribute;
  const zone = kind === 'arm' ? ZONE_SKIN : ZONE_SHOE;
  const tip = new THREE.Vector3(), v = new THREE.Vector3();
  const ids: number[] = [];
  for (let i = 0; i < rest.count; i++) {
    if (Math.floor(col.getX(i) * 8 + 0.001) !== zone) continue;
    ids.push(i);
    tip.add(v.fromBufferAttribute(rest, i));
  }
  if (!ids.length) return L;
  if (kind === 'arm') L.axis.copy(tip.divideScalar(ids.length)).sub(L.p0!).normalize();
  L.end = Math.min(...ids.map((i) => v.fromBufferAttribute(rest, i).sub(L.p0!).dot(L.axis)));
  return L;
}
/**
 * Cadre des feuilles de peinture du corps (devant, dos) dans le repère du personnage : celui du shader
 * (1,244·x de −1 à 1 ; 1,244·(y + 0,86) de −3,15 à 0,1).
 */
export const BODY_SHEET = { x: 1 / 1.244, top: 0.1 / 1.244 - 0.86, bottom: -3.15 / 1.244 - 0.86 };
/** Calques plats du corps : largeur, hauteur, haut */
export const FLAT_BODY = { w: 2.25, h: 2.87, top: -0.66 };

/** Rendu de contrôle (outils de développement) : renvoie un renderer et la scène, avec le même three que le site. */
export function devRenderer(size: number) {
  const c = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true });
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.setSize(size, size, false);
  r.setClearColor(0xffffff, 1);
  return { THREE, r, c, scene: new THREE.Scene() };
}
