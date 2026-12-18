import Axis, { barre } from "../../../axis/axis.js";
import { getTopScores } from "../../../axis/leaderboard.js";
import { CONFIRM_ICON } from "../Components/AxisIcon.js";
import createScoreTable from "../Components/ScoreTable.js";
import MenuConfirm from "../Components/MenuConfirm.js";
import { arrowSteps, joystickSteps, moveMenuFocus } from "../Components/MenuNavigation.js";
import { SCORE_SUBTITLE } from "../Components/ScoresDrawing.js";
import MenuArt, { MENU_ITEMS } from "./MenuArt.js";

export default class MenuScreen {
  constructor(root) {
    this.art = new MenuArt();
    this.confirmation = new MenuConfirm();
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
      button.addEventListener("pointerenter", () => {
        if (this.canChoose) button.focus({ preventScroll: true });
      });
      button.addEventListener("focus", () => this.select(index));
      button.addEventListener("click", async () => {
        if (!this.canChoose) return;
        this.select(index);
        const bounds = this.art.labelBounds(index, button);
        if (await this.confirmation.play(button, bounds) && this.canChoose) actions[index]();
      });
      return button;
    });
    this.page = "menu";
    this.back = document.createElement("button");
    this.back.type = "button";
    this.back.className = "menu__back-button";
    this.back.setAttribute("aria-label", "Retour");
    this.back.setAttribute("aria-description", "Valider avec le bouton A de la borne Axis");
    this.backCanvas = document.createElement("canvas");
    this.backCanvas.width = 480;
    this.backCanvas.height = 90;
    this.backCanvas.setAttribute("aria-hidden", "true");
    this.back.append(this.backCanvas);
    this.back.addEventListener("click", () => this.showPage("menu"));
    // Hors du panneau, pour laisser le bouton s'effacer pendant le changement d'écran.
    this.backBar = document.createElement("nav");
    this.backBar.className = "menu__back";
    this.backBar.lang = "fr";
    this.backBar.setAttribute("aria-label", "Retour au menu");
    this.backBar.hidden = true;
    this.backBar.append(this.back);
    this.exitDialog = document.createElement("dialog");
    this.exitDialog.className = "menu__exit";
    this.exitDialog.setAttribute("aria-labelledby", "menu-exit-title");
    this.exitDialog.innerHTML = `
      <h2 id="menu-exit-title">Quitter le jeu ?</h2>
      <div class="menu__exit-actions">
        <button type="button" class="hud__button">${CONFIRM_ICON}<span class="hud__button-label">Rester</span></button>
        <button type="button" class="hud__button">${CONFIRM_ICON}<span class="hud__button-label">Quitter</span></button>
      </div>`;
    this.exitButtons = [...this.exitDialog.querySelectorAll("button")];
    for (const button of this.exitButtons) {
      button.addEventListener("pointerenter", () => button.focus({ preventScroll: true }));
    }
    this.exitButtons[0].addEventListener("click", () => this.exitDialog.close());
    this.exitDialog.addEventListener("close", () => {
      if (!this.panel.hidden && !this.exitDialog.open) this.art.draw(this.selected);
    });
    this.exitButtons[1].addEventListener("click", () => {
      this.exitDialog.close();
      Axis.dispatchEvent("exit:completed");
      Axis.ipcRenderer?.send("exit");
    });
    const onKeydown = (event) => {
      if (event.key === "Enter" && event.target instanceof HTMLButtonElement) {
        // Axis reçoit aussi Entrée et valide le bouton sélectionné.
        event.preventDefault();
        return;
      }
      if (event.key === "Escape" && (this.exitDialog.open || this.page !== "menu")) {
        event.preventDefault();
        event.stopPropagation();
        if (this.exitDialog.open) this.exitDialog.close();
        else this.showPage("menu");
        return;
      }
      const step = arrowSteps[event.key];
      if (!step || !this.canChoose) return;
      event.preventDefault();
      this.moveFocus(step);
    };
    this.panel.addEventListener("keydown", onKeydown);
    this.backBar.addEventListener("keydown", onKeydown);

    this.message = document.createElement("p");
    this.message.className = "menu__message";
    this.message.setAttribute("role", "status");
    this.panel.append(...this.buttons, this.message, this.exitDialog);
    // Version du classement pour les lecteurs d'écran : l'image est dessinée dans le canvas.
    this.scoresText = document.createElement("div");
    this.scoresText.className = "leaderboard-accessible";
    this.scoresText.setAttribute("role", "region");
    this.scoresText.setAttribute("aria-label", `Classement. ${SCORE_SUBTITLE}.`);
    this.scoresText.setAttribute("aria-live", "polite");
    this.panel.append(this.scoresText);
    root.append(this.panel, this.backBar);
    // Les contrôleurs restent inactifs derrière la confirmation Axis.
    this.exitPending = false;
    this.onExitAttempted = () => {
      clearTimeout(this.exitReset);
      this.exitPending = true;
      this.confirmation.cancel();
      this.exitDialog.close();
      this.panel.inert = this.backBar.inert = true;
    };
    this.onExitFinished = () => {
      // Le bouton A qui confirme la sortie ne doit pas aussi activer le menu.
      this.exitReset = setTimeout(() => {
        this.exitPending = false;
        this.panel.inert = this.backBar.inert = false;
        if (this.canChoose && !this.panel.contains(document.activeElement) && !this.backBar.contains(document.activeElement)) {
          this.currentButton.focus({ preventScroll: true });
        }
      }, 0);
    };
    this.onAxisKey = ({ id, key }) => {
      if (id === 1 && key === "a" && this.canChoose) this.currentButton.click();
    };
    this.onAxisMove = ({ id, direction }) => {
      if (id !== 1 || !this.canChoose) return;
      const step = joystickSteps[direction];
      if (step) this.moveFocus(step);
    };
    this.wasPushed = false;
    this.onBarMessage = (event) => {
      const isPushed = event.data.switch === "1";
      if (isPushed && !this.wasPushed && this.canChoose) this.currentButton.click();
      this.wasPushed = isPushed;
    };
    Axis.addEventListener("keydown", this.onAxisKey);
    Axis.addEventListener("joystick:quickmove", this.onAxisMove);
    Axis.addEventListener("exit:attempted", this.onExitAttempted);
    Axis.addEventListener("exit:canceled", this.onExitFinished);
    Axis.addEventListener("exit:completed", this.onExitFinished);
    barre.addEventListener("message", this.onBarMessage);
  }

  get canChoose() {
    return !this.panel.hidden && !this.exitPending && !this.confirmation.active;
  }

  get currentButton() {
    if (this.exitDialog.open) return this.exitButtons.find(button => button === document.activeElement) ?? this.exitButtons[0];
    return this.page === "menu" ? this.buttons[this.selected] : this.back;
  }

  moveFocus(step) {
    if (this.exitDialog.open) moveMenuFocus(this.exitButtons, step, this.currentButton);
    else if (this.page === "menu") moveMenuFocus(this.buttons, step, this.currentButton);
    else this.currentButton.focus({ preventScroll: true });
  }

  setPage(page) {
    this.page = page;
    for (const button of this.buttons) button.hidden = page !== "menu";
    this.backBar.hidden = page === "menu";
    this.backBar.inert = this.exitPending;
    this.backBar.classList.toggle("menu__back--scores", page === "scores");
    this.backBar.classList.remove("menu__back--leaving");
    this.scoresText.hidden = page !== "scores";
    if (page !== "scores") this.scoresRequest = null;
    if (page !== "menu") this.drawBack();
  }

  drawBack() {
    const { width, height } = this.backCanvas;
    const ctx = this.backCanvas.getContext("2d");
    ctx.clearRect(0, 0, width, height);
    this.art.drawButton(ctx, "RETOUR", width / 2, height / 2, true, "center");
  }

  /** Passe du menu au classement ou aux contrôles, ou l'inverse : l'écran actuel sort, puis l'autre arrive. */
  showPage(page) {
    if (!this.canChoose || this.page === page) return;
    this.message.textContent = "";
    if (page === "scores") this.loadScores();
    this.panel.hidden = true; // aucune commande pendant la transition
    this.backBar.inert = true;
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
    if (this.selected === index || !this.canChoose) return;
    this.selected = index;
    this.art.draw(index);
  }

  resize(width, height) {
    const buttonFontSize = parseFloat(getComputedStyle(this.buttons[0]).fontSize);
    const { scale, buttonLeft, buttonWidth, buttonHeight, ...bounds } = this.art.resize(width, height, buttonFontSize);
    this.backCanvas.style.width = this.backCanvas.width * scale + "px";
    if (this.page !== "menu") this.drawBack();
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
    else {
      this.confirmation.cancel();
      this.exitDialog.close();
      this.scoresRequest = null;
      this.art.leave(animate);
    }
    if (open) {
      this.message.textContent = "";
      this.setPage("menu");
      this.selected = 0;
      this.art.draw(0);
      this.currentButton.focus({ preventScroll: true });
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
    if (!this.canChoose || this.exitDialog.open) return;
    this.exitDialog.showModal();
    this.art.draw(-1);
    this.exitButtons[0].focus({ preventScroll: true });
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
    this.confirmation.cancel();
    this.exitDialog.close();
    this.scoresRequest = null;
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
