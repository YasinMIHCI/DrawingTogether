import type { Locale } from '../lib/i18n/i18n.svelte';

/** Mots de « Devine en direct », du plus facile au plus corsé. Au choix du dessinateur : un de chaque liste. */
const FR = {
  easy: `chat, chien, soleil, lune, maison, arbre, fleur, poisson, voiture, vélo, bateau, avion, pomme, banane, fraise, carotte, gâteau, glace, pizza, œuf,
    livre, crayon, ballon, chapeau, chaussure, lunettes, parapluie, clé, lit, chaise, table, porte, fenêtre, montagne, nuage, pluie, étoile, cœur, main, œil,
    bouche, nez, oreille, serpent, tortue, lapin, souris, vache, cochon, mouton, canard, papillon, abeille, araignée, escargot, robot, fusée, train, bus, camion,
    couteau, fourchette, tasse, bouteille, bougie, cadeau, sapin, feuille, champignon, citrouille, cerise, ananas, tomate, fromage, pain, lampe, horloge, téléphone, guitare, tambour`,
  medium: `éléphant, girafe, crocodile, pingouin, requin, baleine, pieuvre, kangourou, chauve-souris, hérisson, écureuil, renard, hibou, dinosaure, dragon, licorne, fantôme, sorcière, pirate, princesse,
    château, pont, phare, moulin, igloo, tente, pyramide, volcan, désert, île, cascade, arc-en-ciel, tornade, éclair, bonhomme de neige, hélicoptère, montgolfière, sous-marin, trottinette, tracteur,
    ambulance, camion de pompiers, feu rouge, ordinateur, télévision, appareil photo, microphone, piano, violon, trompette, épée, bouclier, couronne, bague, sac à dos, valise, échelle, marteau, scie, balançoire,
    toboggan, cerf-volant, skateboard, patins à glace, hamburger, frites, spaghetti, sushi, crêpe, pop-corn, sucette, chocolat chaud, brosse à dents, savon, baignoire, toilettes, miroir, aspirateur, cactus, tournesol,
    épouvantail, squelette, astronaute, clown, cuisinier, facteur, pompier, docteur, bébé, moustache, coccinelle, libellule, méduse, étoile de mer`,
  hard: `anniversaire, mariage, vacances, embouteillage, tremblement de terre, coup de soleil, cauchemar, rhume, chatouille, secret, silence, hiver, printemps, minuit, jumeaux, équilibre, gravité, jongleur, funambule, magicien,
    détective, vampire, momie, loup-garou, sirène, cyclope, trésor, labyrinthe, cabane, grenier, ascenseur, bibliothèque, boulangerie, cinéma, cirque, zoo, plage, camping, pique-nique, feu de camp,
    feu d'artifice, grande roue, montagnes russes, château de sable, course de chevaux, escalade, plongée, surf, karaté, tir à l'arc, basket, tennis, patinage, yoga, sieste, ronflement, bain moussant, toile d'araignée, boule de cristal, tapis volant,
    baguette magique, machine à laver, distributeur, télécommande, selfie, clé USB, trou noir, voie lactée, extraterrestre, soucoupe volante, chasse au trésor, bataille de neige, partie d'échecs, cochon d'inde, poisson rouge, mille-pattes, ver de terre, caméléon, paresseux, lampadaire,
    boîte aux lettres, passage piéton, parachute, trampoline, sablier, boussole, iceberg, avalanche, éclipse, tour Eiffel`,
};
const EN: typeof FR = {
  easy: `cat, dog, sun, moon, house, tree, flower, fish, car, bike, boat, plane, apple, banana, strawberry, carrot, cake, ice cream, pizza, egg,
    book, pencil, ball, hat, shoe, glasses, umbrella, key, bed, chair, table, door, window, mountain, cloud, rain, star, heart, hand, eye,
    mouth, nose, ear, snake, turtle, rabbit, mouse, cow, pig, sheep, duck, butterfly, bee, spider, snail, robot, rocket, train, bus, truck,
    knife, fork, cup, bottle, candle, present, leaf, mushroom, pumpkin, cherry, pineapple, tomato, cheese, bread, lamp, clock, phone, guitar, drum`,
  medium: `elephant, giraffe, crocodile, penguin, shark, whale, octopus, kangaroo, bat, hedgehog, squirrel, fox, owl, dinosaur, dragon, unicorn, ghost, witch, pirate, princess,
    castle, bridge, lighthouse, windmill, igloo, tent, pyramid, volcano, desert, island, waterfall, rainbow, tornado, lightning, snowman, helicopter, hot air balloon, submarine, scooter, tractor,
    ambulance, fire truck, traffic light, computer, television, camera, microphone, piano, violin, trumpet, sword, shield, crown, ring, backpack, suitcase, ladder, hammer, saw, swing,
    slide, kite, skateboard, ice skates, hamburger, french fries, spaghetti, sushi, pancake, popcorn, lollipop, hot chocolate, toothbrush, soap, bathtub, toilet, mirror, vacuum cleaner, cactus, sunflower,
    scarecrow, skeleton, astronaut, clown, chef, mailman, firefighter, doctor, baby, mustache, ladybug, dragonfly, jellyfish, starfish`,
  hard: `birthday, wedding, holiday, traffic jam, earthquake, sunburn, nightmare, cold, tickle, secret, silence, winter, spring, midnight, twins, balance, gravity, juggler, tightrope walker, magician,
    detective, vampire, mummy, werewolf, mermaid, cyclops, treasure, maze, treehouse, attic, elevator, library, bakery, cinema, circus, zoo, beach, camping, picnic, campfire,
    fireworks, ferris wheel, roller coaster, sandcastle, horse race, climbing, diving, surfing, karate, archery, basketball, tennis, ice skating, yoga, nap, snoring, bubble bath, spider web, crystal ball, flying carpet,
    magic wand, washing machine, vending machine, remote control, selfie, black hole, milky way, alien, flying saucer, treasure hunt, snowball fight, chess game, guinea pig, goldfish, centipede, earthworm, chameleon, sloth, street lamp,
    mailbox, crosswalk, parachute, trampoline, hourglass, compass, iceberg, avalanche, eclipse, eiffel tower`,
};
const list = (s: string) => s.split(',').map((w) => w.trim().replace(/\s+/g, ' ')).filter(Boolean);
export const WORDS: Record<Locale, [string[], string[], string[]]> = {
  fr: [list(FR.easy), list(FR.medium), list(FR.hard)],
  en: [list(EN.easy), list(EN.medium), list(EN.hard)],
};

