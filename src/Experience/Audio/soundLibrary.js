const MIX = {
  sfx: 0.7,
  voice: 0.9, // les voix doivent ressortir au-dessus des bruitages et de la musique
  transition: 0.6,
  music: 0.9,
};

export default {
  uiHover: {
    type: "sfx",
    folder: "sounds/ui/",
    files: ["sfx-hover"],
    volume: 0.6,
  },
  uiClick: {
    type: "sfx",
    folder: "sounds/ui/",
    files: ["sfx-click-01"],
    volume: 0.8,
  },
  uiScore: {
    type: "sfx",
    folder: "sounds/ui/",
    files: ["sfx-score"],
    volume: 0.15, // le tic du score qui défile : très discret (24 tics d'affilée)
  },
  // Les 10 dernières secondes : un bip par seconde (« Digital watch beep », cb9382, Freesound, CC0).
  uiCountdown: {
    type: "sfx",
    folder: "sounds/ui/",
    files: ["sfx-countdown"],
    volume: 1, // bien audible : c'est l'alerte de fin
  },
  // La cloche de fin, quand le temps est écoulé : un peu plus forte que les autres bruitages.
  endBell: {
    type: "sfx",
    folder: "sounds/end/",
    files: ["sfx-bell-02"],
    volume: 1,
  },
  uiType: {
    type: "sfx",
    folder: "sounds/ui/",
    files: ["sfx-type"],
    volume: 0.7,
  },

  drink: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-drink"],
    volume: MIX.voice,
  },
  getUpHop: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-hop"],
    volume: MIX.voice,
  },
  getUp: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-getup-01", "voice-getup-02", "voice-getup-03"],
    volume: MIX.voice,
  },
  // Intro : phrases pour combler les silences de l'animation (ElevenLabs, 17 décembre).
  introChimney: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-chimney-01", "voice-chimney-02"], // ~2,8 s, devant la cheminée
    volume: MIX.voice,
  },
  introLong: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-intro-long-01"], // ~5,7 s, de quand il se lève jusqu'à l'élan
    volume: MIX.voice,
  },
  steps: {
    type: "sfx",
    folder: "sounds/animation/",
    files: ["sfx-step-01", "sfx-step-02", "sfx-step-03"],
    volume: MIX.sfx * 0.85,
  },
  bottleSfx: {
    type: "sfx",
    folder: "sounds/animation/",
    files: ["sfx-bottle-snow"],
    volume: MIX.sfx,
  },

  jump: {
    type: "voice",
    folder: "sounds/jump/",
    files: ["voice-01", "voice-02"],
    volume: MIX.voice,
  },
  jumpSfx: {
    type: "sfx",
    folder: "sounds/jump/",
    files: ["sfx-jump"],
    volume: MIX.sfx,
  },

  // Musique de la partie. game-sound-loop = game-sound.mp3 dont la fin est fondue
  // dans le début (4 s) : la boucle se raccorde sans coupure ni silence.
  // Musique du menu seulement : Jingle Bells en 8 bits, en boucle, bien en dessous des voix du Père Noël.
  menuMusic: {
    type: "music",
    folder: "sounds/music/",
    files: ["menu-jingle-bells"],
    loop: true,
    volume: 0.24, // le fichier est fort (−12 LUFS) : ≈ −25 LUFS dans le jeu, sous les voix (≈ −17)
  },
  gameMusic: {
    type: "music",
    folder: "sounds/ambience/",
    files: ["game-sound-loop"],
    loop: true,
    volume: 0.8, // fichier remonté de 6 dB le 17 décembre ; 0,8 ≈ −17 LUFS dans le jeu
  },

  wind: {
    type: "sfx",
    folder: "sounds/ambience/",
    files: ["sfx-wind"],
    loop: true,
    volume: 0.5,
  },

  waitingGame: {
    type: "voice",
    folder: "sounds/menu/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04"],
    volume: MIX.voice,
  },

  startGame: {
    type: "voice",
    folder: "sounds/start/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: MIX.voice,
  },

  speedUp: {
    type: "sfx",
    folder: "sounds/speedup/",
    files: ["sfx-speedup"],
    volume: MIX.transition,
  },

  slowMotion: {
    type: "sfx",
    folder: "sounds/slowdown/",
    files: ["sfx-slowmo"],
    volume: MIX.transition,
  },

  wallSuccess: {
    type: "voice",
    folder: "sounds/wall/success/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: MIX.voice,
  },
  // Ce qui tombe à l'écran : lettres du titre au menu, bulletin et score à la fin.
  uiWhoosh: {
    type: "sfx",
    folder: "sounds/wall/success/",
    files: ["sfx-whoosh-01"],
    volume: MIX.sfx,
  },
  wallSuccessSfx: {
    type: "sfx",
    folder: "sounds/wall/success/",
    files: ["sfx-whoosh-02"], // un seul whoosh : le ton change à chaque mur (voir GameScene)
    volume: MIX.sfx,
  },
  wallHit: {
    type: "voice",
    folder: "sounds/wall/hit/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: MIX.voice,
  },
  wallHitSfx: {
    type: "sfx",
    folder: "sounds/wall/hit/",
    files: ["sfx-impact-01", "sfx-impact-02"],
    volume: MIX.sfx,
  },
  wallStuck: {
    type: "voice",
    folder: "sounds/wall/stuck/",
    files: ["voice-01", "voice-02"],
    volume: MIX.voice,
  },

  shotSfx: {
    type: "sfx",
    folder: "sounds/collectible/shot/",
    files: ["sfx-glass"],
    volume: MIX.sfx,
  },
  shot: {
    type: "voice",
    folder: "sounds/collectible/shot/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: MIX.voice,
  },
  lifeBottleSfx: {
    type: "sfx",
    folder: "sounds/collectible/shot/",
    files: ["sfx-glass"],
    volume: MIX.sfx,
  },
  lifeBottle: {
    type: "voice",
    folder: "sounds/animation/",
    files: ["voice-drink"],
    volume: MIX.voice,
  },
  cookieSfx: {
    type: "sfx",
    folder: "sounds/collectible/cookie/",
    files: ["sfx-bite-01"],
    volume: MIX.sfx * 0.35,
  },
  cookie: {
    type: "voice",
    folder: "sounds/collectible/cookie/",
    files: [
      "voice-01",
      "voice-02",
      "voice-03",
      "voice-04",
      "voice-05",
      "voice-06",
    ],
    volume: MIX.voice,
  },
  letterSfx: {
    type: "sfx",
    folder: "sounds/collectible/letter/",
    files: ["sfx-paper"],
    volume: MIX.sfx,
  },
  letter: {
    type: "voice",
    folder: "sounds/collectible/letter/",
    files: ["voice-01", "voice-02"],
    volume: MIX.voice,
  },

  landing: {
    type: "sfx",
    folder: "sounds/end/win/",
    files: ["sfx-landing"],
    volume: MIX.sfx,
  },
  win: {
    type: "voice",
    folder: "sounds/end/win/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04"],
    volume: MIX.voice,
  },

  // Bruit de chute de la fin, quand il s'enfonce au fond de la cheminée.
  fallSfx: {
    type: "sfx",
    folder: "sounds/end/",
    files: ["sfx-fall-01", "sfx-fall-02"],
    volume: MIX.sfx,
  },
  fallOutro: {
    type: "voice",
    folder: "sounds/end/fall-outro/",
    files: ["voice-01", "voice-02", "voice-03"],
    volume: MIX.voice * 0.6,
  },
  lose: {
    type: "voice",
    folder: "sounds/end/lose/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: MIX.voice,
  },
  loseSfx: {
    type: "sfx",
    folder: "sounds/end/lose/",
    files: ["sfx-impact-01"],
    volume: MIX.sfx,
  },

  bottleSnow: {
    type: "sfx",
    folder: "sounds/animation/",
    files: ["sfx-bottle-snow"],
    volume: MIX.sfx,
  },
};
