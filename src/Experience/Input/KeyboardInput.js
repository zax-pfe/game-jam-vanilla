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
