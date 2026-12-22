import { seeded } from '../../bouille/model';
import { STICKER_INK } from '../common/stickers';

/**
 * Décor de la place, dessiné par le code : pavés en perspective, village au loin, arbres, fontaine…
 * Les couleurs sont des variables CSS (jour / nuit, voir Decor.svelte). `--p-ink` : trait d'encre, plus pâle au loin.
 */
const n = (v: number) => v.toFixed(1);
const flat = (d: string, fill: string, o = 1) => `<path d="${d}" fill="${fill}" stroke="none"${o < 1 ? ` opacity="${o}"` : ''}/>`;

// ---------- Sol ----------

/** Repère du sol : 1000 × 1000, étiré à la taille de la place. Point de fuite au-dessus de l'horizon (vue plongeante). */
const V = -620;
const FOCAL = 1;
const ground = (x: number, z: number): [number, number] => {
  const s = FOCAL / (FOCAL + z);
  return [500 + x * s, V + (1000 - V) * s];
};
/** Profondeur d'un point à la hauteur y du sol (0 = horizon, 1000 = bas de l'écran) */
const depth = (y: number) => (1000 - V) / (y - V) - 1;

/** Pavés en cercles autour de la fontaine : trois teintes, un trait commun. `ry` : hauteur du centre ; `wide` : étirement en largeur. */
export function paving(cy: number, wide: number, rings: number): string {
  const rnd = seeded(41);
  const z0 = depth(cy);
  const at = (r: number, a: number) => ground(r * Math.cos(a) * wide, z0 + (r * Math.sin(a)) / 420);
  const arc = (r: number, a0: number, a1: number, first: string) => {
    let d = '';
    const steps = Math.max(2, Math.ceil(Math.abs(a1 - a0) / 0.16));
    for (let i = 0; i <= steps; i++) {
      const [x, y] = at(r, a0 + ((a1 - a0) * i) / steps);
      d += `${i ? 'L' : first}${n(x)} ${n(y)}`;
    }
    return d;
  };
  const disc = (r: number) => arc(r, 0, Math.PI * 2, 'M') + 'Z';
  const tones = ['', '', '', ''];
  const R0 = 62, dr = 47;
  for (let k = 0; k < rings; k++) {
    const r0 = R0 + k * dr, r1 = r0 + dr;
    const count = Math.round((Math.PI * 2 * (r0 + dr / 2)) / 74);
    const off = (k % 2) * 0.5 + rnd() * 0.3;
    for (let i = 0; i < count; i++) {
      const a0 = ((i + off) / count) * Math.PI * 2, a1 = ((i + 1 + off) / count) * Math.PI * 2;
      // Hors de l'écran : inutile
      const [mx, my] = at((r0 + r1) / 2, (a0 + a1) / 2);
      if (mx < -90 || mx > 1090 || my > 1300 || at(r1, (a0 + a1) / 2)[1] < -40) continue;
      tones[Math.min(3, Math.floor(rnd() * 4.4))] += arc(r1, a0, a1, 'M') + arc(r0, a1, a0, 'L') + 'Z';
    }
  }
  const last = R0 + rings * dr;
  const stones = tones.map((d, i) => `<path d="${d}" fill="var(--p-stone${i + 1})"/>`).join('');
  return `<path d="${disc(last + 26)}" fill="var(--p-shade)" stroke="none"/><path d="${disc(last + 14)}" fill="var(--p-border)" stroke="var(--p-ink)" stroke-width="2.4"/>` +
    `<g stroke="var(--p-joint)" stroke-width="2" stroke-linejoin="round">${stones}</g><path d="${disc(last)}" fill="none" stroke="var(--p-ink)" stroke-width="1.8"/>`;
}

/** Touffes d'herbe et fleurs, semées hors des pavés (repère de l'écran, en px d'une image 1000 × 1000 non étirée). */
export const tuft = (flower?: string) =>
  `<path d="M4 20Q4 11 0 6Q8 9 9 16Q10 6 14 1Q17 9 14 17Q18 10 24 9Q19 14 19 20Z" fill="var(--p-tuft)" stroke="var(--p-ink)" stroke-width="1.6"/>` +
  (flower ? `<g stroke="var(--p-ink)" stroke-width="1.4"><circle cx="14" cy="2" r="4.6" fill="${flower}"/><circle cx="14" cy="2" r="1.6" fill="#ffe08a" stroke="none"/><circle cx="2" cy="6" r="3.6" fill="${flower}"/><circle cx="2" cy="6" r="1.2" fill="#ffe08a" stroke="none"/></g>` : '');

