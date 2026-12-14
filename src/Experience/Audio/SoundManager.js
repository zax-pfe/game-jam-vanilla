import { Howl, Howler } from "howler";
import Experience from "../Experience.js";
import { STATES } from "../Game/StateMachine.js";
import soundLibrary from "./soundLibrary.js";

/**
 * Sons du jeu via Howler. Declarer les sons dans `this.library`
 * (fichiers dans /static/sounds), puis `sound.play("name")` depuis n'importe ou.
 * Howler debloque l'audio automatiquement a la premiere interaction utilisateur.
 */
export default class SoundManager {
  constructor() {
    this.experience = new Experience();
    this.stateMachine = this.experience.stateMachine;
    this.debug = this.experience.debug;

    this.muted = localStorage.getItem("muted") === "true";
    Howler.mute(this.muted);

    this.series = {};

    // name -> options Howl
    this.library = soundLibrary;
    // music: { src: ["sounds/music.mp3"], loop: true, volume: 0.4 },
    // pickup: { src: ["sounds/pickup.wav"], volume: 0.6 },
    // hit: { src: ["sounds/hit.wav"], volume: 0.8 },

    this.sounds = {};
    this.lastSound = {};
    this.currentVoice = null;

    for (const name in this.library) {
      // this.sounds[name] = new Howl(this.library[name]);
      const { folder, files, ...options } = this.library[name];
      this.sounds[name] = files.map(
        (file) => new Howl({ ...options, src: [folder + file + ".mp3"] }),
      );
    }

    this.setStateReactions();
    this.setDebug();
  }

  setStateReactions() {
    this.stateMachine.on("change", (next, previous) => {
      if (next === STATES.PLAYING && previous !== STATES.PAUSED)
        this.play("startGame");

      // Exemple : musique uniquement pendant la partie
      if (next === STATES.PLAYING) this.play("music", { restart: false });
      if (
        next === STATES.PAUSED ||
        next === STATES.MENU ||
        next === STATES.GAMEOVER
      )
        this.stop("music");
    });
  }

  /**
   * @param {string} name
   * @param {{ restart?: boolean, rate?: number, volume?: number }} options
   */
  play(name, { rate = 1 } = {}) {
    const sounds = this.sounds[name];
    if (!sounds) return null;

    let index = Math.floor(Math.random() * sounds.length);
    if (this.lastSound[name] === index) index = (index + 1) % sounds.length;
    this.lastSound[name] = index;

    const sound = sounds[index];
    if (this.library[name].type === "voice") {
      if (this.currentVoice) this.currentVoice.stop();
      this.currentVoice = sound;
    }

    const id = sound.play();
    sound.rate(rate, id);
    return sound;
  }

  collect(type) {
    const note = this.series[type] ?? 0;
    this.play(`${type}Sfx`, { rate: 2 ** (note / 12) });
    if (Math.random() < 0.2) {
      setTimeout(() => this.play(type), 200);
    }
    this.series[type] = (note + 1) % 7;
  }

  resetSeries() {
    this.series = {};
  }

  loop(name, delay = 3) {
    const sound = this.play(name);
    if (!sound) return;
    this.loopSound = sound;

    sound.once("end", () => {
      this.loopTimer = setTimeout(() => this.loop(name, delay), delay * 1000);
    });
  }

  stopLoop() {
    clearTimeout(this.loopTimer);
    if (this.loopSound) {
      this.loopSound.off("end");
      this.loopSound.stop();
    }
  }

  stop(name) {
    if (!this.sounds[name]) return;
    for (const sound of this.sounds[name]) sound.stop();
  }

  setMuted(muted) {
    this.muted = muted;
    Howler.mute(muted);
    localStorage.setItem("muted", String(muted));
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Sound");
    folder.add(this, "toggleMute").name("Toggle mute");

    // Tests de la série : un clic = un bonus ramassé
    const test = {
      cookie: () => this.collect("cookie"),
      shot: () => this.collect("shot"),
      letter: () => this.collect("letter"),
      fire: () => this.collect("fire"),
      coal: () => this.collect("coal"),
      piege: () => this.resetSeries(),
    };
    folder.add(test, "cookie").name("Ramasser un cookie");
    folder.add(test, "shot").name("Ramasser un shot");
    folder.add(test, "letter").name("Ramasser une lettre");
    folder.add(test, "piege").name("Toucher un piège (reset)");
  }
}

// this.sound.play("uiScore", { rate: 1 + step * 0.012 });
