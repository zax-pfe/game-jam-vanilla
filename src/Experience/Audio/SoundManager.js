import { Howl, Howler } from "howler";
import soundLibrary from "./soundLibrary.js";

// Musique qui baisse sous les voix : niveau pendant la réplique (part du volume normal),
// durée de la descente, pause après la réplique, durée du fondu de remontée (ms).
const DUCK = { level: 0.6, down: 200, wait: 250, up: 1200 };

/**
 * Tous les sons du jeu, avec Howler. Les sons sont déclarés dans soundLibrary.js.
 *
 * Ce que le reste du jeu appelle (experience.sound) :
 *   play("wallSuccess")  joue une variante au hasard de cette clé
 *   collect("cookie")    bonus ramassé : bruitage un demi-ton plus aigu à chaque fois, parfois une réplique
 *   resetSeries()        piège touché : la série de notes repart du bas
 *   stop("wind")         arrête un son en fondu
 *   drunk(3)             il a bu : tout le son est étouffé pendant 3 s, puis redevient net
 *
 * Les sons liés aux scènes (menu, départ, vent) sont gérés ici, dans onSceneChange().
 * Si le navigateur bloque encore le son (pas encore de clic ni de touche),
 * Howler attend tout seul et joue le son dès que c'est débloqué.
 */
export default class SoundManager {
  constructor(debug) {
    this.debug = debug;
    this.sounds = {};
    this.lastIndex = {};
    this.series = {};
    this.currentVoices = {}; // une voix à la fois par groupe (le jeu, chaque objet)
    this.duckingVoices = new Set(); // les voix qui font baisser la musique en ce moment
    this.loopSound = null;
    this.loopTimer = null;

    for (const name in soundLibrary) {
      if (name === "wallStuck" && !debug.active) continue;
      const { folder, files, ...options } = soundLibrary[name];
      this.sounds[name] = files.map((file) => {
        const sound = new Howl({ ...options, src: [folder + file + ".mp3"] });
        sound.baseVolume = options.volume ?? 1;
        return sound;
      });
    }

    try {
      this.muted = localStorage.getItem("muted") === "true";
    } catch {
      this.muted = false;
    }
    Howler.mute(this.muted);
  }

  /** Attend que tous les sons soient décodés. Un fichier en échec ne bloque pas le lancement. */
  load() {
    return Promise.all(Object.values(this.sounds).flat().map((sound) => new Promise((resolve) => {
      if (sound.state() === "loaded") return resolve();
      sound.once("load", resolve);
      sound.once("loaderror", (_id, error) => {
        console.warn("Son indisponible :", sound._src, error);
        resolve();
      });
    })));
  }

  onSceneChange(scene) {
    this.stopLoop();
    if (scene !== "game") {
      this.stop("wind");
      this.stop("gameMusic", 1500);
    }
    // Jingle Bells : au menu et à l'écran de fin (elle continue si on passe de l'un à l'autre).
    const withMenuMusic = scene === "intro" || scene === "outro";
    if (!withMenuMusic) this.stop("menuMusic", 800);
    else if (!this.isPlaying("menuMusic")) this.fadeIn("menuMusic", 1500);

    if (scene === "intro") {
      this.loop("waitingGame", 8);
    }
    if (scene === "game") {
      this.resetSeries();
      if (!this.isPlaying("wind")) this.fadeIn("wind", 1500);
      if (!this.isPlaying("gameMusic")) this.fadeIn("gameMusic", 2500);
    }
  }

  /** group : une nouvelle voix coupe seulement la voix du même groupe. volume : × le volume de la bibliothèque. */
  play(name, { rate = 1, group = "game", volume = 1, duck = true } = {}) {
    const sounds = this.sounds[name];
    if (!sounds) return null;

    let index = Math.floor(Math.random() * sounds.length);
    if (index === this.lastIndex[name]) index = (index + 1) % sounds.length;
    this.lastIndex[name] = index;
    const sound = sounds[index];

    if (soundLibrary[name].type === "voice") {
      this.fadeOut(this.currentVoices[group], 120);
      this.currentVoices[group] = sound;
    }

    const id = sound.play();
    sound.rate(rate, id);
    if (soundLibrary[name].type === "voice" && duck) this.duck(sound);
    if (volume !== 1) sound.volume(Math.min(1, sound.baseVolume * volume), id);
    return sound;
  }

  /** Baisse la musique et le vent pendant les répliques, puis les rétablit en fondu. */
  duck(voice) {
    const { level, down, wait, up } = DUCK;
    const background = ["menuMusic", "gameMusic", "wind"].flatMap((name) => this.sounds[name] ?? []);
    for (const sound of background) {
      if (!sound.playing() || sound.stopping) continue;
      sound.fade(sound.volume(), sound.baseVolume * level, down);
    }
    clearTimeout(this.duckTimer);
    this.duckingVoices.add(voice);
    const restore = () => {
      if (this.destroyed) return;
      clearTimeout(this.duckTimer);
      this.duckTimer = setTimeout(() => {
        if ([...this.duckingVoices].some((current) => current.playing())) return restore();
        this.duckingVoices.clear();
        for (const sound of background) {
          if (sound.playing() && !sound.stopping) sound.fade(sound.volume(), sound.baseVolume, up);
        }
      }, wait);
    };
    voice.once("end", restore);
    voice.once("stop", restore);
  }

  isPlaying(name) {
    return (this.sounds[name] ?? []).some((sound) => sound.playing());
  }

  isTalking(group = "game") {
    return !!this.currentVoices[group]?.playing();
  }

