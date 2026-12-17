import Axis, { barre } from "../../../axis/axis.js";
import { getTopScores, SCORE_LIMIT } from "../../../axis/leaderboard.js";
import createScoreTable from "../Components/ScoreTable.js";
import LeaderboardBoard from "../Components/LeaderboardBoard.js";
import { createCornerGarland } from "../Components/MenuGarland.js";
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
    const actions = [() => this.start(), () => this.openScores(), () => this.exit()];
    this.buttons = MENU_ITEMS.map((label, index) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "menu__action";
      button.textContent = label;
      if (index === 1) button.setAttribute("aria-haspopup", "dialog");
      button.addEventListener("pointerenter", () => this.select(index));
      button.addEventListener("focus", () => this.select(index));
      button.addEventListener("click", actions[index]);
      return button;
    });
    this.panel.addEventListener("keydown", (event) => {
      const direction = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!direction) return;
      event.preventDefault();
      this.buttons[(this.selected + direction + this.buttons.length) % this.buttons.length].focus();
    });

    this.message = document.createElement("p");
    this.message.className = "menu__message";
    this.message.setAttribute("role", "status");
    this.panel.append(...this.buttons, this.message);
    this.dialog = document.createElement("dialog");
    this.dialog.className = "menu-dialog";
    this.dialog.lang = "fr";
    this.dialog.setAttribute("aria-labelledby", "intro-dialog-title");
    this.dialog.innerHTML = `
      <h2 id="intro-dialog-title" class="leaderboard-accessible"></h2>
      <div class="menu-dialog__body">
        <div class="menu-dialog__board"></div>
        <div class="leaderboard-accessible" aria-live="polite"></div>
      </div>
      <form class="menu-dialog__actions" method="dialog">
        <button type="submit" class="hud__button" autofocus><span class="hud__button-label">Retour</span></button>
      </form>
    `;
    this.heading = this.dialog.querySelector("h2");
    this.scoreBoard = new LeaderboardBoard();
    this.scoreBoard.canvas.setAttribute("aria-hidden", "true");
    this.dialog.querySelector(".menu-dialog__board").append(this.scoreBoard.canvas);
    this.dialogBody = this.dialog.querySelector("[aria-live]");
    const garland = createCornerGarland();
    garland.className = "menu-dialog__garland";
    garland.setAttribute("aria-hidden", "true");
    this.dialog.append(garland);
    root.append(this.panel, this.dialog);
    // Les contrôleurs restent inactifs derrière le classement et la confirmation Axis.
    this.exitPending = false;
    this.onExitAttempted = () => {
      clearTimeout(this.exitReset);
      this.exitPending = true;
      this.panel.inert = true;
    };
    this.onExitFinished = () => {
      // Le bouton A qui confirme la sortie ne doit pas aussi activer le menu.
      this.exitReset = setTimeout(() => {
        this.exitPending = false;
        this.panel.inert = false;
      }, 0);
    };
    this.onAxisKey = (event) => {
      if (event.key !== "a" || this.panel.hidden || this.dialog.open || this.exitPending) return;
      // Dans le navigateur, Entrée active déjà le bouton qui a le focus.
      if (!Axis.ipcRenderer && this.buttons.includes(document.activeElement)) return;
      this.buttons[this.selected].click();
    };
    this.onAxisMove = ({ id, direction }) => {
      if (!Axis.ipcRenderer || id !== 1 || this.panel.hidden || this.dialog.open || this.exitPending) return;
      const step = { up: -1, down: 1 }[direction];
      if (step) this.buttons[(this.selected + step + this.buttons.length) % this.buttons.length].focus();
    };
    this.wasPushed = false;
    this.onBarMessage = (event) => {
      const isPushed = event.data.switch === "1";
      if (isPushed && !this.wasPushed && !this.panel.hidden && !this.dialog.open && !this.exitPending) this.buttons[this.selected].click();
      this.wasPushed = isPushed;
    };
    Axis.addEventListener("keydown", this.onAxisKey);
    Axis.addEventListener("joystick:quickmove", this.onAxisMove);
    Axis.addEventListener("exit:attempted", this.onExitAttempted);
    Axis.addEventListener("exit:canceled", this.onExitFinished);
    Axis.addEventListener("exit:completed", this.onExitFinished);
    barre.addEventListener("message", this.onBarMessage);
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

  setOpen(open) {
    this.panel.hidden = !open;
    this.art.visible.value = Number(open);
    if (open) {
      this.art.entrance.value = 1 - this.art.motion.value;
      this.message.textContent = "";
      this.selected = 0;
      this.art.draw(0);
    } else if (this.dialog.open) {
      this.dialog.close();
    }
  }

  async openScores() {
    if (this.dialog.open) return;
    this.dialog.classList.add("menu-dialog--scores");
    this.heading.textContent = `Classement · Top ${SCORE_LIMIT}`;
    const status = document.createElement("p");
    status.textContent = "Chargement…";
    this.scoreBoard.paint([], { message: status.textContent });
    this.dialogBody.replaceChildren(status);
    this.dialog.showModal();
    this.dialog.scrollTop = 0;
    try {
      const scores = await getTopScores();
      if (status.isConnected) {
        this.scoreBoard.paint(scores);
        status.replaceWith(createScoreTable(scores));
      }
    } catch (error) {
      status.textContent = "Classement indisponible.";
      if (status.isConnected) this.scoreBoard.paint([], { message: status.textContent });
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
    this.dialog.remove();
    this.panel.remove();
    this.art.destroy();
  }
}
