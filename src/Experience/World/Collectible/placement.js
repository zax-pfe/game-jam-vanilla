import { OBSTACLE_SPACING } from "../../Game/config.js";

/**
 * Où les objets apparaissent : on prépare la cheminée mur par mur.
 * Entre deux murs : quelques lignes de cookies, et parfois des shots.
 */

// Règles d'apparition
export const RULES = {
  cookieLines: { min: 3, max: 4 },
  cookiesPerLine: { min: 2, max: 5 },
  shotChance: 0.4,
  shots: { min: 1, max: 2 },
};

// Les 8 places possibles, sur les bords de la cheminée (−1 / 0 / 1 = gauche / milieu / droite, bas / milieu / haut).
const SPOTS = [
  [-1, 1], [0, 1], [1, 1],
  [-1, 0],         [1, 0],
  [-1, -1], [0, -1], [1, -1],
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
    taken.push([first - length - 1, first + 1]);
  }

  // Shots : parfois aucun, parfois 1 ou 2, jamais au milieu d'une ligne de cookies.
  if (Math.random() < RULES.shotChance) {
    const shots = randomInt(RULES.shots);
    for (let i = 0; i < shots; i++) {
      const z = freeZ(start, end, taken);
      if (z === null) break;
      const [sx, sy] = randomSpot();
      spawns.push({ type: "shot", x: sx * range.x, y: sy * range.y, z });
      taken.push([z - 1, z + 1]);
    }
  }
  return spawns;
}

/** Un z au hasard entre start et end, en dehors des tranches prises (null si on n'en trouve pas). */
function freeZ(start, end, taken) {
  for (let tries = 0; tries < 20; tries++) {
    const z = end + Math.random() * (start - end);
    if (taken.every(([from, to]) => z < from || z > to)) return z;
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
