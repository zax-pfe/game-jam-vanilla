import { OBSTACLE_SPACING } from "../../Game/config.js";

/**
 * Où les objets apparaissent : on prépare la cheminée mur par mur.
 * Entre deux murs : quelques lignes de cookies, parfois des shots, et des malus (feu, charbon).
 */

// Règles d'apparition
export const RULES = {
  cookieLines: { min: 3, max: 4 },
  cookiesPerLine: { min: 3, max: 5 },
  shotChance: 0.4,
  shots: { min: 1, max: 2 },
  malus: { min: 1, max: 2 }, // feu ou charbon, au hasard
  malusGap: 10, // écart minimum entre deux malus
};

// Les 8 places possibles, sur les bords de la cheminée (−1 / 0 / 1 = gauche / milieu / droite, bas / milieu / haut).
const SPOTS = [
  [-1, 1],
  [0, 1],
  [1, 1],
  [-1, 0],
  [1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
];

const LINE_GAP = 1.4;
const WALL_MARGIN = 3;
const START_MARGIN = 6;

/**
 * Tout ce qui apparaît entre le mur `index` et le suivant.
 * Renvoie [{ type, x, y, z }] ; z est la place sur le parcours (comme les murs).
 */
export function planSegment(index, range) {
  const start =
    -index * OBSTACLE_SPACING - (index === 0 ? START_MARGIN : WALL_MARGIN);
  const end = -(index + 1) * OBSTACLE_SPACING + WALL_MARGIN;
  const spawns = [];
  const taken = [];

  // Lignes de cookies : une par tranche de la longueur, chacune à une place au hasard.
  const lines = randomInt(RULES.cookieLines);
  const slot = (start - end) / lines;
  let previous = null; // deux lignes de suite ne prennent pas la même place
  for (let line = 0; line < lines; line++) {
    const count = randomInt(RULES.cookiesPerLine);
    const length = (count - 1) * LINE_GAP;
    const first =
      start - line * slot - Math.random() * Math.max(0, slot - length);
    const spot = randomSpot(previous);
    previous = spot;
    const x = spot[0] * range.x;
    const y = spot[1] * range.y;
    for (let i = 0; i < count; i++)
      spawns.push({ type: "cookie", x, y, z: first - i * LINE_GAP });
    taken.push({ from: first - length - 1, to: first + 1, spot });
  }

  // Un objet seul (shot, feu, charbon) : jamais sur une place déjà prise à cette profondeur.
  const malusZ = []; // les profondeurs des malus déjà posés
  const addSingle = (type, farFrom = []) => {
    const place = freePlace(start, end, taken, farFrom);
    if (!place) return;
    const { z, spot } = place;
    spawns.push({ type, x: spot[0] * range.x, y: spot[1] * range.y, z });
    taken.push({ from: z - 1, to: z + 1, spot });
    return z;
  };

  // Shots : parfois aucun, parfois 1 ou 2.
  if (Math.random() < RULES.shotChance) {
    const shots = randomInt(RULES.shots);
    for (let i = 0; i < shots; i++) addSingle("shot");
  }

  // Malus : feu ou charbon, bien espacés entre eux.
  const malus = randomInt(RULES.malus);
  for (let i = 0; i < malus; i++) {
    const z = addSingle(Math.random() < 0.5 ? "fire" : "coal", malusZ);
    if (z !== undefined) malusZ.push(z);
  }

  return spawns;
}

/**
 * Une profondeur au hasard + une place libre à cette profondeur (null si on n'en trouve pas).
 * farFrom : des profondeurs dont il faut rester à au moins RULES.malusGap.
 */
function freePlace(start, end, taken, farFrom = []) {
  for (let tries = 0; tries < 20; tries++) {
    const z = end + Math.random() * (start - end);
    if (farFrom.some((other) => Math.abs(z - other) < RULES.malusGap)) continue;
    const busy = taken
      .filter((t) => z >= t.from && z <= t.to)
      .map((t) => t.spot);
    const spots = SPOTS.filter((spot) => !busy.includes(spot));
    if (spots.length)
      return { z, spot: spots[Math.floor(Math.random() * spots.length)] };
  }
  return null;
}

function randomInt({ min, max }) {
  return min + Math.floor(Math.random() * (max - min + 1));
}

/** Une des 8 places au hasard (différente de `avoid`). */
function randomSpot(avoid = null) {
  const spots = SPOTS.filter((spot) => spot !== avoid);
  return spots[Math.floor(Math.random() * spots.length)];
}