// ---------- Au loin ----------

const house = (x: number, base: number, w: number, h: number, wall: string, roof: string, o: { win?: number; chimney?: boolean; tower?: boolean; flag?: string } = {}) => {
  const top = base - h, rh = o.tower ? w * 1.05 : w * 0.42;
  const cols = o.win ?? 2;
  let win = '';
  for (let r = 0; r < (h > 62 ? 2 : 1); r++) {
    for (let c = 0; c < cols; c++) {
      const cx = x + ((c + 0.5) * w) / cols;
      win += `<path d="M${n(cx - 5)} ${n(top + 12 + r * 25)}h10v13h-10Z"/>`;
    }
  }
  return (o.chimney ? `<g class="smoke" stroke="none" fill="var(--p-cloud)"><circle cx="${n(x + w * 0.68 + 4)}" cy="${n(top - rh * 0.9 - 6)}" r="5"/><circle cx="${n(x + w * 0.68 + 5)}" cy="${n(top - rh * 0.9 - 6)}" r="6"/></g><path d="M${x + w * 0.68} ${top - rh * 0.9}h9v${n(rh * 0.7)}h-9Z" fill="${roof}"/>` : '') +
    `<path d="M${x} ${top}h${w}v${h}h${-w}Z" fill="${wall}"/>` + flat(`M${x + w * 0.76} ${top + 1}h${n(w * 0.24 - 1)}v${h}h${n(-w * 0.24 + 1)}Z`, 'var(--p-side)') +
    `<path d="M${x - 7} ${top + 1}L${x + w / 2} ${n(top - rh)}L${x + w + 7} ${top + 1}Z" fill="${roof}"/>` + flat(`M${x + w / 2} ${n(top - rh + 2)}L${x + w + 4} ${top}H${x + w * 0.66}Z`, 'var(--p-side)') +
    `<g fill="var(--p-window)" stroke-width="1.6">${win}</g>` +
    (o.flag ? `<path d="M${x + w / 2} ${n(top - rh)}v-20" fill="none"/><path class="flag" d="M${x + w / 2} ${n(top - rh - 20)}l17 5.5l-17 6Z" fill="${o.flag}"/>` : '');
};
/** Boule de feuillage (contour en festons) */
const bush = (cx: number, base: number, w: number, h: number, fill: string) => {
  const k = Math.max(3, Math.round(w / 26));
  let d = `M${n(cx - w / 2)} ${base}`;
  for (let i = 0; i < k; i++) {
    const a0 = Math.PI - (i / k) * Math.PI, a1 = Math.PI - ((i + 1) / k) * Math.PI;
    const p = (a: number, m = 1): string => `${n(cx + Math.cos(a) * (w / 2) * m)} ${n(base - Math.sin(a) * h * m)}`;
    d += `Q${p((a0 + a1) / 2 + (Math.PI / k) * 0.3, 1.26)} ${p(a1)}`;
  }
  return `<path d="${d}Z" fill="${fill}"/>`;
};

/** Collines, village et arbres à l'horizon. Repère 1600 × 230, posé sur l'horizon (y = 230). */
export function horizon(): string {
  const W = ['var(--p-wall1)', 'var(--p-wall2)', 'var(--p-wall3)'], R = ['var(--p-roof1)', 'var(--p-roof2)', 'var(--p-roof3)'];
  const trees = (list: [number, number, number][], fill: string) => list.map(([x, w, h]) => bush(x, 232, w, h, fill)).join('');
  return `<path d="M-10 232V120Q120 60 300 104T640 92Q800 40 980 92T1330 84Q1480 50 1610 112V232Z" fill="var(--p-hill1)" stroke="none"/>` +
    `<path d="M-10 232V164Q160 112 380 156T820 146Q1040 104 1240 152T1610 146V232Z" fill="var(--p-hill2)" stroke="none"/>` +
    `<g stroke="var(--p-ink-far)" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">` +
    trees([[40, 130, 84], [172, 100, 60], [452, 110, 70], [706, 90, 52], [894, 96, 56], [1140, 120, 74], [1424, 110, 66], [1556, 130, 88]], 'var(--p-leaf-far)') +
    house(228, 232, 70, 70, W[0], R[0], { chimney: true }) + house(292, 232, 58, 52, W[2], R[1]) + house(346, 232, 46, 92, W[1], R[2], { win: 1 }) +
    house(520, 232, 74, 58, W[1], R[0], { win: 3, chimney: true }) + house(590, 232, 56, 78, W[0], R[1]) +
    house(776, 232, 48, 104, W[2], R[0], { win: 1, tower: true, flag: '#ffc94a' }) +
    house(960, 232, 66, 62, W[0], R[2], { chimney: true }) + house(1022, 232, 58, 82, W[2], R[0]) +
    house(1216, 232, 60, 86, W[1], R[1], { chimney: true }) + house(1274, 232, 72, 56, W[0], R[0], { win: 3 }) + house(1342, 232, 46, 74, W[2], R[2], { win: 1 }) +
    trees([[110, 90, 38], [420, 84, 32], [500, 70, 26], [690, 104, 34], [880, 110, 36], [1108, 78, 34], [1190, 74, 28], [1440, 100, 40]], 'var(--p-leaf-mid)') + '</g>';
}

