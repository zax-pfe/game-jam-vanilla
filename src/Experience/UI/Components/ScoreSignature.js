import Axis from "../../../axis/axis.js";
import { GOLD_CONFIRM_ICON_URL } from "./AxisIcon.js";

const MAX_NAME_LENGTH = 18;

function styleAxisKeyboard(axisKeyboard) {
  // Axis encapsule simple-keyboard sans exposer ses options de disposition.
  const keyboard = axisKeyboard._keyboard;
  const { layout, display } = keyboard.options;
  if (layout.default.at(-1).includes("{cancel}")) return;
  keyboard.setOptions({
    layout: { ...layout, default: [...layout.default.slice(0, -1), layout.default.at(-1) + " {cancel}"] },
    display: { ...display, "{bksp}": "Effacer", "{enter}": "Valider", "{space}": "Espace", "{cancel}": "Annuler" },
  });
  const style = document.createElement("style");
  style.textContent = `
    .virtual-keyboard .indicator { display: none; }
    .hg-theme-default { padding-top: 40px; }
    .hg-theme-default .hg-button.hg-functionBtn[data-skbtn="{space}"] { min-width: 46%; }
    .hg-button.hg-keyMarker { position: relative; z-index: 1; }
    .hg-button.hg-keyMarker::after {
      content: "";
      position: absolute;
      top: -8px;
      right: -6px;
      width: 18px;
      height: 18px;
      background: ${GOLD_CONFIRM_ICON_URL} center / contain no-repeat;
      filter: drop-shadow(0 2px 0 #382820);
      pointer-events: none;
    }`;
  document.querySelector("axis-virtual-keyboard").shadowRoot.append(style);
}

/** Saisie du pseudo au clavier virtuel Axis, dans la ligne que le score aura au classement. */
export default class ScoreSignature {
  constructor(panel) {
    this.panel = panel;
    this.name = panel.querySelector("output");
    this.status = panel.querySelector("[role=status]");
    this.isOpen = false;
    this.keyboard = Axis.virtualKeyboard;
    styleAxisKeyboard(this.keyboard);
    this.onInput = (text) => {
      this.name.textContent = text.trimStart();
      const tooLong = text.trim().length > MAX_NAME_LENGTH;
      this.name.classList.toggle("is-too-long", tooLong);
      if (!this.sending) this.status.textContent = tooLong ? `${MAX_NAME_LENGTH} caractères maximum.` : "";
    };
    this.onValidate = () => this.validate();
    this.onKeyboardPress = (key) => {
      if (key === "{cancel}") queueMicrotask(() => this.close());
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

  /** `submit` enregistre le pseudo ; `onClose` est appelé après l'enregistrement ou l'annulation. */
  open(submit, onClose) {
    if (this.isOpen || this.keyboard.isOpen) return;
    this.isOpen = true;
    this.submit = submit;
    this.onClose = onClose;
    this.onInput("");
    this.panel.focus({ preventScroll: true });

    // Le clavier virtuel traite déjà Entrée dans son propre gestionnaire.
    const confirmButton = Axis.buttonManager.getButton("a", 1);
    this.confirmKeys = confirmButton.keyboardKeys;
    Axis.registerKeys(this.confirmKeys.filter(key => key !== "Enter"), "a", 1);
    this.keyboard.addEventListener("input", this.onInput);
    this.keyboard.addEventListener("validate", this.onValidate);
    this.keyboard.addEventListener("keypress", this.onKeyboardPress);
    document.addEventListener("keydown", this.onKeydown, true);
    // L'événement qui valide « Signer » doit se terminer avant que le clavier ne le reçoive.
    this.openTimer = setTimeout(() => {
      this.keyboard.open();
      // Commencer sur la lettre A plutôt que sur le chiffre 1.
      this.keyboard._keyboard?.modules.keyNavigation?.setMarker(1, 0);
    }, 0);
  }

  close({ force = false } = {}) {
    if (!this.isOpen || (this.sending && !force)) return;
    this.isOpen = false;
    clearTimeout(this.openTimer);
    this.keyboard.close();
    this.keyboard.removeEventListener("input", this.onInput);
    this.keyboard.removeEventListener("validate", this.onValidate);
    this.keyboard.removeEventListener("keypress", this.onKeyboardPress);
    document.removeEventListener("keydown", this.onKeydown, true);
    Axis.registerKeys(this.confirmKeys, "a", 1);
    const { onClose } = this;
    this.submit = this.onClose = null;
    if (!force) onClose?.();
  }

  async validate() {
    if (this.sending || !this.isOpen) return;
    const username = (this.keyboard.getInput() ?? "").trim();
    if (!username || username.length > MAX_NAME_LENGTH) {
      this.status.textContent = username ? `${MAX_NAME_LENGTH} caractères maximum.` : "Saisis ton pseudo.";
      return;
    }

    const submit = this.submit;
    this.sending = true;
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
    }
  }
}
