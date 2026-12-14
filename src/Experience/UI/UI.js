import HUD from "./Screens/HUD.js";

export default class UI {
  constructor(root) {
    this.root = root;
    this.hud = new HUD(root);
  }

  showError(message) {
    const alert = document.createElement("p");
    alert.className = "ui__error";
    alert.setAttribute("role", "alert");
    alert.textContent = message;
    this.root.replaceChildren(alert);
  }
}