/**
 * Lisière entre la place et le village : un talus d'herbe au bord irrégulier qui mord sur les pavés, des buissons fleuris,
 * et un chemin qui se resserre jusqu'à la tour. Pas de ligne droite entre le sol et le fond.
 * Repère W × 100, l'horizon est à y = 44.
 */
export function verge(W: number): string {
  const rnd = seeded(23);
  const c = W / 2;
  // Contour ondulé d'un point à l'autre (hauteurs entre lo et hi)
  const wave = (x0: number, y0: number, x1: number, y1: number, step: number, lo: number, hi: number) => {
    const k = Math.max(2, Math.round(Math.abs(x1 - x0) / step));
    let d = '';
    let px = x0, py = y0;
    for (let i = 1; i <= k; i++) {
      const x = i === k ? x1 : x0 + ((x1 - x0) * (i + (rnd() - 0.5) * 0.4)) / k;
      const y = i === k ? y1 : lo + rnd() * (hi - lo);
      d += `C${n(px + (x - px) * 0.4)} ${n(py)} ${n(px + (x - px) * 0.6)} ${n(y)} ${n(x)} ${n(y)}`;
      px = x, py = y;
    }
    return d;
  };
  // Le chemin : les pavés de la place passent entre les deux talus ; un raccord fondu les mène jusqu'à la tour
  const road = `M${c - 6} 33Q${c - 16} 48 ${c - 40} 72H${c + 40}Q${c + 22} 52 ${c + 12} 33Z`;
  const side = (s: 1 | -1) => {
    const end = s < 0 ? -12 : W + 12;
    const near = s < 0 ? `C${c - 16} 50 ${c - 6} 56 ${c - 38} 70` : `C${c + 16} 48 ${c + 20} 58 ${c + 38} 70`;
    const edge = wave(c + s * 38, 70, end, 80, 34, 66, 84);
    const low = `M${c + s * (s < 0 ? 5 : 11)} 35${near}${edge}`;
    return `<path d="${low}V26H${c}Z" transform="translate(0 5)" fill="var(--p-shade)" stroke="none"/>` +
      `<path d="${low}L${end} 26${wave(end, 26, c + s * (s < 0 ? 5 : 11), 35, 58, 22, 34)}Z" fill="var(--p-grass1)" stroke="none"/>` +
      `<path d="${low}" fill="none" stroke="var(--p-verge)" stroke-width="2.4"/>`;
  };
  // Buissons, touffes et fleurs, plus serrés vers les côtés ; rien devant le chemin
  const FLOWERS = ['#ff93bd', '#ffd257', '#fffdf7'];
  let green = '';
  for (let x = 6, i = 0; x < W; x += 30 + rnd() * 34, i++) {
    if (Math.abs(x - c) < 34) continue;
    const w = 34 + rnd() * 34, base = 46 + rnd() * 14, h = 15 + rnd() * 13;
    green += bush(x, base, w, h, i % 3 ? 'var(--p-leaf-mid)' : 'var(--p-leaf-far)');
    if (i % 2 === 0) for (let k = 0; k < 3; k++) green += `<circle cx="${n(x + (k - 1) * w * 0.24)}" cy="${n(base - h * (0.35 + rnd() * 0.45))}" r="2.6" fill="${FLOWERS[(i + k) % 3]}" stroke-width="1"/>`;
  }
  let blades = '';
  for (let x = 14; x < W; x += 26 + rnd() * 30) {
    if (Math.abs(x - c) < 46) continue;
    const y = 64 + rnd() * 8;
    blades += `M${n(x)} ${n(y)}l-3 -6M${n(x + 2)} ${n(y)}l0.6 -8M${n(x + 4)} ${n(y)}l4 -5`;
  }
  return `<g stroke="var(--p-ink-far)" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">` +
    `<defs><linearGradient id="verge-road" x1="0" y1="0" x2="0" y2="1"><stop offset="0.3" stop-color="var(--p-stone1)"/><stop offset="0.9" stop-color="var(--p-stone1)" stop-opacity="0"/></linearGradient></defs>` +
    `<path d="${road}" fill="url(#verge-road)" stroke="none"/><path d="M${c - 9} 42Q${c + 3} 45 ${c + 14} 42" fill="none" stroke="var(--p-joint)"/>` +
    side(-1) + side(1) + green + `<path d="${blades}" fill="none" stroke="var(--p-tuft)" stroke-width="2"/></g>`;
}

