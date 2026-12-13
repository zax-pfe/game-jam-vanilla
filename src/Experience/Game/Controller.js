import EventEmitter from "../Utils/EventEmitter.js";
import Experience from "../Experience.js";
import { barre, barreState } from "../../axis/axis.js";

/**
 * Controleur "babyfoot" : tout passe par la barre (src/axis/axis.js).
 *
 * Barre (borne) :
 * - elle envoie des POSITIONS (x = enfoncer / tirer, r = tourner)
 * - on garde la difference avec le message precedent
 * - tourner -> une vitesse (rotation)
 * - enfoncer / tirer -> des "crans" (consumePush())
 *
 * Souris (ordi) = EMULATION de la barre : elle fabrique de faux messages de barre,
 * qui suivent exactement le meme chemin que ceux de l'Arduino.
 * - clic gauche maintenu  -> la barre tourne (r augmente)  -> tourner a gauche
 * - clic droit maintenu   -> la barre tourne (r diminue)   -> tourner a droite
 * - molette avant/arriere -> la barre s'enfonce / se tire (x)
 *
 * Le reste du jeu ne lit que `rotation` et `consumePush()`.
 */
export default class Controller extends EventEmitter {
  constructor() {
    super();

    this.experience = new Experience();
    this.canvas = this.experience.canvas;
    this.time = this.experience.time;
    this.debug = this.experience.debug;

    this.rotation = 0;
    this.push = 0; // crans accumules depuis la derniere lecture (+ = pousser)

    // Barre : derniere position recue + rotation pas encore appliquee
    this.bar = { lastX: 0, lastR: 0, turn: 0 };
    this.barSettings = {
      turnSensitivity: 0.002, // a regler sur la borne (inverser le signe si ca tourne a l'envers)
      unitsPerNotch: 20, // unites de barre = 1 cran (negatif pour inverser)
    };

    // Emulation a la souris : position de la fausse barre
    this.buttons = { left: false, right: false };
    this.emulated = { x: 0, r: 0 };

    // Souris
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

    // Barre
    this.onBarConnected = this.onBarConnected.bind(this);
    this.onBarMessage = this.onBarMessage.bind(this);
    this.onBarSend = this.onBarSend.bind(this);

    barre.addEventListener("connected", this.onBarConnected);
    barre.addEventListener("message", this.onBarMessage);
    barre.addEventListener("send", this.onBarSend);

    // Controller est cree avant que Experience n'ecoute "tick" : ce calcul passe avant Character
    // a chaque frame. (Pas de namespace : il passerait APRES. Experience.destroy() fait deja time.off("tick").)
    this.time.on("tick", () => this.update());

    this.setDebug();
  }

  // --- Souris = emulation de la barre ---

  onPointerDown(event) {
    if (event.button === 0) this.buttons.left = true;
    if (event.button === 2) this.buttons.right = true;
  }

  onPointerUp(event) {
    if (event.button === 0) this.buttons.left = false;
    if (event.button === 2) this.buttons.right = false;
  }

  onWheel(event) {
    event.preventDefault();
    // Molette vers l'avant (deltaY < 0) = enfoncer. On normalise : 1 cran ~ 1.
    const notches = -(event.deltaMode === 1 ? event.deltaY / 3 : event.deltaY / 100);
    this.emulateBar(notches * this.barSettings.unitsPerNotch, 0);
  }

  release() {
    this.buttons.left = false;
    this.buttons.right = false;
  }

  /** Bouge la fausse barre puis envoie sa position, comme l'Arduino. */
  emulateBar(dx, dr) {
    if (!barre.isConnected) barre.connectHandler(3); // sur ordi : fait comme si la barre etait branchee
    this.emulated.x += dx;
    this.emulated.r += dr;
    barre.messageHandler({
      key: "barre",
      x: String(Math.round(this.emulated.x)),
      r: String(Math.round(this.emulated.r)),
    });
  }

  // --- Barre (vraie ou emulee) ---

  onBarConnected() {
    // axis.js envoie "zero" a la connexion : la barre repart de 0
    this.bar.lastX = 0;
    this.bar.lastR = 0;
    this.bar.turn = 0;
  }

  onBarSend(event) {
    // Sur ordi, personne ne recoit "zero" : la fausse barre se remet a 0 elle-meme
    if (event.data.action !== "zero") return;
    this.emulated.x = 0;
    this.emulated.r = 0;
  }

  onBarMessage(event) {
    if (event.data.key !== "barre") return;
    const x = parseInt(event.data.x);
    const r = parseInt(event.data.r);

    // Positions -> differences depuis le message precedent
    this.push += (x - this.bar.lastX) / this.barSettings.unitsPerNotch; // en crans
    this.bar.turn += r - this.bar.lastR;

    this.bar.lastX = x;
    this.bar.lastR = r;
  }

  /** A chaque frame, avant Character. */
  update() {
    const delta = this.time.delta;
    const sensitivity = this.barSettings.turnSensitivity;

    // Clic maintenu : la fausse barre tourne a la vitesse qui donne rotation = 1 (comme avant)
    const direction = Number(this.buttons.left) - Number(this.buttons.right);
    if (direction !== 0 && sensitivity !== 0) {
      this.emulateBar(0, (direction * delta) / sensitivity);
    }

    // La rotation de la barre depuis la frame precedente devient une vitesse.
    // Character fait `rotation * rotationSpeed * delta` : on divise par delta pour retomber sur le bon angle.
    this.rotation = delta > 0 ? (this.bar.turn * sensitivity) / delta : 0;
    this.bar.turn = 0;
  }

  /** Renvoie les crans accumules et remet le compteur a zero. */
  consumePush() {
    const push = this.push;
    this.push = 0;
    return push;
  }

  /** Remet la barre a zero (debut de partie par exemple). */
  zeroBar() {
    barre.send({ action: "zero" });
    this.onBarConnected();
    this.onBarSend({ data: { action: "zero" } }); // la fausse barre aussi (si la barre n'est pas branchee)
  }

  setDebug() {
    if (!this.debug.active) return;
    const folder = this.debug.addFolder("Barre (Axis)");
    folder.add(barreState, "x", -2000, 2000, 1).name("x (enfoncer / tirer)").listen();
    folder.add(barreState, "r", -2000, 2000, 1).name("r (tourner)").listen();
    folder.add(this.barSettings, "turnSensitivity", -0.02, 0.02, 0.0005).name("sensibilite rotation");
    folder.add(this.barSettings, "unitsPerNotch", -100, 100, 1).name("unites / cran");
    folder.add(this, "zeroBar").name("Remettre a zero");
  }

  destroy() {
    this.canvas.removeEventListener("pointerdown", this.onPointerDown);
    window.removeEventListener("pointerup", this.onPointerUp);
    this.canvas.removeEventListener("wheel", this.onWheel);
    this.canvas.removeEventListener("contextmenu", this.onContextMenu);
    window.removeEventListener("blur", this.onBlur);

    barre.removeEventListener("connected", this.onBarConnected);
    barre.removeEventListener("message", this.onBarMessage);
    barre.removeEventListener("send", this.onBarSend);
    // L'ecouteur "tick" est retire par Experience.destroy() (time.off("tick"))
  }
}
