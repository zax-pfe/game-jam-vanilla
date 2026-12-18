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
});

export const REFERENCE_FALL_SPEED = 4.5; // vitesse à partir de laquelle les effets de vitesse montent

// Chute libre en début de partie, en secondes : le Père Noël est de dos et aucun obstacle n’est visible.
export const INTRO_FALL_DURATION = 5;

// Animation de fin (chrono à zéro ou plus de vies). Réglable dans le debug, dossier « Ending ».
export const ENDING_STYLES = { "Fall into the depth": "depth", "Side view": "side" };
export const ENDING_SETTINGS = {
  style: "depth",
  // Réglages de la fin « depth » : le Père Noël s’éloigne dans la profondeur du conduit.
  santaAnimation: "fall",
  duration: 2.1, // secondes avant le fondu noir
  fadeDuration: 0.9, // durée du fondu noir
  slowDuration: 1.8, // temps que met le décor à ralentir
  distance: 20, // distance parcourue par le Père Noël jusqu’au noir complet
  easePower: 3, // courbe « power in out » du ralentissement et de la chute : 1 linéaire, 3 cubique
};

// Réglages d’une partie, lus par GameManager. Le debug les modifie et ils sont gardés d’une partie à l’autre.
export const GAME_SETTINGS = {
  startTime: 90, // secondes au départ du chrono
  maxLives: 5,
  invincible: false, // les murs ne retirent plus de vie
  fallSpeed: REFERENCE_FALL_SPEED,
  speedStepSeconds: 15, // la chute accélère à chaque palier...
  speedStepIncrease: 0.05, // ... de cette part de la vitesse de départ
  warningSpeedMultiplier: 1.2,
  // Ralenti pendant la traversée d’un mur (distances mur -> Père Noël).
  slowMotion: {
    enabled: true,
    factor: 0.75, // vitesse du temps au cœur de la traversée (1 : normale)
    range: 1, // distance où le ralenti commence (et se termine après)
    core: 0.4, // distance où le ralenti est au maximum
  },
  // Ralenti plus fort juste après un « HOLY SHIT! » (secondes réelles).
  perfectSlowMotion: {
    enabled: true,
    factor: 0.3, // vitesse du temps au plus fort
    attack: 0.08, // le temps de ralentir
    hold: 0.35, // maintenu
    release: 0.7, // le temps de revenir à la normale
  },
  pointsPerSecond: 10, // gagnés en continu, tant que la chute dure
  // Points gagnés au passage d’une porte, selon la précision.
  points: { Perfect: 250, Excellent: 200, Good: 150, OK: 100, "Not passed": 0 },
  // Points d’un objet ramassé (clé = static type de l’objet, voir World/Collectible/).
  // Pas multipliés par le combo, et ils ne le cassent pas.
  collectibles: { cookie: 200, shot: 0, bottle: 0 },

  // Combo selon le nombre de Excellent et Perfect (« HOLY SHIT! ») d’affilée, du plus long au plus court.
  // Il multiplie les points des portes. Toute autre note le remet à zéro.
  combos: [
    { from: 5, multiplier: 5, max: true },
    { from: 4, multiplier: 4 },
    { from: 3, multiplier: 3 },
    { from: 2, multiplier: 2 },
  ],
};
