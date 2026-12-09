import EventEmitter from "../Utils/EventEmitter.js";

/** Raccourcis clavier indépendants du contrôleur du personnage. */
export default class KeyboardInput extends EventEmitter {
  constructor() {
    super();
    this.onKeyDown = this.onKeyDown.bind(this);
    window.addEventListener("keydown", this.onKeyDown);
  }

  onKeyDown(event) {
    if (event.repeat) return;
    if (event.code === "Escape" || event.code === "KeyP") this.trigger("pause");
  }

  destroy() {
    window.removeEventListener("keydown", this.onKeyDown);
    this.off("pause");
  }
}
