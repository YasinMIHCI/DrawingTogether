import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CLOTH, EYE, FLAT_HEAD_BOX, HAIR, PAINT_BOX, SKIN, accentOf, accessoryOf, bareLegs, colorOf, pantsOf, proportions, shirtOf, shoeOf, type BouilleData, type PaintSheet } from './model';
import { FACE_SHAPES, type Expression } from './render';
import type { Pose } from './poses';
import META from './bouille-v2.json';

/**
 * Bouille v2 : copie de la Bouille de référence (docs/bouille-refs/01, sculpture Meshy).
 * Modèle : public/models/bouille-v2.glb (tools/blender/build_bouille_v2.py), pièces rigides animées en bloc.
 * Rendu : ombrage doux en deux tons chauds, occlusion cuite (couleurs de sommets), contour brun à épaisseur constante.
 * Repère : unité = rayon de la tête ; centre de la tête en (0, 0, 0) ; la Bouille regarde vers +z.
 */

export const V2_META = META;

// ---------- Matières ----------

const ZONE_SKIN = 0, ZONE_NOSE = 1, ZONE_HAIR = 2, ZONE_SHIRT = 3, ZONE_PANTS = 4, ZONE_SHOE = 5, ZONE_HAT = 6, ZONE_ACC = 7;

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
  uSFlatF: { value: THREE.Texture | null };
  uSFlatH: { value: THREE.Texture | null };
  uFB: { value: THREE.Vector3 };
  uHasFlat: { value: number };
  uOutfit: { value: number };
  uAcc: { value: THREE.Color };
  uAccSh: { value: THREE.Color };
  uBare: { value: number };
}

const BODY_GLSL = /* glsl */ `
// Grandeur / Carrure : le torse s'allonge depuis le cou (y = −0,86), bras et jambes depuis leur pivot
uniform vec3 uBody; // x = carrure (largeur), y = grandeur (hauteur), z = finesse des bras et jambes
// Forme du visage : largeur relative du bas de la tête (8 hauteurs, du milieu au menton) et étirement du menton
uniform float uHW[8];
uniform float uChin;
vec3 bodyShape(vec3 p) {
  #if defined(HEAD)
    if (p.y < 0.0) {
      float u = clamp(-p.y / 1.08, 0.0, 1.0) * 7.0;
      int i = int(min(floor(u), 6.0));
      float w = mix(uHW[i], uHW[i + 1], u - float(i));
      return vec3(p.x * w, p.y * uChin, p.z * mix(1.0, w, 0.5));
    }
    return p;
  #elif defined(TORSO)
    return vec3(p.x * uBody.x, -0.86 + (p.y + 0.86) * uBody.y, p.z * uBody.x);
  #elif defined(LIMB)
    return vec3(p.x * uBody.z, p.y * uBody.y, p.z * uBody.z);
  #else
    return p;
  #endif
}
`;

const vert = /* glsl */ `
${BODY_GLSL}
attribute vec4 color;
attribute vec3 rest;
varying vec3 vR;
varying vec3 vRN;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vP;
void main() {
  vC = color.rgb;
  vP = position;
  vR = rest;
  vRN = normal;
  vUv = uv;
  vN = normalize(normalMatrix * normal);
  vec3 pos = bodyShape(position);
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vW = (modelMatrix * vec4(pos, 1.0)).xyz;
  gl_Position = projectionMatrix * mv;
}`;

