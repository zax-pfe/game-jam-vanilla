import { Axis } from "axis-api";

const ARROWS = new Set(["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"]);

// Les flèches du clavier, comme un joystick.
export default class KeyboardInput {
  constructor() {
    this.keys = new Set();
    this.direction = { x: 0, y: 0 };

    // Appui du clavier
    this.onKey = (event) => {
      if (!ARROWS.has(event.key)) return;
      // scroll page bloqué
      event.preventDefault();
      if (event.type === "keydown") this.keys.add(event.key);
      else this.keys.delete(event.key);
    };
    this.clearKeys = () => this.keys.clear();
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
    window.addEventListener("blur", this.clearKeys);
    document.addEventListener("visibilitychange", this.clearKeys);
  }

  getDirection() {
    // joystick
    const joystick = Axis.joystick1.position;
    if (joystick.x !== 0 || joystick.y !== 0) {
      return joystick;
    }

    // joystick 2
    const joystick2 = Axis.joystick2.position;
    if (joystick2.x !== 0 || joystick2.y !== 0) {
      return joystick2;
    }

    this.direction.x =
      Number(this.keys.has("ArrowRight")) - Number(this.keys.has("ArrowLeft"));
    this.direction.y =
      Number(this.keys.has("ArrowUp")) - Number(this.keys.has("ArrowDown"));

    return this.direction;
  }

  destroy() {
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
    window.removeEventListener("blur", this.clearKeys);
    document.removeEventListener("visibilitychange", this.clearKeys);
  }
}
