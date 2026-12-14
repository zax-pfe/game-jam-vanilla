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
    volume: 0.55,
  },

  jump: {
    type: "voice",
    folder: "sounds/jump/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },
  jumpSfx: {
    type: "sfx",
    folder: "sounds/jump/",
    files: ["sfx-jump"],
    volume: 0.8,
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
    volume: 0.8,
  },

  startGame: {
    type: "voice",
    folder: "sounds/start/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: 0.8,
  },

  wallSuccess: {
    type: "voice",
    folder: "sounds/wall/success/",
    files: [
      "voice-01",
      "voice-02",
      "voice-03",
      "voice-04",
      "voice-05",
      "voice-06",
    ],
    volume: 0.8,
  },
  wallHit: {
    type: "voice",
    folder: "sounds/wall/hit/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04", "voice-05"],
    volume: 0.8,
  },
  wallStuck: {
    type: "voice",
    folder: "sounds/wall/stuck/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },

  shotSfx: {
    type: "sfx",
    folder: "sounds/collectible/shot/",
    files: ["sfx-glass"],
    volume: 0.9,
  },
  shot: {
    type: "voice",
    folder: "sounds/collectible/shot/",
    files: ["voice-01", "voice-02", "voice-03"],
    volume: 0.8,
  },
  cookieSfx: {
    type: "sfx",
    folder: "sounds/collectible/cookie/",
    files: ["sfx-bite-01"],
    volume: 0.8,
  },
  cookie: {
    type: "voice",
    folder: "sounds/collectible/cookie/",
    files: ["voice-01", "voice-02", "voice-03", "voice-04"],
    volume: 0.8,
  },
  letterSfx: {
    type: "sfx",
    folder: "sounds/collectible/letter/",
    files: ["sfx-paper"],
    volume: 1,
  },
  letter: {
    type: "voice",
    folder: "sounds/collectible/letter/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },
  fireSfx: {
    type: "sfx",
    folder: "sounds/collectible/fire/",
    files: ["sfx-fire"],
    volume: 0.9,
  },
  fire: {
    type: "voice",
    folder: "sounds/collectible/fire/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },
  coalSfx: {
    type: "sfx",
    folder: "sounds/collectible/coal/",
    files: ["sfx-stone"],
    volume: 0.9,
  },
  coal: {
    type: "voice",
    folder: "sounds/collectible/coal/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },

  lose: {
    type: "voice",
    folder: "sounds/end/lose/",
    files: ["voice-01", "voice-02"],
    volume: 0.8,
  },
};
