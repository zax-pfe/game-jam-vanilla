import EventEmitter from "./EventEmitter.js";

/**
 * Clavier -> actions de jeu.
 * On utilise `event.code` (position physique de la touche) : "KeyW" correspond
 * a Z en AZERTY et a W en QWERTY, donc ZQSD / WASD marchent sans configuration.
 *
 * Evenements :
 *   inputs.on("actionDown", (action) => {})
 *   inputs.on("actionUp", (action) => {})
 *
 * Etat courant :
 *   inputs.actions.forward  (bool)
 *   inputs.getAxis()        -> { x, z } normalise, pret pour un deplacement
 */
export default class Inputs extends EventEmitter {
  constructor() {
    super();

    this.map = {
      forward: ["KeyW", "ArrowUp"],
      backward: ["KeyS", "ArrowDown"],
      left: ["KeyA", "ArrowLeft"],
      right: ["KeyD", "ArrowRight"],
      jump: ["Space"],
      pause: ["KeyP"], // keyboard ordi
    };

    this.actions = {};
    for (const action in this.map) this.actions[action] = false;

    this.axis = { x: 0, z: 0 };

    this.onKeyDown = this.onKeyDown.bind(this);
    this.onKeyUp = this.onKeyUp.bind(this);
    this.onBlur = this.onBlur.bind(this);

    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);
    // Evite les touches "collees" quand la fenetre perd le focus
    window.addEventListener("blur", this.onBlur);
  }

  getActionFromCode(code) {
    for (const action in this.map) {
      if (this.map[action].includes(code)) return action;
    }
    return null;
  }

  onKeyDown(event) {
    const action = this.getActionFromCode(event.code);
    if (!action) return;
    if (event.code.startsWith("Arrow") || event.code === "Space")
      event.preventDefault();
    if (this.actions[action]) return; // repetition clavier

    this.actions[action] = true;
    this.trigger("actionDown", [action]);
  }

  onKeyUp(event) {
    const action = this.getActionFromCode(event.code);
    if (!action) return;

    this.actions[action] = false;
    this.trigger("actionUp", [action]);
  }

  onBlur() {
    for (const action in this.actions) {
      if (!this.actions[action]) continue;
      this.actions[action] = false;
      this.trigger("actionUp", [action]);
    }
  }

  getAxis() {
    let x = Number(this.actions.right) - Number(this.actions.left);
    let z = Number(this.actions.backward) - Number(this.actions.forward);
    const length = Math.hypot(x, z);
    if (length > 1) {
      x /= length;
      z /= length;
    }
    this.axis.x = x;
    this.axis.z = z;
    return this.axis;
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
    window.removeEventListener("blur", this.onBlur);
  }
}
