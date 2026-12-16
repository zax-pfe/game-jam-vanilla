/**
 * Où les objets apparaissent dans la cheminée.
 * Pour l'instant : un objet seul, ou une ligne de 3-4 d'affilée (1 chance sur 2), à une place au hasard.
 */

const FIRST_Z = -5;
const LINE_GAP = 1.4;
const GROUP_GAP = { min: 5, max: 10 };

/** Range les objets en groupes, l'un derrière l'autre. Renvoie la longueur de la file (elle se répète). */
export function layOut(items, range) {
  let z = FIRST_Z;
  let index = 0;
  while (index < items.length) {
    const size = Math.random() < 0.5 ? 1 : 3 + Math.floor(Math.random() * 2);
    const leader = items[index];
    for (let i = 0; i < size && index < items.length; i++, index++) {
      const item = items[index];
      item.startZ = z - i * LINE_GAP;
      item.leader = leader;
      place(item, range);
    }
    const gap = GROUP_GAP.min + Math.random() * (GROUP_GAP.max - GROUP_GAP.min);
    z -= (size - 1) * LINE_GAP + gap;
  }
  return FIRST_Z - z;
}

/** Le 1er d'un groupe tire une place au hasard ; les suivants se mettent derrière lui. */
export function place(item, range) {
  if (item.leader === item) item.randomize(range);
  else item.home.copy(item.leader.home);
}
