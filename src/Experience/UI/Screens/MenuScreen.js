import Axis, { barre } from "../../../axis/axis.js";
import { getTopScores } from "../../../axis/leaderboard.js";
import { addAxisIcon } from "../Components/AxisIcon.js";
import createScoreTable from "../Components/ScoreTable.js";
import MenuArt, { MENU_ITEMS } from "./MenuArt.js";

export default class MenuScreen {
  constructor(root) {
    this.art = new MenuArt();
    this.selected = 0;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    this.updateMotion = () => {
      this.art.motion.value = Number(!this.reducedMotion.matches);
    };
    this.reducedMotion.addEventListener("change", this.updateMotion);
    this.updateMotion();

    this.panel = document.createElement("nav");
    this.panel.className = "menu";
    this.panel.lang = "fr";
    this.panel.setAttribute("aria-label", "Ho Ho Holy Shit!");
    this.panel.hidden = true;
    const actions = [() => this.start(), () => this.showPage("scores"), () => this.showPage("controls"), () => this.exit()];
    this.buttons = MENU_ITEMS.map((label, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "menu__action";
      button.textContent = label;
      button.addEventListener("pointerenter", () => this.select(index));
      button.addEventListener("focus", () => this.select(index));
      button.addEventListener("click", actions[index]);
      return button;
    });
    this.page = "menu";
    this.back = document.createElement("button");
    this.back.type = "button";
    this.back.className = "hud__button";
    this.back.dataset.axisKey = "a";
    this.back.innerHTML = '<span class="hud__button-label">Retour</span>';
    addAxisIcon(this.back);
    // Hors du panneau, pour rester visible pendant sa sortie.
    this.backBar = document.createElement("nav");
    this.backBar.className = "menu__back";
    this.backBar.lang = "fr";
    this.backBar.setAttribute("aria-label", "Retour au menu");
    this.backBar.hidden = true;
    this.backBar.append(this.back);
    this.back.addEventListener("click", () => this.showPage("menu"));
    this.panel.addEventListener("keydown", (event) => {
      const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      this.moveFocus(direction);
    });

    this.message = document.createElement("p");
    this.message.className = "menu__message";
    this.message.setAttribute("role", "status");
    this.panel.append(...this.buttons, this.message);
    // Version du classement pour les lecteurs d'écran : l'image est dessinée dans le canvas.
    this.scoresText = document.createElement("div");
    this.scoresText.className = "leaderboard-accessible";
    this.scoresText.setAttribute("aria-live", "polite");
    this.panel.append(this.scoresText);
    root.append(this.panel, this.backBar);
    // Les contrôleurs restent inactifs derrière la confirmation Axis.
    this.exitPending = false;
    this.onExitAttempted = () => {
      clearTimeout(this.exitReset);
      this.exitPending = true;
      this.panel.inert = this.backBar.inert = true;
    };
    this.onExitFinished = () => {
      // Le bouton A qui confirme la sortie ne doit pas aussi activer le menu.
      this.exitReset = setTimeout(() => {
        this.exitPending = false;
        this.panel.inert = this.backBar.inert = false;
      }, 0);
    };
    this.onAxisKey = (event) => {
      if (this.panel.hidden || this.exitPending) return;
      if (event.key === "x" && this.page !== "menu") this.back.click();
      if (event.key !== "a") return;
      // Dans le navigateur, Entrée active déjà le bouton qui a le focus.
      if (!Axis.ipcRenderer && (this.panel.contains(document.activeElement) || document.activeElement === this.back)) return;
      this.currentButton.click();
    };
    this.onAxisMove = ({ id, direction }) => {
      if (!Axis.ipcRenderer || id !== 1 || this.panel.hidden || this.exitPending) return;
      const step = { up: -1, down: 1 }[direction];
      if (step) this.moveFocus(step);
    };
    this.wasPushed = false;
    this.onBarMessage = (event) => {
      const isPushed = event.data.switch === "1";
      if (isPushed && !this.wasPushed && !this.panel.hidden && !this.exitPending) this.currentButton.click();
      this.wasPushed = isPushed;
    };
    Axis.addEventListener("keydown", this.onAxisKey);
    Axis.addEventListener("joystick:quickmove", this.onAxisMove);
    Axis.addEventListener("exit:attempted", this.onExitAttempted);
    Axis.addEventListener("exit:canceled", this.onExitFinished);
    Axis.addEventListener("exit:completed", this.onExitFinished);
    barre.addEventListener("message", this.onBarMessage);
  }