export const cloud = `<g stroke="var(--p-cloud-ink)" stroke-width="2.6" stroke-linejoin="round"><path d="M22 58Q4 58 5 44Q6 32 20 32Q22 14 41 14Q54 14 60 24Q68 16 80 20Q92 24 91 36Q107 36 107 48Q107 58 92 58Z" fill="var(--p-cloud)"/></g>` +
  flat('M23 56.6Q12 56 8 50Q24 54 44 50Q70 56 104 46Q105 56.6 92 56.6Z', 'var(--p-cloud-shade)');

// ---------- Objets posés sur la place (z = hauteur du pied) ----------

const obj = (vb: string, body: string) => ({ vb, svg: `<g stroke="${STICKER_INK}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${body}</g>` });

const tree = (a: string, b: string, c: string) =>
  obj('0 0 160 220', `<ellipse cx="82" cy="208" rx="50" ry="9" fill="var(--p-shade)" stroke="none"/>` +
    `<path d="M70 206Q74 176 71 142H93Q91 176 97 206Q84 211 70 206Z" fill="#9a6440"/>` + flat('M85 143H91.6Q90 176 95 205Q90 207.4 86 207.6Q87 170 85 143Z', '#764829') +
    `<path d="M80 152Q62 152 52 142" fill="none" stroke-width="6"/>` +
    `<path d="M34 152Q8 148 12 122Q-2 100 18 84Q14 56 42 48Q50 18 82 20Q112 14 122 44Q150 50 146 80Q162 98 148 120Q150 148 120 150Q104 164 84 154Q58 168 34 152Z" fill="${a}"/>` +
    flat('M35 150Q14 146 15 128Q36 140 60 130Q80 146 104 130Q128 134 144 104Q150 118 145.6 124Q144 146 120 148Q104 161 84 151.4Q58 165 35 150Z', b) +
    flat('M28 86Q26 64 50 58Q58 34 80 32Q64 44 66 58Q44 64 46 80Q34 78 28 86Z', c) +
    `<g fill="none" stroke-width="2.2"><path d="M50 104Q58 114 70 106"/><path d="M96 78Q106 88 118 78"/><path d="M84 124Q94 130 102 120"/></g>`);

const lamp = obj('0 0 60 190', `<ellipse cx="30" cy="182" rx="17" ry="4.5" fill="var(--p-shade)" stroke="none"/><circle cx="30" cy="34" r="29" fill="var(--p-glow)" stroke="none"/>` +
  `<path d="M27 56H33V172H27Z" fill="#4d6b5c"/><path d="M20 172H40L43 182H17Z" fill="#4d6b5c"/><path d="M24 96H36V102H24Z" fill="#5f8270"/>` +
  `<path d="M17 22H43L38 54H22Z" fill="var(--p-lamp)"/><path d="M13 22Q30 2 47 22Z" fill="#4d6b5c"/><path d="M20 54H40V59H20Z" fill="#4d6b5c"/><circle cx="30" cy="8.6" r="3.4" fill="#4d6b5c"/>` + flat('M22 24.6H26L28 51H25Z', '#fff', 0.7));

const bench = obj('0 0 130 78', `<ellipse cx="66" cy="70" rx="58" ry="6" fill="var(--p-shade)" stroke="none"/><path d="M20 40V68M110 40V68" stroke-width="8"/><path d="M20 40V68M110 40V68" stroke="#4d6b5c" stroke-width="3.4"/>` +
  `<path d="M12 12H118V21H12ZM12 26H118V35H12Z" fill="#dba56c"/><path d="M7 41H123V50H7Z" fill="#ecbb82"/><path d="M7 50H123V55H7Z" fill="#b57a45"/>`);

