import EventEmitter from "../Utils/EventEmitter.js";
import Experience from "../Experience.js";

/**
 * Controleur "babyfoot" simule a la souris :
 * - clic gauche maintenu  -> tourner a gauche  (rotation = +1, anti-horaire)
 * - clic droit maintenu   -> tourner a droite  (rotation = -1, horaire)
 * - molette avant/arriere -> pousser / tirer   (consommer avec consumePush())
 *
 * Le jour ou le vrai controleur arrive, seule cette classe change :
 * le reste du jeu ne lit que `rotation` et `consumePush()`.
 */
export default class Controller extends EventEmitter {
  constructor() {
    super();

    this.experience = new Experience();
    this.canvas = this.experience.canvas;

    this.buttons = { left: false, right: false };
    this.rotation = 0;
    this.push = 0; // impulsions accumulees depuis la derniere lecture (+ = pousser)

    this.onPointerDown = this.onPointerDown.bind(this);
    this.onPointerUp = this.onPointerUp.bind(this);
    this.onWheel = this.onWheel.bind(this);
    this.onContextMenu = (event) => event.preventDefault();
    this.onBlur = () => this.release();

    this.canvas.addEventListener("pointerdown", this.onPointerDown);
    window.addEventListener("pointerup", this.onPointerUp);
    this.canvas.addEventListener("wheel", this.onWheel, { passive: false });
    this.canvas.addEventListener("contextmenu", this.onContextMenu);
    window.addEventListener("blur", this.onBlur);
  }

  onPointerDown(event) {
    if (event.button === 0) this.buttons.left = true;
    if (event.button === 2) this.buttons.right = true;
    this.updateRotation();
  }

  onPointerUp(event) {
    if (event.button === 0) this.buttons.left = false;
    if (event.button === 2) this.buttons.right = false;
    this.updateRotation();
  }

  onWheel(event) {
    event.preventDefault();
    // Molette vers l'avant (deltaY < 0) = pousser. On normalise : 1 cran ~ 1 impulsion.
    const delta = event.deltaMode === 1 ? event.deltaY / 3 : event.deltaY / 100;
    this.push -= delta;
  }

  updateRotation() {
    this.rotation = Number(this.buttons.left) - Number(this.buttons.right);
  }

  release() {
    this.buttons.left = false;
    this.buttons.right = false;
    this.updateRotation();
  }

  /** Renvoie les impulsions accumulees et remet le compteur a zero. */
  consumePush() {
    const push = this.push;
    this.push = 0;
    return push;
  }

  destroy() {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("blur", this.onBlur);
  }
}
