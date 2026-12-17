import Axis from "../../../axis/axis.js";

const MAX_NAME_LENGTH = 18;

export default class ScoreSignature {
  constructor(panel) {
    this.panel = panel;
    this.name = panel.querySelector("output");
    this.status = panel.querySelector("[role=status]");
    this.cancel = panel.querySelector("button");
    this.cancel.onclick = () => this.close();
    this.keyboard = Axis.virtualKeyboard;
    this.onInput = (text) => {
      this.name.textContent = text.trim() || "—";
      if (!this.sending) {
        this.status.textContent = text.trim().length > MAX_NAME_LENGTH ? `${MAX_NAME_LENGTH} caractères maximum.` : "";
      }
    };
    this.onValidate = () => this.validate();
    this.onAxisKey = ({ key, id }) => {
      if (id === 1 && key === "w") this.close();
    };
    this.onKeydown = (event) => {
      if (event.key === "Enter") event.preventDefault();
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        this.close();
      }
    };
  }

  open(submit, returnFocus) {
    if (!this.panel.hidden || this.keyboard.isOpen) return;
    this.submit = submit;
    this.returnFocus = returnFocus;
    this.onInput("");
    this.panel.hidden = false;
    this.panel.focus({ preventScroll: true });

    // Le clavier virtuel traite déjà Entrée dans son propre gestionnaire.
    const confirmButton = Axis.buttonManager.getButton("a", 1);
    this.confirmKeys = confirmButton.keyboardKeys;
    Axis.registerKeys(this.confirmKeys.filter(key => key !== "Enter"), "a", 1);
    this.keyboard.addEventListener("input", this.onInput);
    this.keyboard.addEventListener("validate", this.onValidate);
    Axis.addEventListener("keydown", this.onAxisKey);
    document.addEventListener("keydown", this.onKeydown, true);
    this.keyboard.open();
  }

  close({ force = false } = {}) {
    if (this.panel.hidden || (this.sending && !force)) return;
    this.panel.hidden = true;
    this.keyboard.close();
    this.keyboard.removeEventListener("input", this.onInput);
    this.keyboard.removeEventListener("validate", this.onValidate);
    Axis.removeEventListener("keydown", this.onAxisKey);
    document.removeEventListener("keydown", this.onKeydown, true);
    Axis.registerKeys(this.confirmKeys, "a", 1);
    this.submit = null;
    if (!force) this.returnFocus?.();
    this.returnFocus = null;
  }

  async validate() {
    if (this.sending || this.panel.hidden) return;
    const username = (this.keyboard.getInput() ?? "").trim();
    if (!username || username.length > MAX_NAME_LENGTH) {
      this.status.textContent = username ? `${MAX_NAME_LENGTH} caractères maximum.` : "Saisis ton pseudo.";
      return;
    }

    const submit = this.submit;
    this.sending = true;
    this.cancel.disabled = true;
    this.status.textContent = "Enregistrement…";
    try {
      await submit(username);
      if (this.submit === submit) {
        this.sending = false;
        this.close();
      }
    } catch (error) {
      if (this.submit === submit) this.status.textContent = "Enregistrement impossible. Réessaie.";
      console.error(error);
    } finally {
      this.sending = false;
      this.cancel.disabled = false;
    }
  }
}