/** Trois mots au choix, un par difficulté, en évitant ceux déjà sortis (tant qu'il en reste). */
export function pickWords(locale: Locale, used: ReadonlySet<string>, rand = Math.random): string[] {
  return WORDS[locale].map((all) => {
    const fresh = all.filter((w) => !used.has(w));
    const from = fresh.length ? fresh : all;
    return from[Math.floor(rand() * from.length)];
  });
}

/** Forme comparable d'un mot : sans accents, majuscules, articles, espaces ni ponctuation, au singulier. */
export function plain(s: string): string {
  const words = s.toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ').split(/[^a-z0-9]+/).filter(Boolean);
  while (words.length > 1 && /^(le|la|les|l|un|une|des|du|d|the|a|an)$/.test(words[0])) words.shift();
  return words.map((w) => (w.length > 3 ? w.replace(/[sx]$/, '') : w)).join('');
}

function distance(a: string, b: string): number {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/** Compare une proposition au mot : trouvé, presque (une faute de frappe, un mot en trop…) ou non. */
export function judge(guess: string, word: string): 'ok' | 'close' | 'no' {
  const g = plain(guess);
  const w = plain(word);
  if (!g) return 'no';
  if (g === w) return 'ok';
  if (w.length >= 4 && distance(g, w) <= (w.length >= 8 ? 2 : 1)) return 'close';
  if (g.length >= 4 && w.length >= 4 && (g.includes(w) || w.includes(g))) return 'close';
  return 'no';
}

/** Le mot en cases : espaces et tirets visibles, `shown` lettres dévoilées (toujours les mêmes pour une graine). */
export function pattern(word: string, shown: number, seed: number): string[] {
  const chars = [...word];
  const letters = chars.map((c, i) => (/[\p{L}\p{N}]/u.test(c) ? i : -1)).filter((i) => i >= 0);
  const order = letters.map((i) => ({ i, k: Math.imul(i + 1, 2654435761) ^ Math.imul(seed + i, 1597334677) })).sort((a, b) => a.k - b.k);
  const open = new Set(order.slice(0, shown).map((o) => o.i));
  return chars.map((c, i) => (letters.includes(i) && !open.has(i) ? '_' : c));
}

/** Lettres dévoilées selon le temps écoulé (0 à 1) : une à mi-temps, une autre aux trois quarts pour les mots longs. */
export function hints(word: string, elapsed: number): number {
  const n = [...word].filter((c) => /[\p{L}\p{N}]/u.test(c)).length;
  if (n <= 3) return elapsed >= 0.75 ? 1 : 0;
  return (elapsed >= 0.5 ? 1 : 0) + (elapsed >= 0.75 ? Math.max(1, Math.floor(n / 6)) : 0);
}
