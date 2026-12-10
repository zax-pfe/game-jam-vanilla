import { Howl, Howler } from "howler";
import Experience from "../Experience.js";
import { STATES } from "../Game/StateMachine.js";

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
    this.library = {
      // music: { src: ["sounds/music.mp3"], loop: true, volume: 0.4 },
      // pickup: { src: ["sounds/pickup.wav"], volume: 0.6 },
      // hit: { src: ["sounds/hit.wav"], volume: 0.8 },
    };

    this.sounds = {};
    for (const name in this.library)
      this.sounds[name] = new Howl(this.library[name]);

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
    const sound = this.sounds[name];
    if (!sound) return null;
    if (!restart && sound.playing()) return null;

    const id = sound.play();
    if (rate !== undefined) sound.rate(rate, id);
    if (volume !== undefined) sound.volume(volume, id);
    return id;
  }

  stop(name) {
    this.sounds[name]?.stop();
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
