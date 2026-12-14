import EventEmitter from "../Utils/EventEmitter.js";
import Experience from "../Experience.js";
import { Axis } from "axis-api";

/**
 * Etats du jeu et transitions autorisees.
 * Ajouter un etat = l'ajouter dans STATES + TRANSITIONS, puis reagir a "change"
 * la ou c'est utile (UI, GameManager, World, SoundManager...).
 *
 *   stateMachine.on("change", (next, previous) => {})
 *   stateMachine.goTo(STATES.PLAYING)
 *   stateMachine.is(STATES.PAUSED)
 */
export const STATES = Object.freeze({
  LOADING: "loading",
  MENU: "menu",
  PLAYING: "playing",
  PAUSED: "paused",
  GAMEOVER: "gameover",
});

const TRANSITIONS = {
  [STATES.LOADING]: [STATES.MENU],
  [STATES.MENU]: [STATES.PLAYING],
  [STATES.PLAYING]: [STATES.PAUSED, STATES.GAMEOVER, STATES.MENU],
  [STATES.PAUSED]: [STATES.PLAYING, STATES.MENU],
  [STATES.GAMEOVER]: [STATES.PLAYING, STATES.MENU],
};

export default class StateMachine extends EventEmitter {
  constructor() {
    super();

    this.experience = new Experience();
    this.resources = this.experience.resources;
    this.inputs = this.experience.inputs;
    this.debug = this.experience.debug;

    this.current = STATES.LOADING;
    this.previous = null;

    this.resources.on("ready", () => this.goTo(STATES.MENU));
    this.inputs.on("actionDown", (action) => {
      if (action === "pause") this.togglePause();
    });

    Axis.addEventListener("exit:attempted", () => this.pause());
    Axis.addEventListener("exit:canceled", () => {
      if (this.is(STATES.PAUSED)) this.play();
    });
    Axis.addEventListener("exit:completed", () => {
      if (Axis._exitOverlay) Axis._exitOverlay._active = false;
      if (!this.is(STATES.PAUSED)) return;
      this.menu();
      this.play();
    });

    this.setDebug();
  }

  is(state) {
    return this.current === state;
  }

  can(state) {
    return TRANSITIONS[this.current]?.includes(state) ?? false;
  }

  goTo(state) {
    if (state === this.current) return false;
    if (!this.can(state)) {
      console.warn(
        `[StateMachine] Transition interdite : ${this.current} -> ${state}`,
      );
      return false;
    }

    this.previous = this.current;
    this.current = state;
    this.trigger("change", [this.current, this.previous]);
    return true;
  }

  // Raccourcis
  play() {
    return this.goTo(STATES.PLAYING);
  }

  pause() {
    return this.goTo(STATES.PAUSED);
  }

  menu() {
    return this.goTo(STATES.MENU);
  }

  gameOver() {
    return this.goTo(STATES.GAMEOVER);
  }

  togglePause() {
    if (this.is(STATES.PLAYING)) this.pause();
    else if (this.is(STATES.PAUSED)) this.play();
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("State machine");
    folder.add(this, "play").name("Play");
    folder.add(this, "togglePause").name("Toggle pause");
    folder.add(this, "gameOver").name("Game over");
    folder.add(this, "menu").name("Menu");
  }
}
