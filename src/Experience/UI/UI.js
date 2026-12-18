import { UI_COLORS } from "./colors.js";
import { GOLD_CONFIRM_ICON_URL } from "./Components/AxisIcon.js";
import { createCandyCaneImage } from "./Components/MenuCandy.js";
import { createLoadingGarland } from "./Components/MenuGarland.js";
import HUD from "./Screens/HUD.js";
import MenuScreen from "./Screens/MenuScreen.js";
import { loadPixelFont, MENU_BUTTON_SIZE } from "./typography.js";

export default class UI {
  constructor(root) {
    this.root = root;
    for (const [name, color] of Object.entries(UI_COLORS)) root.style.setProperty(`--ui-${name}`, color);
    root.style.setProperty("--menu-button-size", MENU_BUTTON_SIZE);
    root.style.setProperty("--menu-candy-left", `url("${createCandyCaneImage(1)}")`);
    root.style.setProperty("--menu-candy-right", `url("${createCandyCaneImage(-1)}")`);
    root.style.setProperty("--menu-axis-icon", GOLD_CONFIRM_ICON_URL);
    this.menu = new MenuScreen(root);
    this.hud = new HUD(root);
    this.transitionFade = document.createElement("div");
    this.transitionFade.className = "ui__transition-fade";
    this.transitionFade.setAttribute("aria-hidden", "true");
    this.transitionFade.hidden = true;
    this.loading = document.createElement("div");
    this.loading.className = "ui__loading";
    this.loading.setAttribute("role", "status");
    this.loading.append("Chargement…", createLoadingGarland());
    root.append(this.transitionFade, this.loading);
  }

  async prepare() {
    await loadPixelFont();
    this.menu.art.prepare();
    this.hud.render();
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