  scoreTick(step) {
    this.play("uiScore", { rate: 1 + step * 0.012 });
  }

  fadeOut(sound, duration = 400) {
    if (!sound) return;
    if (!sound.playing()) return sound.stop();
    sound.stopping = true; // en train de s'éteindre : la musique ne remonte plus après une réplique (duck)
    sound.fade(sound.volume(), 0, duration);
    sound.once("fade", () => {
      sound.stop();
      sound.volume(sound.baseVolume);
      sound.stopping = false;
    });
  }

  fadeIn(name, duration = 400) {
    const sound = this.play(name);
    if (!sound) return;
    sound.volume(0);
    sound.fade(0, sound.baseVolume, duration);
  }

  stop(name, duration = 400) {
    for (const sound of this.sounds[name] ?? []) this.fadeOut(sound, duration);
  }

  loop(name, delay = 3) {
    if (this.destroyed) return;
    this.stopLoop();
    if (this.isTalking()) {
      this.loopTimer = setTimeout(() => this.loop(name, delay), 300);
      return;
    }
    this.loopSound = this.play(name);
    this.loopSound?.once("end", () => {
      if (!this.destroyed)
        this.loopTimer = setTimeout(() => this.loop(name, delay), delay * 1000);
    });
  }

  stopLoop() {
    clearTimeout(this.loopTimer);
    if (!this.loopSound) return;
    this.loopSound.off("end");
    this.fadeOut(this.loopSound);
    this.loopSound = null;
  }

  collect(type, voiceChance = 0.2) {
    const note = this.series[type] ?? 0;
    this.play(`${type}Sfx`, { rate: 2 ** (note / 12) });
    const talking = this.currentVoices[type]?.playing();
    // voiceChance 1 (bonus rares : shot, bouteille) : la réplique part à CHAQUE fois, même si la précédente parle encore.
    if (voiceChance >= 1 || (!talking && Math.random() < voiceChance)) {
      // pas de baisse de la musique pour les répliques des objets (trop fréquentes)
      setTimeout(() => this.play(type, { group: type, duck: false }), 80);
    }
    this.series[type] = (note + 1) % 7;
  }

  resetSeries() {
    this.series = {};
  }

  /**
   * Il a bu : TOUT le son devient étouffé (comme sous l'eau, ou à travers un mur), un peu plus grave,
   * pendant `seconds`, puis redevient net. Un 2e verre pendant l'effet le relance.
   *
   * Comment : Howler envoie tous les sons dans Howler.masterGain, puis vers les haut-parleurs.
   * On glisse un filtre « passe-bas » (il coupe les aigus) entre les deux. 20 000 Hz = pas d'effet,
   * 600 Hz = très étouffé.
   */
  drunk(seconds = 3, { muffle = 600, rate = 0.94 } = {}) {
    const ctx = Howler.ctx;
    if (!ctx || !Howler.masterGain) return;
    if (!this.filter) {
      this.filter = ctx.createBiquadFilter();
      this.filter.type = "lowpass";
      this.filter.frequency.value = 20000;
      Howler.masterGain.disconnect();
      Howler.masterGain.connect(this.filter);
      this.filter.connect(ctx.destination);
    }
    const now = ctx.currentTime;
    const frequency = this.filter.frequency;
    frequency.cancelScheduledValues(now);
    frequency.setValueAtTime(frequency.value, now);
    frequency.exponentialRampToValueAtTime(muffle, now + 0.25);
    frequency.setValueAtTime(muffle, now + seconds);
    frequency.exponentialRampToValueAtTime(20000, now + seconds + 0.6); // redevient net en 0,6 s

    clearTimeout(this.drunkTimer);
    for (const name of ["gameMusic", "wind"])
      for (const sound of this.sounds[name] ?? []) sound.rate(rate);
    this.drunkTimer = setTimeout(() => {
      for (const name of ["gameMusic", "wind"])
        for (const sound of this.sounds[name] ?? []) sound.rate(1);
    }, seconds * 1000);
  }

  setMuted(muted) {
    this.muted = muted;
    Howler.mute(muted);
    try {
      localStorage.setItem("muted", String(muted));
    } catch {
      // La préférence reste appliquée pendant la session.
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.loopTimer);
    clearTimeout(this.duckTimer);
    clearTimeout(this.drunkTimer);
    const sounds = Object.values(this.sounds).flat();
    this.sounds = {};
    for (const sound of sounds) sound.unload();
    if (this.filter) {
      Howler.masterGain.disconnect(this.filter);
      this.filter.disconnect();
      Howler.masterGain.connect(Howler.ctx.destination);
    }
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Sound");
    const add = (label, run) => folder.add({ run }, "run").name(label);

    add("Couper / remettre le son", () => this.toggleMute());
    add("Mur réussi", () => this.play("wallSuccess"));
    add("Mur percuté", () => this.play("wallHit"));
    add("Coincé", () => this.play("wallStuck"));
    for (const type of ["cookie", "shot", "lifeBottle"]) {
      add(`Ramasser : ${type}`, () => this.collect(type, 1)); // la voix à chaque appui
    }
    add("Toucher un piège (reset)", () => this.resetSeries());
    add("Il a bu (son étouffé 3 s)", () => this.drunk(3));
    add("Perdu", () => this.play("lose"));
    add("Gagné", () => this.play("win"));

    add("Score qui défile", () => {
      let step = 0;
      const timer = setInterval(() => {
        step++;
        this.scoreTick(step);
        if (step >= 24) clearInterval(timer);
      }, 70);
    });
  }
}
