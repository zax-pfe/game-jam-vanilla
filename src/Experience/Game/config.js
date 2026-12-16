// Valeurs de départ pour le futur déroulement d’une partie.
export const OBSTACLE_SPACING = 38;
export const OBSTACLE_THICKNESS = 0.28;

export const PLAYER_ROLL_LIMIT = Math.PI;
export const PLAYER_MIN_SCALE = 0.6;
export const PLAYER_MAX_SCALE = 1.5;

// Effets au passage des obstacles (réglables dans le debug du jeu, dossier « Obstacle effects »).
// Les distances sont mesurées le long du conduit (axe Z).
export const OBSTACLE_EFFECTS = Object.freeze({
  // Le mur s'efface en approchant de la caméra, pour ne pas boucher la vue une fois passé.
  fadeOut: true,
  fadeOutStart: 5, // distance mur -> caméra où il commence à s'effacer
  fadeOutEnd: 1.5, // distance mur -> caméra où il a disparu
  // Ralenti pendant la traversée d'un mur.
  slowMotion: true,
  slowFactor: 0.75, // vitesse du temps au cœur de la traversée (1 : normale)
  slowRange: 1, // distance mur -> Père Noël où le ralenti commence (et se termine après)
  slowCore: 0.4, // distance mur -> Père Noël où le ralenti est au maximum
});

export const GAME_CONFIG = Object.freeze({
  maxLives: 5,
  duration: 90,
  speedStepSeconds: 15,
  speedStepIncrease: 0.05,
  warningSpeedMultiplier: 1.2,
});
