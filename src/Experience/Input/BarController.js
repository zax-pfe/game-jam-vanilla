import { MathUtils } from "three/webgpu";
import { barre, barreState } from "../../axis/axis.js";
import { connectUSB } from "../../axis/usb.js";

/**
 * La barre de baby-foot (Axis), comme MouseController : elle donne une POSITION.
 *
 * La carte envoie, à chaque changement :
 * - x : la barre enfoncée (0) ou tirée (xMax)   -> la taille du Père Noël
 * - r : de combien de degrés elle a tourné       -> on additionne = l'angle
 *
 * onMove(roll, size)
 * - roll : angle en radians, sans limite (on peut tourner à l'infini)
 * - size : 0 = le plus grand, 1 = le plus petit (comme y de la souris)
 */
export default class BarController {
  constructor(onMove) {
    this.onMove = onMove;
    this.settings = {
      turnRatio: 1, // 1° de barre = 1° de Père Noël (négatif pour inverser)
      xMax: 200, // position de la barre tout à fait tirée
      pushShrinks: true, // enfoncer = rapetisser
    };
    this.turn = 0; // total des degrés reçus
    this.x = this.settings.xMax / 2;

    this.onMessage = (event) => {
      if (event.data.key !== "barre") return;
      this.x = parseInt(event.data.x);
      this.turn += parseInt(event.data.r);
      this.emit();
    };
    barre.addEventListener("message", this.onMessage);

    this.zero(); // une partie commence toujours barre à zéro
  }

  emit() {
    const { turnRatio, xMax, pushShrinks } = this.settings;
    const roll = MathUtils.degToRad(this.turn * turnRatio);
    const pulled = MathUtils.clamp(this.x / xMax, 0, 1);
    this.onMove(roll, pushShrinks ? 1 - pulled : pulled);
  }

  zero() {
    barre.send({ action: "zero" });
    this.turn = 0;
    barreState.x = 0;
    barreState.r = 0;
  }

  setDebug(folder) {
    folder.add(barreState, "x", 0, 200, 1).name("x (enfoncer / tirer)").listen();
    folder.add(barreState, "r", -2000, 2000, 1).name("r total (°)").listen();
    folder.add(this.settings, "turnRatio", -3, 3, 0.1).name("° Père Noël / ° barre");
    folder.add(this.settings, "xMax", 50, 400, 1).name("x tirée au max");
    folder.add(this.settings, "pushShrinks").name("Enfoncer = rapetisser");
    folder.add(this, "zero").name("Remettre à zéro");
    const actions = {
      usb: () => connectUSB().catch((error) => console.warn("[USB]", error.message)),
    };
    folder.add(actions, "usb").name("Brancher la barre USB");
  }

  destroy() {
    barre.removeEventListener("message", this.onMessage);
  }
}