const petals = (x: number, y: number, c: string) =>
  `<g transform="translate(${x} ${y})"><path d="M0 -7.6Q6 -8 5.6 -2.6Q9.6 1 5.6 4.4Q4 9 -1 7Q-6 8.6 -6.6 3.4Q-10 -1 -5.6 -3.6Q-5 -8.6 0 -7.6Z" fill="${c}" stroke-width="2"/><circle r="2.4" fill="#ffe08a" stroke="none"/></g>`;
/** Pot de peinture géant en jardinière */
const pot = (c: string, d: string, l: string, f: [string, string, string]) =>
  obj('0 0 90 104', `<ellipse cx="46" cy="96" rx="34" ry="6" fill="var(--p-shade)" stroke="none"/><path d="M14 46Q4 34 18 28Q14 14 30 16Q36 4 48 12Q62 4 68 17Q82 16 77 30Q88 38 75 47Z" fill="#5cb846"/>` + flat('M16 44Q30 34 44 40Q60 32 76 40L74 46H15Z', '#3d9430') +
    `<path d="M15 45H75V89Q75 96 45 96Q15 96 15 89Z" fill="#dfe6ea"/>` + flat('M62 46H73.7V88.6Q73 92 62 93.6Z', '#a9b7c0') + `<path d="M15.6 56H74.4V80Q45 87 15.6 80Z" fill="${c}" stroke-width="2"/>` + flat('M62 57H73.4V79Q68 80.6 62 81.6Z', d) + flat('M20 57.4H25V80.4L20 79.6Z', l) +
    `<path d="M12 42H78V49H12Z" fill="#f3f7f9"/>` + petals(26, 27, f[0]) + petals(47, 20, f[1]) + petals(66, 29, f[2]));

/** Fontaine : un crayon géant dans une vasque d'eau de couleur */
const fountain = obj('0 0 240 230', `<ellipse cx="121" cy="203" rx="112" ry="24" fill="var(--p-shade)" stroke="none"/>` +
  `<path d="M12 166V188Q12 216 120 216Q228 216 228 188V166Z" fill="var(--p-basin)"/>` + flat('M196 176L226.6 168V188Q226 205 196 210.4Z', 'var(--p-basin-shade)') +
  `<path d="M46 200V212M92 206V215.6M150 206V215.6M196 200V212" fill="none" stroke-width="2"/>` +
  `<ellipse cx="120" cy="166" rx="112" ry="27" fill="var(--p-basin-top)"/><ellipse cx="120" cy="167" rx="97" ry="20.5" fill="#54b9dd"/>` + flat('M24.4 165Q28 148 120 147.8Q212 148 215.6 165Q200 154.6 120 154.4Q40 154.6 24.4 165Z', '#3795bd') +
  `<g class="rings" fill="none" stroke="#d9f4fb" stroke-width="2.4"><ellipse cx="54" cy="166" rx="25" ry="7.4"/><ellipse cx="186" cy="166" rx="25" ry="7.4"/></g><path d="M56 172Q70 177 86 173M158 175Q172 178 186 172M100 180Q118 184 134 180" fill="none" stroke="#d9f4fb" stroke-width="3"/>` +
  // Crayon planté dans la vasque, pointe en l'air
  `<g transform="translate(120 20)"><path d="M-22 44L0 0L22 44Z" fill="#f6d9ab"/>` + flat('M5 42.8L0.6 4L19.6 42.8Z', '#deb27c') + `<path d="M-7.6 15.4L0 0L7.6 15.4Q0 11 -7.6 15.4Z" fill="#ff7a59"/>` +
  `<path d="M-22 44Q-15 34 -7.4 44Q0 34 7.4 44Q15 34 22 44V146Q0 153 -22 146Z" fill="#ffc94a"/>` + flat('M8 42.6Q15 36 20.7 43.6V145Q14.6 147.4 8 148.4Z', '#e8a226') + flat('M-17 42Q-13.6 39.4 -10.4 42V147.6L-17 146.4Z', '#ffe59a') + `<path d="M7.4 45V149M-7.4 45V149" fill="none" stroke-width="1.8"/></g>` +
  // Jets d'eau
  `<g fill="none" stroke-width="8.4"><path d="M98 98Q62 84 54 162M142 98Q178 84 186 162"/><path d="M98 98Q62 84 54 162M142 98Q178 84 186 162" stroke="#a5e1f3" stroke-width="4"/><path class="jet" d="M98 98Q62 84 54 162M142 98Q178 84 186 162" stroke="#fff" stroke-width="3" stroke-dasharray="10 20"/></g>` +
  `<g fill="#d9f4fb" stroke-width="2"><ellipse cx="54" cy="165" rx="13" ry="4.6"/><ellipse cx="186" cy="165" rx="13" ry="4.6"/><ellipse cx="120" cy="169" rx="27" ry="6.4"/></g>`);

