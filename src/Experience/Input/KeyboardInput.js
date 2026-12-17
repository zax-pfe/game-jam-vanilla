import { Axis } from "axis-api";

// Les flèches du clavier, comme un joystick.
export default class KeyboardInput {
  constructor() {
    this.keys = new Set();

    // Appui du clavier
    this.onKey = (event) => {
      if (!event.key.startsWith("Arrow")) return;
      // scroll page bloqué
      event.preventDefault();
      if (event.type === "keydown") this.keys.add(event.key);
      else this.keys.delete(event.key);
      console.log(this.keys);
    };
    window.addEventListener("keydown", this.onKey);
    window.addEventListener("keyup", this.onKey);
  }

  getDirection() {
    // joystick
    const joystick = Axis.joystick1.position;
    if (joystick.x !== 0 || joystick.y !== 0) {
      return { x: joystick.x, y: joystick.y };
    }

    // joystick 2
    const joystick2 = Axis.joystick2.position;
    if (joystick2.x !== 0 || joystick2.y !== 0) {
      return { x: joystick2.x, y: joystick2.y };
    }

    const x =
      Number(this.keys.has("ArrowRight")) - Number(this.keys.has("ArrowLeft"));
    const y =
      Number(this.keys.has("ArrowUp")) - Number(this.keys.has("ArrowDown"));

    return { x, y };
  }

  destroy() {
    window.removeEventListener("keydown", this.onKey);
    window.removeEventListener("keyup", this.onKey);
  }
}
