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
    this.stateMachine.on("change", (next) => {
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
  play(name, { restart = true, rate, volume } = {}) {
    const sounds = this.sounds[name];
    if (!sounds) return null;

    // Gestion d'une liste de voix
    let index = Math.floor(Math.random() * sounds.length);
    if (this.lastSound[name] === index) {
      index = (index + 1) % sounds.length;
    }
    this.lastSound[name] = index;

    sounds[index].play();
    // if (!restart && sounds.playing()) return null;

    // const id = sounds.play();
    // if (rate !== undefined) sounds.rate(rate, id);
    // if (volume !== undefined) sounds.volume(volume, id);
    // return id;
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
  }
}