const frag = /* glsl */ `
uniform vec3 uColors[8];
uniform vec3 uShadow[8];
uniform vec3 uLight;
uniform sampler2D uFace;
uniform float uUseFace;
varying vec3 vN;
varying vec3 vC;
varying vec2 vUv;
varying vec3 vW;
varying vec3 vP;
uniform float uHairline;
uniform vec3 uHairDeep;
uniform vec3 uHL;
uniform float uShaved;
uniform float uOutfit;
uniform vec3 uAcc;
uniform vec3 uAccSh;
uniform float uBare;
varying vec3 vR;
varying vec3 vRN;
// Peintures (feuilles de l'éditeur) : 1 = tête (visage devant, arrière de la tête derrière), 2 = corps, 3 = oreilles/nez
uniform float uPart;
uniform sampler2D uSFace;
uniform sampler2D uSHead;
uniform sampler2D uSBody;
uniform sampler2D uSBack;
uniform vec3 uPB; // cadre de la peinture du visage (repère 2D : x, y, taille)
// Calques de la tête collés sur la tête ET les cheveux (dessiner par-dessus les cheveux) : 1 tête, 3 oreilles/nez, 4 cheveux
uniform sampler2D uSFlatF;
uniform sampler2D uSFlatH;
uniform vec3 uFB; // cadre des calques de la tête (repère 2D)
uniform float uHasFlat;
vec4 sheet(sampler2D t, vec2 st) {
  if (st.x < 0.0 || st.y < 0.0 || st.x > 1.0 || st.y > 1.0) return vec4(0.0);
  return texture2D(t, st);
}
vec4 paintAt() {
  if (uPart > 0.5 && uPart < 1.5 || uPart > 2.5 && uPart < 3.5) {
    // Repère 2D de la tête : x = 100 + 62·x, y = 100 − 74·y
    float ys = 100.0 - vR.y * 74.0;
    bool back = uPart < 1.5 && vR.z < -0.05;
    float xs = back ? 100.0 - vR.x * 62.0 : 100.0 + vR.x * 62.0;
    vec2 st = vec2((xs - uPB.x) / uPB.z, (ys - uPB.y) / uPB.z);
    return back ? sheet(uSHead, st) : sheet(uSFace, st);
  }
  if (uPart > 1.5 && uPart < 2.5) {
    // Corps : même cadre que l'ancien corps (x −1..1, z −3,15..0,1, cou à z = 0)
    float ox = vR.x * 1.244;
    float oz = (vR.y + 0.86) * 1.244;
    bool back = vRN.z < 0.0;
    vec2 st = vec2(((back ? -ox : ox) + 1.0) / 2.0, 1.0 - (oz + 3.15) / 3.25);
    return back ? sheet(uSBack, st) : sheet(uSBody, st);
  }
  return vec4(0.0);
}
vec4 flatAt() {
  if (uHasFlat < 0.5 || !(uPart > 0.5 && uPart < 1.5 || uPart > 2.5)) return vec4(0.0);
  bool back = vP.z < -0.05;
  float xs = back ? 100.0 - vP.x * 62.0 : 100.0 + vP.x * 62.0;
  float ys = 100.0 - vP.y * 74.0;
  vec2 st = vec2((xs - uFB.x) / uFB.z, (ys - uFB.y) / uFB.z);
  return back ? sheet(uSFlatH, st) : sheet(uSFlatF, st);
}
void main() {
  int z = int(floor(vC.r * 8.0));
  vec3 lit = uColors[0]; vec3 sh = uShadow[0];
  if (z == 1) { lit = uColors[1]; sh = uShadow[1]; }
  else if (z == 2) { lit = uColors[2]; sh = uShadow[2]; }
  else if (z == 3) { lit = uColors[3]; sh = uShadow[3]; }
  else if (z == 4) { lit = uColors[4]; sh = uShadow[4]; }
  else if (z == 5) { lit = uColors[5]; sh = uShadow[5]; }
  else if (z == 6) { lit = uColors[6]; sh = uShadow[6]; }
  else if (z == 7) { lit = uColors[7]; sh = uShadow[7]; }
  #ifdef LIMB
    // Robe, jupe : jambes nues
    if (uBare > 0.5 && z == 4) { lit = uColors[0]; sh = uShadow[0]; }
  #endif
  // Tenue (motif) : manches, costume, rayures, salopette — dessinés sous la peinture de l'éditeur
  if (uOutfit > 0.5 && z == 3) {
    bool limb = false;
    #ifdef LIMB
      limb = true;
    #endif
    float d = -0.86 - vR.y; // profondeur sous le cou
    if (uOutfit < 1.5) {
      if (limb) { lit = uAcc; sh = uAccSh; }
    } else if (uOutfit < 2.5) {
      if (!limb && vR.z > 0.05) {
        if (d < 0.62 && abs(vR.x) < 0.21 - d * 0.3) { lit = vec3(0.97, 0.97, 0.96); sh = vec3(0.82, 0.83, 0.88); }
        if (d > 0.06 && d < 0.6 && abs(vR.x) < 0.035 + d * 0.045) { lit = uAcc; sh = uAccSh; }
      }
    } else if (uOutfit < 3.5) {
      if (fract(vR.y * 6.0) < 0.42) { lit = uAcc; sh = uAccSh; }
    } else if (uOutfit < 4.5) {
      if (!limb && (abs(abs(vR.x) - 0.2) < 0.055 || (vR.z > 0.0 && abs(vR.x) < 0.25 && d > 0.42))) { lit = uColors[4]; sh = uShadow[4]; }
    } else if (uOutfit < 5.5) {
      // Sweat : cordons et poche ventrale
      if (!limb && vR.z > 0.1) {
        if (d > 0.7 && d < 1.06 && abs(vR.x) < 0.24 - (d - 0.7) * -0.12) { lit *= 0.86; sh *= 0.86; }
        if (d > 0.04 && d < 0.36 && abs(abs(vR.x) - 0.065) < 0.014) { lit = uAcc; sh = uAccSh; }
      }
    } else if (uOutfit < 6.5) {
      // Manteau : boutons
      if (!limb && vR.z > 0.1) {
        float bd = min(min(length(vec2(vR.x - 0.06, d - 0.32)), length(vec2(vR.x - 0.06, d - 0.6))), length(vec2(vR.x - 0.06, d - 0.88)));
        if (bd < 0.04) { lit = uAcc; sh = uAccSh; }
        if (abs(vR.x) < 0.008) { lit *= 0.7; sh *= 0.7; }
      }
    } else if (uOutfit < 7.5) {
      // Robe : ceinture
      if (!limb && d > 0.86 && d < 0.95) { lit = uAcc; sh = uAccSh; }
    }
  }
  vec3 n = normalize(vN);
  float ndl = dot(n, normalize(uLight));
  // Deux tons, bord doux (rendu « jouet » de la référence)
  float k = smoothstep(-0.02, 0.16, ndl);
  // Occlusion cuite : assombrit les creux (entre les mèches, sous la tête, sous les bras)
  float ao = vC.g;
  k *= smoothstep(0.35, 0.85, ao);
  vec3 col = mix(sh, lit, k);
  col *= mix(0.72, 1.0, smoothstep(0.15, 0.7, ao));
  // Peinture de l'éditeur, ombrée comme la surface
  vec4 pt = paintAt();
  col = mix(col, pt.rgb * mix(0.8, 1.0, k), pt.a);
  // Sillons entre les mèches (canal bleu) : traits sombres comme sur les planches
  col = mix(col, sh * 0.62, (1.0 - vC.b) * step(1.5, float(z)) * step(float(z), 2.5));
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
    f.a *= step(0.0, vP.z);
    // Traits du visage : posés sur la peau, à peine ombrés
    col = mix(col, f.rgb * mix(0.86, 1.0, k), f.a);
  }
  // Calques de la tête : par-dessus tout, cheveux compris (comme en 2D)
  vec4 fl = flatAt();
  col = mix(col, fl.rgb * mix(0.82, 1.0, k), fl.a);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const outVert = /* glsl */ `
