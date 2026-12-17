import { UI_COLORS } from "./colors.js";
import HUD from "./Screens/HUD.js";
import MenuScreen from "./Screens/MenuScreen.js";

export default class UI {
  constructor(root) {
    this.root = root;
    for (const [name, color] of Object.entries(UI_COLORS)) root.style.setProperty(`--ui-${name}`, color);
    this.menu = new MenuScreen(root);
    this.hud = new HUD(root);
    this.transitionFade = document.createElement("div");
    this.transitionFade.className = "ui__transition-fade";
    this.transitionFade.setAttribute("aria-hidden", "true");
    this.transitionFade.hidden = true;
    root.append(this.transitionFade);
  }

  setTransitionFade(opacity) {
    this.transitionFade.style.opacity = opacity;
    this.transitionFade.hidden = opacity === 0;
  }

  showError(message) {
    const alert = document.createElement("p");
    alert.className = "ui__error";
    alert.setAttribute("role", "alert");
    alert.textContent = message;
    this.root.replaceChildren(alert);
  }
}
