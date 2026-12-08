import Experience from "../Experience.js";
import { STATES } from "../Game/StateMachine.js";
import MenuScreen from "./Screens/MenuScreen.js";
import HUD from "./Screens/HUD.js";

/**
 * Interface 2D en HTML par-dessus le canvas.
 * Chaque etat de la StateMachine affiche une liste d'ecrans (voir `this.layout`).
 * Pour ajouter un ecran : creer une classe dans Screens/, l'instancier ici,
 * puis l'ajouter dans `layout` pour le ou les etats concernes.
 */
export default class UI {
  constructor() {
    this.experience = new Experience();
    this.stateMachine = this.experience.stateMachine;

    this.element = document.querySelector("#ui");

    this.screens = {
      menu: new MenuScreen(this.element),
      hud: new HUD(this.element),
    };

    // Etat -> ecrans visibles
    this.layout = {
      [STATES.LOADING]: [],
      [STATES.MENU]: ["menu"],
      [STATES.PLAYING]: ["hud"],
      [STATES.PAUSED]: ["hud"],
      [STATES.GAMEOVER]: ["menu"], // provisoire : Start relance une partie
    };

    this.stateMachine.on("change", (state) => this.applyState(state));
    this.applyState(this.stateMachine.current);
  }

  applyState(state) {
    const visible = this.layout[state] ?? [];
    document.body.dataset.state = state;

    for (const name in this.screens) {
      if (visible.includes(name)) this.screens[name].show();
      else this.screens[name].hide();
    }
  }

  destroy() {
    for (const name in this.screens) this.screens[name].destroy();
  }
}
