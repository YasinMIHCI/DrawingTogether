/**
 * Défis : un thème par semaine (lundi → dimanche) et un petit sujet par jour (croquis rapide), les mêmes pour tout
 * le monde, sans rien à gérer côté serveur. Clé d'un défi : « 2026-W48 » (semaine) ou « 2026-11-24 » (jour).
 */

export interface Theme {
  icon: string;
  fr: string;
  en: string;
}

export const THEMES: Theme[] = [
  { icon: '🐉', fr: 'Dragons', en: 'Dragons' },
  { icon: '🏝️', fr: 'Une île déserte', en: 'A desert island' },
  { icon: '🤖', fr: 'Robots', en: 'Robots' },
  { icon: '🍕', fr: 'Ton plat préféré', en: 'Your favourite food' },
  { icon: '👻', fr: 'Fantômes et monstres', en: 'Ghosts and monsters' },
  { icon: '🚀', fr: "Dans l'espace", en: 'In space' },
  { icon: '🐱', fr: 'Chats en folie', en: 'Crazy cats' },
  { icon: '🏰', fr: 'Un château', en: 'A castle' },
  { icon: '🌧️', fr: 'Un jour de pluie', en: 'A rainy day' },
  { icon: '🦸', fr: 'Invente un super-héros', en: 'Invent a superhero' },
  { icon: '🌊', fr: 'Sous la mer', en: 'Under the sea' },
  { icon: '🎂', fr: "Un gâteau d'anniversaire", en: 'A birthday cake' },
  { icon: '🦖', fr: 'Dinosaures', en: 'Dinosaurs' },
  { icon: '🌸', fr: 'Le printemps', en: 'Spring' },
  { icon: '🎵', fr: 'Dessine une chanson', en: 'Draw a song' },
  { icon: '🪄', fr: 'Magie', en: 'Magic' },
  { icon: '🚲', fr: 'Un voyage', en: 'A journey' },
  { icon: '🍄', fr: 'Une forêt enchantée', en: 'An enchanted forest' },
  { icon: '🐧', fr: 'Animaux du froid', en: 'Cold-weather animals' },
  { icon: '🏙️', fr: 'La ville la nuit', en: 'The city at night' },
  { icon: '👽', fr: 'Extraterrestres', en: 'Aliens' },
  { icon: '🎃', fr: 'Citrouilles', en: 'Pumpkins' },
  { icon: '☕', fr: 'Un moment calme', en: 'A quiet moment' },
  { icon: '🧙', fr: 'Sorciers et sorcières', en: 'Wizards and witches' },
  { icon: '🐸', fr: 'Grenouilles', en: 'Frogs' },
  { icon: '🎮', fr: 'Ton jeu préféré', en: 'Your favourite game' },
  { icon: '⛄', fr: "L'hiver", en: 'Winter' },
  { icon: '🌋', fr: 'Un volcan', en: 'A volcano' },
  { icon: '🪐', fr: 'Une planète inventée', en: 'A made-up planet' },
  { icon: '🦊', fr: 'Renards', en: 'Foxes' },
  { icon: '🏴‍☠️', fr: 'Pirates', en: 'Pirates' },
  { icon: '🌻', fr: 'Un jardin', en: 'A garden' },
  { icon: '😴', fr: 'Un rêve bizarre', en: 'A weird dream' },
  { icon: '🚂', fr: 'Un train', en: 'A train' },
  { icon: '🎪', fr: 'Le cirque', en: 'The circus' },
  { icon: '🐝', fr: 'Insectes', en: 'Bugs' },
  { icon: '🍦', fr: "L'été", en: 'Summer' },
  { icon: '🦉', fr: 'Oiseaux', en: 'Birds' },
  { icon: '🏠', fr: 'Ta maison idéale', en: 'Your dream house' },
  { icon: '🧸', fr: 'Un jouet', en: 'A toy' },
  { icon: '⚔️', fr: 'Chevaliers', en: 'Knights' },
  { icon: '🌈', fr: 'Arc-en-ciel', en: 'Rainbow' },
  { icon: '🐙', fr: 'Pieuvres', en: 'Octopuses' },
  { icon: '🎨', fr: 'Autoportrait', en: 'Self-portrait' },
  { icon: '🍂', fr: "L'automne", en: 'Autumn' },
  { icon: '🦄', fr: 'Créatures légendaires', en: 'Legendary creatures' },
  { icon: '🛸', fr: 'Le futur', en: 'The future' },
  { icon: '🐢', fr: 'Lent mais sûr', en: 'Slow but steady' },
  { icon: '🎭', fr: 'Émotions', en: 'Emotions' },
  { icon: '🍓', fr: 'Fruits', en: 'Fruit' },
  { icon: '🗺️', fr: 'Une carte au trésor', en: 'A treasure map' },
  { icon: '🎁', fr: 'Une surprise', en: 'A surprise' },
];