  get currentButton() {
    return this.page === "menu" ? this.buttons[this.selected] : this.back;
  }

  moveFocus(step) {
    if (this.page !== "menu") this.back.focus();
    else this.buttons[(this.selected + step + this.buttons.length) % this.buttons.length].focus();
  }

  setPage(page) {
    this.page = page;
    for (const button of this.buttons) button.hidden = page !== "menu";
    this.backBar.hidden = page === "menu";
    this.backBar.classList.remove("menu__back--leaving");
    this.scoresText.hidden = page !== "scores";
  }

  /** Passe du menu au classement ou aux contrôles, ou l'inverse : l'écran actuel sort, puis l'autre arrive. */
  showPage(page) {
    if (this.panel.hidden || this.page === page || this.exitPending) return;
    this.message.textContent = "";
    if (page === "scores") this.loadScores();
    this.panel.hidden = true; // aucune commande pendant la transition
    this.backBar.classList.add("menu__back--leaving");
    this.art.leave(true, () => {
      this.setPage(page);
      this.panel.hidden = false;
      this.art.draw(this.selected);
      this.art.enter(page, { returning: page === "menu" });
      this.currentButton.focus({ preventScroll: true });
    });
  }

  select(index) {
    if (this.selected === index || this.panel.hidden) return;
    this.selected = index;
    this.art.draw(index);
  }

  resize(width, height) {
    const { buttonLeft, buttonWidth, buttonHeight, ...bounds } = this.art.resize(width, height);
    for (const [property, value] of Object.entries(bounds)) this.panel.style[property] = value + "px";
    for (const [index, button] of this.buttons.entries()) {
      button.style.setProperty("--menu-y", this.art.rowPosition(index) * 100 + "%");
      button.style.left = buttonLeft + "px";
      button.style.width = buttonWidth + "px";
      button.style.height = buttonHeight + "px";
    }
    if (!this.panel.hidden) this.art.draw(this.selected);
  }

  /** animate : à la fermeture, joue la sortie du titre et des boutons. */
  setOpen(open, { animate = false } = {}) {
    this.panel.hidden = !open;
    this.backBar.hidden = true;
    if (open) this.art.enter();
    else this.art.leave(animate);
    if (open) {
      this.message.textContent = "";
      this.setPage("menu");
      this.selected = 0;
      this.art.draw(0);
    }
  }

  async loadScores() {
    const request = (this.scoresRequest = {});
    const show = (scores, message) => {
      if (this.scoresRequest !== request) return;
      this.art.scores.setScores(scores, { message, animate: !this.reducedMotion.matches });
      if (scores.length) this.scoresText.replaceChildren(createScoreTable(scores));
      else this.scoresText.textContent = message;
    };
    show([], "Chargement…");
    try {
      show(await getTopScores(), "Aucun score enregistré.");
    } catch (error) {
      show([], "Classement indisponible.");
      console.error(error);
    }
  }

  exit() {
    if (this.exitPending) return;
    // Même chemin que le bouton Home : Axis confirme puis envoie « exit » au lanceur.
    Axis.buttonManager.dispatchEvent("home:keyup");
  }

  async start() {
    const play = this.buttons[0];
    if (play.disabled || this.exitPending) return;
    play.disabled = true;
    this.message.textContent = "";
    try {
      await this.onStart();
    } catch (error) {
      console.error("Impossible de démarrer la partie.", error);
      this.message.textContent = "Impossible de démarrer la partie. Réessaie.";
    } finally {
      play.disabled = false;
    }
  }

  destroy() {
    clearTimeout(this.exitReset);
    Axis.removeEventListener("keydown", this.onAxisKey);
    Axis.removeEventListener("joystick:quickmove", this.onAxisMove);
    Axis.removeEventListener("exit:attempted", this.onExitAttempted);
    Axis.removeEventListener("exit:canceled", this.onExitFinished);
    Axis.removeEventListener("exit:completed", this.onExitFinished);
    barre.removeEventListener("message", this.onBarMessage);
    this.reducedMotion.removeEventListener("change", this.updateMotion);
    this.panel.remove();
    this.backBar.remove();
    this.art.destroy();
  }
}
