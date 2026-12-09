// Réglages du prototype. Chaque instance en prend une copie pour le mode debug.

export const RUN_DEFAULTS = Object.freeze({
  maxHealth: 3,
  baseSpeed: 12, // vitesse de chute (unites / seconde)
  speedIncrement: 0.15, // vitesse gagnee par seconde de jeu
  maxSpeed: 30,
  invincibilityDuration: 0.5, // secondes apres un degat
});

export const CHARACTER_DEFAULTS = Object.freeze({
  rotationSpeed: 2.5, // radians / seconde quand un bouton est maintenu
  scaleStep: 0.05, // variation d'echelle par cran de molette
  minScale: 0.6,
  maxScale: 1.5,
  scaleSmoothing: 12,
});

export const OBSTACLE_DEFAULTS = Object.freeze({
  spawnZ: -60,
  despawnZ: 5, // juste avant la camera (z = 5.5) : laisse le temps de voir le flash vert/rouge
  minHoleScale: 0.7,
  maxHoleScale: 1.3,
  spinSpeed: 0, // rad/s, rotation pendant l'approche (0 = fixe)
  angleTolerance: 20, // degres
  scaleTolerance: 0.15,
  thickness: 0.15,
});