${BODY_GLSL}
uniform float uOutPx;
uniform vec2 uRes;
void main() {
  vec4 p = projectionMatrix * modelViewMatrix * vec4(bodyShape(position), 1.0);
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

/** Ombre propre à chaque couleur : plus sombre et plus chaude (comme sur la référence). */
function shadowOf(c: THREE.Color, zone: number): THREE.Color {
  const k = zone === ZONE_NOSE ? [0.85, 0.72, 0.7] : zone === ZONE_HAIR ? [0.66, 0.54, 0.52] : zone === ZONE_SHIRT ? [0.9, 0.84, 0.74] : zone === ZONE_SHOE ? [0.78, 0.68, 0.64] : zone === ZONE_PANTS ? [0.8, 0.8, 0.86] : [0.83, 0.72, 0.71];
  return new THREE.Color(c.r * k[0], c.g * k[1], c.b * k[2]);
}

// ---------- Visage (texture) ----------

const FACE = 1024;
/** Canevas du visage : x = (px / 512) − 1, z = 1 − py / 512 (vue de face). */
function drawFace(ctx: CanvasRenderingContext2D, b: BouilleData, expr: Expression) {
  ctx.clearRect(0, 0, FACE, FACE);
  const ink = '#3a2116';
  const irisC = colorOf(b.eyes, EYE, 1);
  const browC = '#' + new THREE.Color(colorOf(b.brows, HAIR, 1)).multiplyScalar(0.7).getHexString();
  const ex = 1 + b.eyes.x * 0.05;
  const ey = b.eyes.y * 10;
  const ez = 1 + b.eyes.z * 0.07;
  // Joues roses
  for (const x of [246, 778]) {
    const g = ctx.createRadialGradient(x, 730, 4, x, 730, 78);
    g.addColorStop(0, 'rgba(248,140,118,0.85)');
    g.addColorStop(0.55, 'rgba(248,140,118,0.6)');
    g.addColorStop(1, 'rgba(248,140,118,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(x, 730, 80, 44, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Yeux
  const eye = (cx: number, side: 1 | -1) => {
    const r = 92 * ez;
    const cy = 616 + ey;
    if (expr === 'wink' && side === 1) {
      ctx.strokeStyle = ink; ctx.lineWidth = 16; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(cx, cy + 20, r * 0.8, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
      return;
    }
    const squash = expr === 'happy' ? 0.86 : expr === 'surprised' ? 1.08 : 1;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, squash);
    // Blanc, ombré en haut
    const w = ctx.createLinearGradient(0, -r, 0, r);
    w.addColorStop(0, '#c9d2dc'); w.addColorStop(0.35, '#f4f6f8'); w.addColorStop(1, '#ffffff');
    ctx.fillStyle = w;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.save();
    ctx.clip();
    // Iris (vers le nez), pupille, reflets
    const ix = -side * r * 0.12;
    const iy = r * 0.1;
    const ir = r * 0.74;
    const ig = ctx.createLinearGradient(0, iy - ir, 0, iy + ir);
    const base = new THREE.Color(irisC);
    ig.addColorStop(0, '#' + base.clone().multiplyScalar(0.45).getHexString());
    ig.addColorStop(0.55, '#' + base.clone().multiplyScalar(0.85).getHexString());
    ig.addColorStop(1, '#' + base.clone().lerp(new THREE.Color('#ffffff'), 0.25).getHexString());
    ctx.fillStyle = ig;
    ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#' + base.clone().multiplyScalar(0.3).getHexString();
    ctx.beginPath(); ctx.arc(ix, iy - ir * 0.05, ir * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = ink;
    ctx.beginPath(); ctx.arc(ix, iy, ir, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.ellipse(ix - ir * 0.38, iy - ir * 0.42, ir * 0.27, ir * 0.24, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ix + ir * 0.4, iy + ir * 0.45, ir * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Contour : fin en bas, paupière épaisse en haut
    ctx.strokeStyle = ink; ctx.lineCap = 'round';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 20;
    ctx.beginPath(); ctx.arc(0, 0, r - 4, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.restore();
  };
  if (b.eyes.s >= 0) {
    eye(512 - 188 * ex, -1);
    eye(512 + 188 * ex, 1);
  }
  // Sourcils : arcs épais, effilés, bouts extérieurs plus bas
  const by = 452 + b.brows.y * 10 + (expr === 'surprised' ? -24 : expr === 'angry' ? 10 : 0);
  for (const side of (b.brows.s >= 0 ? [-1, 1] : []) as (1 | -1)[]) {
    const cx = 512 + side * 188 * ex;
    ctx.save();
    ctx.translate(cx, by);
    const tiltA = (expr === 'angry' ? -0.22 : expr === 'sad' ? 0.22 : 0) * side;
    ctx.rotate(tiltA);
    ctx.fillStyle = browC;
    ctx.beginPath();
    ctx.moveTo(-80 * side, 30);
    ctx.quadraticCurveTo(-8 * side, -44, 82 * side, 8);
    ctx.quadraticCurveTo(90 * side, 26, 74 * side, 26);
    ctx.quadraticCurveTo(-4 * side, -4, -68 * side, 40);
    ctx.quadraticCurveTo(-88 * side, 44, -80 * side, 30);
    ctx.fill();
    ctx.restore();
  }
  // Bouche
  if (b.mouth.s < 0) return;
  ctx.strokeStyle = ink; ctx.lineCap = 'round'; ctx.lineWidth = 11;
  ctx.beginPath();
  if (expr === 'surprised') {
    ctx.fillStyle = '#7a2a2a';
    ctx.ellipse(512, 812, 30, 38, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (expr === 'sad') {
    ctx.moveTo(430, 822); ctx.quadraticCurveTo(512, 776, 594, 822); ctx.stroke();
  } else if (expr === 'angry') {
    ctx.moveTo(440, 812); ctx.lineTo(584, 806); ctx.stroke();
  } else if (expr === 'happy') {
    ctx.fillStyle = '#7a2a2a';
    ctx.moveTo(410, 786); ctx.quadraticCurveTo(512, 800, 614, 786); ctx.quadraticCurveTo(600, 870, 512, 872); ctx.quadraticCurveTo(424, 870, 410, 786);
    ctx.fill(); ctx.stroke();
  } else {
    ctx.moveTo(410, 790); ctx.quadraticCurveTo(512, 852, 614, 790); ctx.stroke();
  }
}

// ---------- Modèle ----------

let modelP: Promise<THREE.Group> | null = null;
function loadModel(): Promise<THREE.Group> {
  modelP ??= new GLTFLoader().loadAsync(new URL('models/bouille-v2.glb', document.baseURI).href).then((g) => g.scene);
  return modelP;
}
/** Coiffures : un fichier par coiffure (public/models/hair-v2/hair_N.glb), chargé à la première utilisation */
const hairCache = new Map<number, Promise<THREE.BufferGeometry | null>>();
function loadHair(n: number): Promise<THREE.BufferGeometry | null> {
  let p = hairCache.get(n);
  if (!p) {
    p = new GLTFLoader()
      .loadAsync(new URL(`models/hair-v2/hair_${n}.glb`, document.baseURI).href)
      .then((g) => {
        let geo: THREE.BufferGeometry | null = null;
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => {
          const m = o as THREE.Mesh;
          if (m.isMesh && !geo) geo = m.geometry.clone().applyMatrix4(m.matrixWorld);
        });
        return geo;
      })
      .catch(() => null);
    hairCache.set(n, p);
  }
  return p;
}
type HairLines = Record<string, { hl: number[]; shaved: boolean }>;

/** Personnage v2 prêt à rendre : groupe three.js, pièces animables, matières partagées. */
export class BouilleV2 {
  root = new THREE.Group();
  private head = new THREE.Group();
  private pivots: Record<'arm_L' | 'arm_R' | 'leg_L' | 'leg_R', THREE.Group> = {} as never;
  private hair: THREE.Mesh | null = null;
  /** Haut de la coiffure (pour le cadrage : afro, chignons…) */
  top = META.top;
  /** Haut des calques plats de la tête (0 s'il n'y en a pas) */
  flatTop = 0;
  private hairNum = -1;
  private faceCanvas = document.createElement('canvas');
  private faceTex: THREE.CanvasTexture;
  u: V2Uniforms;
  outlineU = { uOutPx: { value: 1.6 }, uRes: { value: new THREE.Vector2(1, 1) }, uInk: { value: new THREE.Color('#1e120d') } };
  private mat: THREE.ShaderMaterial;
  private matDouble: THREE.ShaderMaterial;
  private faceMat: THREE.ShaderMaterial;
  private bodyMat: THREE.ShaderMaterial;
  private torsoMat: THREE.ShaderMaterial;
  private limbMat: THREE.ShaderMaterial;
  private outTorso: THREE.ShaderMaterial;
  private outLimb: THREE.ShaderMaterial;
  private outHead: THREE.ShaderMaterial;
  /** Forme du visage (voir BODY_GLSL : uHW, uChin) */
  private headU = { uHW: { value: new Array(8).fill(1) as number[] }, uChin: { value: 1 } };
  /** Grandeur / Carrure (voir BODY_GLSL) */
  private bodyU = { value: new THREE.Vector3(1, 1, 1) };
  /** Pivots de repos des bras et des jambes (repère three) */
  private pivotRest: Record<string, THREE.Vector3> = {};
  /** Bas des pieds (cadrage) */
  bottom = META.ground;
  private earMat: THREE.ShaderMaterial;
  private outMat: THREE.ShaderMaterial;
  private sheetTex = {} as Record<PaintSheet, THREE.CanvasTexture>;
  private flats: THREE.Mesh[] = [];
  private flatTex: THREE.CanvasTexture[] = [];
  private nose: THREE.Mesh | null = null;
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
    const colors = [0, 1, 2, 3, 4, 5, 6, 7].map(() => new THREE.Color());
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
      uSFlatF: { value: null }, uSFlatH: { value: null },
      uFB: { value: new THREE.Vector3(FLAT_HEAD_BOX.x, FLAT_HEAD_BOX.y, FLAT_HEAD_BOX.s) },
      uHasFlat: { value: 0 },
      uOutfit: { value: 0 }, uAcc: { value: new THREE.Color() }, uAccSh: { value: new THREE.Color() }, uBare: { value: 0 },
    };
    if (sheets) {
      for (const k of Object.keys(sheets) as PaintSheet[]) {
        const t = new THREE.CanvasTexture(sheets[k]);
        t.colorSpace = THREE.SRGBColorSpace;
        t.flipY = false;
        this.sheetTex[k] = t;
      }
      this.u.uSFace.value = this.sheetTex.face ?? null;
      this.u.uSHead.value = this.sheetTex.head ?? null;
      this.u.uSBody.value = this.sheetTex.body ?? null;
      this.u.uSBack.value = this.sheetTex.back ?? null;
      this.u.uSFlatF.value = this.sheetTex.flatFace ?? null;
      this.u.uSFlatH.value = this.sheetTex.flatHead ?? null;
    }
    const mk = (part: number, face = 0, defines: Record<string, string> = {}) =>
      new THREE.ShaderMaterial({ uniforms: { ...this.u, uBody: this.bodyU, ...this.headU, uUseFace: { value: face }, uPart: { value: sheets ? part : 0 } }, vertexShader: vert, fragmentShader: frag, defines });
    this.mat = mk(4); // cheveux
    this.matDouble = mk(4);
    this.matDouble.side = THREE.DoubleSide;
    this.faceMat = mk(1, 1, { HEAD: '' });
    this.bodyMat = mk(2);
    this.torsoMat = mk(2, 0, { TORSO: '' });
    this.limbMat = mk(2, 0, { LIMB: '' });
    this.earMat = mk(3, 0, { HEAD: '' });
    const out = (defines: Record<string, string> = {}) =>
      new THREE.ShaderMaterial({ uniforms: { ...this.outlineU, uBody: this.bodyU, ...this.headU }, vertexShader: outVert, fragmentShader: outFrag, side: THREE.BackSide, defines });
    this.outMat = out();
    this.outTorso = out({ TORSO: '' });
    this.outLimb = out({ LIMB: '' });
    this.outHead = out({ HEAD: '' });
    this.root.add(this.head);
    this.ready = this.build();
  }

  private async build() {
    const scene = await loadModel();
    const P = META.pivots as Record<string, number[]>;
    // Repère Blender -> three : (x, y, z) -> (x, z, −y)
    const toThree = (v: number[]) => new THREE.Vector3(v[0], v[2], -v[1]);
    for (const k of ['arm_L', 'arm_R', 'leg_L', 'leg_R'] as const) {
      const g = new THREE.Group();
      g.position.copy(toThree(P[k]));
      this.pivotRest[k] = g.position.clone();
      this.pivots[k] = g;
      this.root.add(g);
    }
    scene.updateMatrixWorld(true);
    for (const src of [...scene.children]) {
      const mesh = src as THREE.Mesh;
      if (!mesh.isMesh) continue;
      const geo = mesh.geometry.clone();
      geo.applyMatrix4(mesh.matrixWorld);
      const name = mesh.name;
      // Position de repos (avant de placer les bras et les jambes sur leur pivot) : sert à poser la peinture
      geo.setAttribute('rest', geo.getAttribute('position').clone());
      const limb = name in this.pivots;
      const mat = name === 'head' ? this.faceMat : name === 'ears' || name === 'nose' ? this.earMat : name === 'torso' ? this.torsoMat : limb ? this.limbMat : this.bodyMat;
      const m = new THREE.Mesh(geo, mat);
      this.paintable.push(m);
      if (name === 'nose') this.nose = m;
      const headPart = name === 'head' || name === 'ears' || name === 'nose';
      const out = new THREE.Mesh(geo, name === 'torso' ? this.outTorso : limb ? this.outLimb : headPart ? this.outHead : this.outMat);
      out.renderOrder = -1;
      m.add(out);
      m.name = name;
      if (name in this.pivots) {
        const pv = this.pivots[name as keyof typeof this.pivots];
        geo.translate(-pv.position.x, -pv.position.y, -pv.position.z);
        pv.add(m);
      } else if (name === 'torso') this.root.add(m);
      else this.head.add(m);
    }
    this.buildFlats();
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
      this.flatTex.push(tex);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.5 }));
      m.position.set(0, y, z);
      if (back) m.rotation.y = Math.PI;
      parent.add(m);
      this.flats.push(m);
    };
    const cy = (100 - (f.y + f.s / 2)) / 74;
    // Le dessin est collé sur la tête et les cheveux (flatAt dans le shader) ; ces plans, cachés au milieu de la tête,
    // ne montrent que ce qui dépasse (chapeau, mèches dessinées…)
    plane(t.flatFace, f.s / 62, f.s / 74, cy, -0.15, false, this.head);
    plane(t.flatHead, f.s / 62, f.s / 74, cy, 0.15, true, this.head);
    plane(t.flatBody, 2.25, 2.87, -0.66 - 2.87 / 2, 0.45, false, this.root);
    plane(t.flatBack, 2.25, 2.87, -0.66 - 2.87 / 2, -0.45, true, this.root);
  }

  /** Ce que le pinceau peut toucher (la coiffure bloque : on ne peint pas les cheveux) */
  targets(): THREE.Object3D[] {
    return this.hair ? [...this.paintable, this.hair] : this.paintable;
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
    return new THREE.Vector3().fromBufferAttribute(rest, h.face.a).multiplyScalar(w.x)
      .add(new THREE.Vector3().fromBufferAttribute(rest, h.face.b).multiplyScalar(w.y))
      .add(new THREE.Vector3().fromBufferAttribute(rest, h.face.c).multiplyScalar(w.z));
  }

  /** Les feuilles de peinture ont changé (chargement, coup de pinceau) : textures à renvoyer à la carte graphique. */
  refreshPaint() {
    for (const t of Object.values(this.sheetTex)) t.needsUpdate = true;
    for (const t of this.flatTex) t.needsUpdate = true;
  }

  /** Coiffure n° `n` (0 = chauve) : chargée si besoin. */
  async setHair(n: number) {
    const info = (META.hairlines as HairLines)[String(n)];
    this.u.uHL.value.fromArray(info?.hl ?? [70, 100, 147]);
    this.u.uShaved.value = info?.shaved ? 1 : 0;
    this.u.uHairline.value = n ? 1 : 0;
    if (n === this.hairNum) return;
    this.hairNum = n;
    const geo = n && !(info?.shaved && n !== 9) ? await loadHair(n) : null;
    if (this.hairNum !== n) return;
    if (this.hair) this.head.remove(this.hair);
    this.hair = null;
    this.top = 1.02;
    this.hairBox.set(new THREE.Vector3(-1.02, -1, -1), new THREE.Vector3(1.02, 1.02, 1));
    if (!geo) return;
    geo.computeBoundingBox();
    this.top = Math.max(1.02, geo.boundingBox!.max.y);
    this.hairBox.copy(geo.boundingBox!);
    const m = new THREE.Mesh(geo, this.mat);
    m.name = `hair_${n}`;
    const out = new THREE.Mesh(geo, this.outMat);
    out.renderOrder = -1;
    m.add(out);
    this.hair = m;
    this.head.add(m);
  }

  /** Couleurs et visage d'une Bouille (la coiffure : setHair). */
  /**
   * `features` : les traits du visage dessinés par l'éditeur (renderBouille featuresOnly, 0..200 → image carrée) ;
   * ils sont posés sur la tête avec la même correspondance que la peinture (x = 100 + 62·x, y = 100 − 74·y), donc
   * styles, tailles, écartements, rotations, marques, barbe et lunettes suivent exactement l'éditeur.
   */
  set(b: BouilleData, expr: Expression = 'neutral', features?: HTMLImageElement | null) {
    const c = this.u.uColors.value;
    c[ZONE_SKIN].set(colorOf(b.face, SKIN, 1));
    c[ZONE_NOSE].copy(c[ZONE_SKIN]).lerp(new THREE.Color('#f58a6a'), 0.35);
    c[ZONE_HAIR].set(colorOf(b.hair, HAIR, 1));
    c[ZONE_SHIRT].set(shirtOf(b));
    c[ZONE_PANTS].set(pantsOf(b));
    c[ZONE_SHOE].set(shoeOf(b));
    c[ZONE_HAT].set(colorOf(b.hat, CLOTH));
    c[ZONE_ACC].set(accessoryOf(b));
    c.forEach((col, i) => this.u.uShadow.value[i].copy(shadowOf(col, i)));
    this.u.uHairDeep.value.copy(c[ZONE_HAIR]).multiplyScalar(0.5);
    // Le nez de l'éditeur est dessiné avec les autres traits : pas de nez en relief en plus
    if (this.nose) this.nose.visible = !features && b.nose.s >= 0;
    this.setBody(b.body.h, b.body.w, proportions(b));
    this.setFace(b.face.s);
    this.setHat(b.hat);
    this.setClothes(b.body.o ?? 0, b.body.x ?? 0, b.body.h, b.body.w);
    this.u.uOutfit.value = b.body.o ?? 0;
    this.u.uBare.value = bareLegs(b) ? 1 : 0;
    this.u.uAcc.value.set(accentOf(b));
    this.u.uAccSh.value.copy(shadowOf(this.u.uAcc.value, ZONE_SHIRT));
    this.flatTop = b.flatFace || b.flatHead ? (100 - FLAT_HEAD_BOX.y) / 74 : 0;
    this.u.uHasFlat.value = 1; // toujours : on voit aussi les coups de pinceau en cours
    const ctx = this.faceCanvas.getContext('2d')!;
    if (features) {
      ctx.clearRect(0, 0, FACE, FACE);
      // Canevas du visage : px = 512 + 512·x, py = 512 − 512·y ; repère 2D : x = (xs − 100) / 62, y = (100 − ys) / 74
      const kx = (FACE / 2) / 62;
      const ky = (FACE / 2) / 74;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(features, FACE / 2 - 100 * kx, FACE / 2 - 100 * ky, 200 * kx, 200 * ky);
    } else drawFace(ctx, b, expr);
    this.faceTex.needsUpdate = true;
  }

  /**
   * Forme du visage (12 formes du dessin 2D) : le bas de la tête est élargi ou affiné hauteur par hauteur, et le
   * menton allongé ou raccourci, par rapport à la forme 2 (celle du modèle).
   */
  setFace(shape: number) {
    const REF = 2;
    const cyRef = FACE_SHAPES[REF][2];
    const cy = (FACE_SHAPES[shape] ?? FACE_SHAPES[REF])[2];
    for (let i = 0; i < 8; i++) {
      const u = Math.min(0.93, i / 7);
      const a = faceHalfWidth(100 + u * (cy - 100), shape);
      const r = faceHalfWidth(100 + u * (cyRef - 100), REF);
      this.headU.uHW.value[i] = r > 1 ? Math.max(0.55, Math.min(1.6, a / r)) : 1;
    }
    this.headU.uChin.value = (cy - 100) / (cyRef - 100);
  }

  private hatGroup: THREE.Group | null = null;
  /** Encombrement de la coiffure (le couvre-chef la recouvre) */
  private hairBox = new THREE.Box3(new THREE.Vector3(-1.02, -1, -1), new THREE.Vector3(1.02, 1.02, 1));
  private hatKey = '';
  /** Couvre-chef (formes simples, couleur du chapeau, ombré comme le reste, avec contour). */
  setHat(p: { s: number; z: number; y: number; r: number }) {
    const key = `${p.s}|${p.z}|${p.y}|${p.r}|${this.top.toFixed(2)}|${this.hairBox.max.x.toFixed(2)}`;
    if (key === this.hatKey) return;
    this.hatKey = key;
    if (this.hatGroup) {
      this.head.remove(this.hatGroup);
      this.hatGroup.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    }
    this.hatGroup = null;
    if (!p.s) return;
    const g = new THREE.Group();
    const T = Math.max(1.05, this.top);
    const hb = this.hairBox;
    // Demi-largeur et demi-profondeur de la coiffure au-dessus des oreilles (un peu plus, pour la couvrir)
    const RX = Math.max(1.1, Math.max(-hb.min.x, hb.max.x) * 1.05);
    const RZ = Math.max(1.08, Math.max(-hb.min.z, hb.max.z) * 1.04);
    const add = (geo: THREE.BufferGeometry, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0], shade = 1, double = false) => {
      geo.scale(...scale);
      geo.rotateX(rot[0]); geo.rotateY(rot[1]); geo.rotateZ(rot[2]);
      geo.translate(...pos);
      const n = geo.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([(ZONE_HAT + 0.5) / 8, shade, 1], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, double ? this.matDouble : this.mat);
      const o = new THREE.Mesh(geo, this.outMat);
      o.renderOrder = -1;
      m.add(o);
      g.add(m);
    };
    const dome = (r: number) => new THREE.SphereGeometry(r, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2);
    switch (p.s) {
      case 1: // casquette
        add(dome(1), [0, 0.22, -0.02], [RX, T * 0.98 - 0.2, RZ]);
        add(new THREE.SphereGeometry(1, 32, 12), [0, 0.3, RZ * 0.92], [RX * 0.72, 0.05, 0.62], [0.2, 0, 0], 0.8);
        add(new THREE.SphereGeometry(0.08, 12, 8), [0, 0.22 + T * 0.98 - 0.2, -0.02]);
        break;
      case 2: // bonnet
        add(dome(1), [0, 0.12, 0], [RX * 1.02, T * 1.02 - 0.08, RZ * 1.02]);
        add(new THREE.TorusGeometry(1, 0.13, 12, 48), [0, 0.22, 0], [RX * 1.03, RZ * 1.03, 1], [Math.PI / 2, 0, 0], 1.25);
        add(new THREE.SphereGeometry(0.24, 20, 14), [0, T * 1.02 + 0.16, 0], [1, 1, 1], [0, 0, 0], 1.25);
        break;
      case 3: // chapeau
        add(new THREE.CylinderGeometry(1, 1, 0.06, 48), [0, T * 0.74, 0], [RX * 1.35, 1, RZ * 1.35]);
        add(new THREE.CylinderGeometry(0.8, 0.88, 0.85, 40), [0, T * 0.74 + 0.43, 0], [RX * 0.9, 1, RZ * 0.9]);
        add(new THREE.CylinderGeometry(0.89, 0.89, 0.18, 40), [0, T * 0.74 + 0.12, 0], [RX * 0.9, 1, RZ * 0.9], [0, 0, 0], 0.6);
        break;
      case 4: // serre-tête
        add(new THREE.TorusGeometry(1, 0.08, 10, 48, Math.PI), [0, 0.02, 0.12], [RX * 1.03, T * 1.04, 1], [-0.3, 0, 0]);
        break;
      case 5: // nœud
        add(new THREE.ConeGeometry(0.26, 0.48, 16), [0.34, T * 0.9, 0.45], [1, 1, 0.55], [0, 0, Math.PI / 2 + 0.3]);
        add(new THREE.ConeGeometry(0.26, 0.48, 16), [0.9, T * 0.9 + 0.17, 0.45], [1, 1, 0.55], [0, 0, -Math.PI / 2 + 0.3]);
        add(new THREE.SphereGeometry(0.12, 14, 10), [0.62, T * 0.9 + 0.08, 0.48], [1, 1, 1], [0, 0, 0], 0.7);
        break;
      case 6: // capuche : coque ouverte devant
        add(new THREE.SphereGeometry(1, 48, 28, Math.PI * 0.8, Math.PI * 1.4, 0, Math.PI * 0.8), [0, 0.02, -0.05], [Math.max(1.3, T * 1.08), Math.max(1.32, T * 1.1), 1.28], [0, 0, 0], 0.9, true);
        break;
    }
    // Taille, hauteur, inclinaison
    const k = 1 + p.z * 0.09;
    g.scale.setScalar(k);
    g.position.y = p.y * 0.035;
    g.rotation.z = -p.r * 0.087;
    this.hatGroup = g;
    this.head.add(g);
  }

  /** Grandeur (h) et Carrure (w), de −4 à 4 : allonge / élargit le corps ; bras et jambes s'affinent avec la carrure. */
  setBody(h: number, w: number, prop = { arm: 1, leg: 1, head: 1 }) {
    const kh = 1 + h * 0.12;
    const kw = 1 + w * 0.1;
    const kl = 1 + w * 0.12;
    this.bodyU.value.set(kw, kh, kl);
    for (const [k, rest] of Object.entries(this.pivotRest)) {
      const pv = this.pivots[k as keyof typeof this.pivots];
      pv.position.set(rest.x * kw, -0.86 + (rest.y + 0.86) * kh, rest.z * kw);
      // Longueur des bras et des jambes : étirées depuis l'épaule / la hanche
      pv.scale.set(1, k.startsWith('arm') ? prop.arm : prop.leg, 1);
    }
    const hip = this.pivots.leg_L?.position.y ?? -0.86 + (-1.86 + 0.86) * kh;
    this.bottom = hip + (META.ground + 1.86) * kh * prop.leg;
    // Taille de la tête : agrandie autour du cou (le menton reste en place)
    this.headK = prop.head;
    this.head.scale.setScalar(prop.head);
    this.head.position.y = -0.86 * (1 - prop.head);
  }
  /** Taille de la tête (proportions) */
  private headK = 1;
  /** Hauteur réelle d'un point de la tête (repère de la tête → personnage), pour le cadrage */
  headY(y: number) {
    return -0.86 + (y + 0.86) * this.headK;
  }

  /** Bas long (manteau, robe, jupe), capuche du sweat et accessoire : pièces ajoutées autour du corps. */
  private clothes: THREE.Group | null = null;
  private clothesKey = '';
  private setClothes(o: number, x: number, h: number, w: number) {
    const key = `${o}|${x}|${h}|${w}|${this.pivots.leg_L?.scale.y ?? 1}`;
    if (key === this.clothesKey) return;
    this.clothesKey = key;
    if (this.clothes) {
      this.root.remove(this.clothes);
      this.clothes.traverse((m) => (m as THREE.Mesh).geometry?.dispose());
    }
    const g = new THREE.Group();
    this.clothes = g;
    this.root.add(g);
    if (!o && !x) return;
    const kh = 1 + h * 0.12;
    const kw = 1 + w * 0.1;
    const Y = (y: number) => -0.86 + (y + 0.86) * kh;
    const add = (geo: THREE.BufferGeometry, zone: number, pos: number[], scale = [1, 1, 1], rot = [0, 0, 0], shade = 1, double = false) => {
      const n = geo.getAttribute('position').count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) col.set([(zone + 0.5) / 8, shade, 1], i * 3);
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(geo, double ? this.matDouble : this.mat);
      m.position.set(pos[0] * kw, pos[1], pos[2] * kw);
      m.scale.set(scale[0] * kw, scale[1], scale[2] * kw);
      m.rotation.set(rot[0], rot[1], rot[2]);
      const out = new THREE.Mesh(geo, this.outMat);
      out.renderOrder = -1;
      m.add(out);
      g.add(m);
      return m;
    };
    // Manteau, robe, jupe : cône ouvert des hanches aux genoux, par-dessus les jambes
    if (o >= 6) {
      const top = Y(-1.78);
      const legLen = 0.76 * kh * (this.pivots.leg_L?.scale.y ?? 1);
      const len = legLen * (o === 6 ? 0.62 : o === 7 ? 0.55 : 0.46);
      const flare = o === 6 ? 1.12 : 1.42;
      add(new THREE.CylinderGeometry(1, flare, len, 40, 1, true), o === 8 ? ZONE_PANTS : ZONE_SHIRT, [0, top - len / 2, 0.13], [0.45, 1, 0.4], [0, 0, 0], 1, true);
    }
    // Capuche du sweat : rabattue dans le dos
    if (o === 5) {
      add(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), ZONE_SHIRT, [0, Y(-0.98), -0.27], [0.38, 0.3 * kh, 0.16], [-0.25, 0, 0], 0.8, true);
      add(new THREE.TorusGeometry(0.3, 0.075, 10, 32, Math.PI * 1.2), ZONE_SHIRT, [0, Y(-0.9), 0.08], [1.05, 1, 1], [Math.PI / 2, 0, Math.PI * -0.1 + Math.PI], 0.85);
    }
    switch (x) {
      case 1: // écharpe
        add(new THREE.TorusGeometry(0.3, 0.11, 12, 36), ZONE_ACC, [0, Y(-0.92), 0.12], [1.12, 1, 1.05], [Math.PI / 2 + 0.12, 0, 0]);
        add(new THREE.CapsuleGeometry(0.075, 0.34, 6, 12), ZONE_ACC, [0.16, Y(-1.2), 0.47], [1, 1, 0.45], [0.18, 0, 0.12], 0.9);
        break;
      case 2: // collier : le devant descend sur la poitrine
        add(new THREE.TorusGeometry(0.45, 0.02, 8, 48), ZONE_ACC, [0, Y(-0.95), 0.1], [0.8, 1, 1], [Math.PI / 2 + 0.5, 0, 0]);
        add(new THREE.OctahedronGeometry(0.055), ZONE_ACC, [0, Y(-1.22), 0.52], [1, 1.3, 0.5]);
        break;
      case 3: // nœud papillon, sous le menton
        add(new THREE.ConeGeometry(0.09, 0.17, 12), ZONE_ACC, [-0.095, Y(-1.07), 0.49], [1, 1, 0.5], [0, 0, -Math.PI / 2]);
        add(new THREE.ConeGeometry(0.09, 0.17, 12), ZONE_ACC, [0.095, Y(-1.07), 0.49], [1, 1, 0.5], [0, 0, Math.PI / 2]);
        add(new THREE.SphereGeometry(0.04, 12, 8), ZONE_ACC, [0, Y(-1.07), 0.51], [1, 1, 0.8], [0, 0, 0], 0.7);
        break;
      case 4: { // cravate
        add(new THREE.SphereGeometry(0.05, 12, 8), ZONE_ACC, [0, Y(-1.06), 0.5], [1, 1, 0.7], [0, 0, 0], 0.7);
        const tie = new THREE.CylinderGeometry(0.035, 0.075, 0.48, 4, 1);
        tie.translate(0, -0.24, 0);
        add(tie, ZONE_ACC, [0, Y(-1.08), 0.51], [1.6, kh, 0.3], [-0.06, Math.PI / 4, 0]);
        break;
      }
      case 5: // sac à dos (et ses bretelles par-dessus les épaules)
        add(new THREE.CapsuleGeometry(0.26, 0.28, 8, 16), ZONE_ACC, [0, Y(-1.36), -0.36], [1, kh, 0.55], [0, 0, 0], 0.95);
        add(new THREE.BoxGeometry(0.34, 0.16, 0.1), ZONE_ACC, [0, Y(-1.52), -0.5], [1, 1, 1], [0, 0, 0], 0.8);
        for (const sx of [-1, 1]) add(new THREE.TorusGeometry(0.33, 0.035, 8, 32, Math.PI * 1.15), ZONE_ACC, [sx * 0.25, Y(-1.22), 0.08], [1, 1.15 * kh, 1], [0, Math.PI / 2, -Math.PI * 0.08], 0.9);
        break;
    }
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

  /** Épaisseur du contour pour une image de cette taille (pixels). */
  setOutline(w: number, h: number) {
    this.outlineU.uRes.value.set(w, h);
    this.outlineU.uOutPx.value = Math.max(1.4, Math.min(w, h) / 170);
  }
}

/** Haut et bas du personnage (repère three) : pour le cadrage. */
export const V2_TOP = META.top;
export const V2_BOTTOM = META.ground;

/** Rendu de contrôle (outils de développement) : renvoie un renderer et la scène, avec le même three que le site. */
export function devRenderer(size: number) {
  const c = document.createElement('canvas');
  const r = new THREE.WebGLRenderer({ canvas: c, antialias: true, preserveDrawingBuffer: true });
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.setSize(size, size, false);
  r.setClearColor(0xffffff, 1);
  return { THREE, r, c, scene: new THREE.Scene() };
}

/** Demi-largeur du visage 2D à une hauteur (même formule que three3d.ts, sans dépendre de lui). */
function faceHalfWidth(ySvg: number, shape: number): number {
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