/** Sujets du jour : courts, faisables en un quart d'heure. */
export const DAILY: Theme[] = [
  { icon: '☂️', fr: 'Un parapluie', en: 'An umbrella' },
  { icon: '🥾', fr: 'Ta chaussure', en: 'Your shoe' },
  { icon: '🍌', fr: 'Une banane', en: 'A banana' },
  { icon: '🐌', fr: 'Un escargot', en: 'A snail' },
  { icon: '🔑', fr: 'Une clé', en: 'A key' },
  { icon: '☁️', fr: 'Un nuage avec un visage', en: 'A cloud with a face' },
  { icon: '🪴', fr: 'Une plante en pot', en: 'A potted plant' },
  { icon: '🧦', fr: 'Une chaussette perdue', en: 'A lost sock' },
  { icon: '🐟', fr: 'Un poisson', en: 'A fish' },
  { icon: '🕯️', fr: 'Une bougie', en: 'A candle' },
  { icon: '🎈', fr: 'Un ballon qui s\'envole', en: 'A balloon floating away' },
  { icon: '🍩', fr: 'Un beignet', en: 'A doughnut' },
  { icon: '🐞', fr: 'Une coccinelle', en: 'A ladybird' },
  { icon: '✋', fr: 'Ta main', en: 'Your hand' },
  { icon: '🧁', fr: 'Un petit gâteau', en: 'A cupcake' },
  { icon: '🪑', fr: 'Une chaise', en: 'A chair' },
  { icon: '🌙', fr: 'La Lune', en: 'The Moon' },
  { icon: '🦔', fr: 'Un hérisson', en: 'A hedgehog' },
  { icon: '🎒', fr: 'Ton sac', en: 'Your bag' },
  { icon: '🍋', fr: 'Un citron', en: 'A lemon' },
  { icon: '🪁', fr: 'Un cerf-volant', en: 'A kite' },
  { icon: '🐭', fr: 'Une souris', en: 'A mouse' },
  { icon: '🧢', fr: 'Une casquette', en: 'A cap' },
  { icon: '🌵', fr: 'Un cactus', en: 'A cactus' },
  { icon: '🫖', fr: 'Une théière', en: 'A teapot' },
  { icon: '🐻', fr: 'Un ours', en: 'A bear' },
  { icon: '🚗', fr: 'Une petite voiture', en: 'A little car' },
  { icon: '🍉', fr: 'Une pastèque', en: 'A watermelon' },
  { icon: '🔦', fr: 'Une lampe de poche', en: 'A torch' },
  { icon: '🐳', fr: 'Une baleine', en: 'A whale' },
  { icon: '👓', fr: 'Des lunettes', en: 'Glasses' },
  { icon: '🌂', fr: 'Une flaque d\'eau', en: 'A puddle' },
  { icon: '🦒', fr: 'Une girafe', en: 'A giraffe' },
  { icon: '🍞', fr: 'Une tartine', en: 'A slice of toast' },
  { icon: '⏰', fr: 'Un réveil', en: 'An alarm clock' },
  { icon: '🐿️', fr: 'Un écureuil', en: 'A squirrel' },
  { icon: '🎩', fr: 'Un chapeau magique', en: 'A magic hat' },
  { icon: '🍁', fr: 'Une feuille', en: 'A leaf' },
  { icon: '🐦', fr: 'Un oiseau sur un fil', en: 'A bird on a wire' },
  { icon: '🛁', fr: 'Une baignoire', en: 'A bathtub' },
  { icon: '🍒', fr: 'Des cerises', en: 'Cherries' },
  { icon: '🐕', fr: 'Un chien qui dort', en: 'A sleeping dog' },
  { icon: '🔔', fr: 'Une cloche', en: 'A bell' },
  { icon: '🌋', fr: 'Une montagne', en: 'A mountain' },
  { icon: '🥕', fr: 'Une carotte', en: 'A carrot' },
  { icon: '🐢', fr: 'Une tortue', en: 'A turtle' },
  { icon: '✏️', fr: 'Ton crayon', en: 'Your pencil' },
  { icon: '🧃', fr: 'Une brique de jus', en: 'A juice box' },
  { icon: '🌞', fr: 'Le soleil qui se lève', en: 'The sunrise' },
  { icon: '🦆', fr: 'Un canard', en: 'A duck' },
  { icon: '🪞', fr: 'Ton reflet', en: 'Your reflection' },
  { icon: '🍄', fr: 'Un champignon', en: 'A mushroom' },
  { icon: '🚪', fr: 'Une porte mystérieuse', en: 'A mysterious door' },
  { icon: '🐝', fr: 'Une abeille', en: 'A bee' },
  { icon: '🧤', fr: 'Des gants', en: 'Gloves' },
  { icon: '🎻', fr: 'Un instrument de musique', en: 'A musical instrument' },
  { icon: '🍪', fr: 'Un biscuit', en: 'A biscuit' },
  { icon: '🐈', fr: 'Un chat qui s\'étire', en: 'A cat stretching' },
  { icon: '⭐', fr: 'Une étoile filante', en: 'A shooting star' },
];

