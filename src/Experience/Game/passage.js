/** Compare le personnage et l’ouverture au moment du passage. */
export function fitsOpening(character, obstacle, { angleTolerance, scaleTolerance }) {
  const difference = character.rotation - obstacle.rotation;
  const angle = Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference)));
  const angleLimit = angleTolerance * (Math.PI / 180);
  return angle <= angleLimit && Math.abs(character.scale - obstacle.holeScale) <= scaleTolerance;
}