/** Guirlande de fanions tendue entre les deux lampadaires (repère 600 × 70) ; la nuit, ses ampoules s'allument. */
export function garland(): string {
  const at = (t: number): [number, number] => [t * 600, 5 + 4 * 46 * t * (1 - t)];
  const tones = ['#ff7a59', '#ffd257', '#3fa7e0', '#ff93bd', '#5ac3b4', '#8a6df0'];
  let out = '';
  for (let i = 0; i < 17; i++) {
    const [x0, y0] = at((i + 0.7) / 18.4), [x1, y1] = at((i + 1.5) / 18.4);
    out += `<path d="M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}L${n((x0 + x1) / 2)} ${n((y0 + y1) / 2 + 22)}Z" fill="${tones[i % 6]}"/>`;
    const [bx, by] = at((i + 1.6) / 18.4);
    if (i < 16) out += `<circle class="bulb" cx="${n(bx)}" cy="${n(by + 4)}" r="4" style="animation-delay:${n(-(i * 7 % 5) * 0.7)}s"/>`;
  }
  return `<g stroke="var(--p-ink)" stroke-width="2" stroke-linejoin="round"><path d="M0 5Q300 97 600 5" fill="none"/>${out}</g>`;
}

/** Papillon : deux ailes qui battent. */
export const butterfly = (c: string) =>
  `<g stroke="${STICKER_INK}" stroke-width="1.6" stroke-linejoin="round"><path class="wing" d="M10 10Q2 -1 1 6Q0 11 9 11Q3 13 5 17Q8 19 10 12Z" fill="${c}"/><path class="wing" d="M10 10Q18 -1 19 6Q20 11 11 11Q17 13 15 17Q12 19 10 12Z" fill="${c}"/><path d="M10 6V16" stroke-width="2.4" stroke-linecap="round"/></g>`;

/** x, y : pied de l'objet (% de la place) ; w : largeur en px à l'échelle 1 ; `solid` : les Bouilles passent autour. */
export interface Prop { vb: string; svg: string; x: number; y: number; w: number; solid?: boolean }
const G1 = tree('var(--p-leaf)', 'var(--p-leaf-shade)', 'var(--p-leaf-light)');
const G2 = tree('var(--p-leaf2)', 'var(--p-leaf2-shade)', 'var(--p-leaf2-light)');
const P1 = pot('#ff7a59', '#dd5438', '#ffb39f', ['#ffd257', '#fffdf7', '#ff93bd']);
const P2 = pot('#8a6df0', '#6a4fcb', '#b9a6ff', ['#ff93bd', '#ffd257', '#fffdf7']);

export const PROPS_WIDE: Prop[] = [
  { ...G1, x: 3, y: 47, w: 190 }, { ...G2, x: 97.5, y: 45, w: 180 }, { ...G2, x: 1, y: 84, w: 250 }, { ...G1, x: 99, y: 80, w: 236 },
  { ...lamp, x: 20.5, y: 45, w: 50 }, { ...lamp, x: 79.5, y: 45, w: 50 },
  { ...bench, x: 88.5, y: 53, w: 112, solid: true }, { ...bench, x: 12, y: 55, w: 112, solid: true },
  { ...P1, x: 13, y: 95, w: 84, solid: true }, { ...P2, x: 63, y: 34.5, w: 50 }, { ...P1, x: 37, y: 34.5, w: 50 },
  { ...fountain, x: 50, y: 52, w: 210, solid: true },
];
export const PROPS_NARROW: Prop[] = [
  { ...G1, x: 0, y: 36, w: 104 }, { ...G2, x: 100, y: 36, w: 104 }, { ...G2, x: -3, y: 92, w: 130 },
  { ...fountain, x: 50, y: 37, w: 104, solid: true }, { ...P1, x: 10, y: 98, w: 48, solid: true },
];