/** Jour (local) d'une date : « 2026-11-24 ». */
export function dayKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export const isDayKey = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(key);

/** Heures restantes avant minuit (défi du jour). */
export function hoursLeft(now = new Date()): number {
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return Math.max(1, Math.ceil((end.getTime() - now.getTime()) / 3600000));
}

/** Les derniers jours (le plus récent d'abord). */
export function recentDays(count: number, now = new Date()): string[] {
  return Array.from({ length: count }, (_, i) => dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
}

/** Semaine ISO d'une date (« 2026-W48 »). */
export function weekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day); // jeudi de la même semaine
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / 86400000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, '0')}`;
}

/** Lundi (local) de la semaine d'une date. */
export function mondayOf(date = new Date()): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

const EPOCH = Date.UTC(2024, 0, 1); // un lundi

/** Thème d'un défi, semaine ou jour (rotation fixe sur la liste). */
export function themeOf(key: string): Theme {
  if (isDayKey(key)) {
    const [y, m, d] = key.split('-').map(Number);
    const n = Math.round((Date.UTC(y, m - 1, d) - EPOCH) / 86400000);
    return DAILY[((n % DAILY.length) + DAILY.length) % DAILY.length];
  }
  const [y, w] = key.split('-W').map(Number);
  // Lundi de la semaine ISO « y-Www »
  const jan4 = new Date(Date.UTC(y, 0, 4));
  const monday = jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86400000 + (w - 1) * 7 * 86400000;
  const n = Math.round((monday - EPOCH) / (7 * 86400000));
  return THEMES[((n % THEMES.length) + THEMES.length) % THEMES.length];
}

/** Cette semaine et les précédentes (la plus récente d'abord). */
export function recentWeeks(count: number, now = new Date()): string[] {
  const out: string[] = [];
  const m = mondayOf(now);
  for (let i = 0; i < count; i++) {
    const d = new Date(m);
    d.setDate(m.getDate() - 7 * i);
    out.push(weekKey(d));
  }
  return out;
}

/** Jours restants avant la fin du défi (dimanche soir). */
export function daysLeft(now = new Date()): number {
  const end = mondayOf(now);
  end.setDate(end.getDate() + 7);
  return Math.max(0, Math.ceil((end.getTime() - now.getTime()) / 86400000));
}

export const themeName = (th: Theme, locale: string) => (locale === 'fr' ? th.fr : th.en);
