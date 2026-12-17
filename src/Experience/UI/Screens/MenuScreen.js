import Axis, { barre } from "../../../axis/axis.js";

export default class MenuScreen {
  constructor(root) {
    this.panel = document.createElement("div");
    this.panel.className = "menu";
    this.panel.hidden = true;

    this.button = document.createElement("button");
    this.button.type = "button";
    this.button.className = "menu__start";
    this.button.textContent = "Start";

    this.message = document.createElement("p");
    this.message.className = "menu__message";
    this.message.setAttribute("role", "status");
    this.panel.append(this.button, this.message);
    root.append(this.panel);

    this.button.addEventListener("click", () => this.start());

    // Borne : bouton "a" (ou Entrée sur l'ordi), ou appuyer sur le switch de la barre.
    this.onAxisKey = (event) => {
      if (event.key === "a" && !this.panel.hidden) this.start();
    };
    this.wasPushed = false;
    this.onBarMessage = (event) => {
      const isPushed = event.data.switch === "1";
      if (isPushed && !this.wasPushed && !this.panel.hidden) this.start();
      this.wasPushed = isPushed;
    };
    Axis.addEventListener("keydown", this.onAxisKey);
    barre.addEventListener("message", this.onBarMessage);
  }

  setOpen(open) {
    this.panel.hidden = !open;
    if (open) this.message.textContent = "";
  }

  async start() {
    if (this.button.disabled) return;
    this.button.disabled = true;
    this.button.textContent = "Loading…";
    this.message.textContent = "";
    try {
      await this.onStart();
    } catch (error) {
      console.error("Could not start the game.", error);
      this.message.textContent = "Could not start the game. Try again.";
    } finally {
      this.button.textContent = "Start";
      this.button.disabled = false;
    }
  }
}
