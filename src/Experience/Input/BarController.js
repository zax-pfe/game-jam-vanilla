import { MathUtils } from "three/webgpu";
import { barre, barreState, readBarMessage } from "../../axis/axis.js";
import { connectUSB } from "../../axis/usb.js";
import ControllerAbuse from "./ControllerAbuse.js";

/**
 * La barre de baby-foot (Axis), comme MouseController : elle donne une POSITION.
 *
 * La carte envoie, à chaque changement :
 * - x : la barre enfoncée (0) ou tirée (xMax)   -> la taille du Père Noël
 * - r : de combien de degrés elle a tourné       -> on additionne = l'angle
 *
 * onMove(roll, size, now, abusive)
 * - roll : angle en radians, sans limite (on peut tourner à l'infini)
 * - size : 0 = le plus grand, 1 = le plus petit (comme y de la souris)
 */
export default class BarController {
  constructor(onMove) {
    this.onMove = onMove;
    this.abuse = new ControllerAbuse();
    this.settings = {
      turnRatio: 1, // 1° de barre = 1° de Père Noël (négatif pour inverser)
      xMax: 200, // position de la barre tout à fait tirée
      pushShrinks: true, // enfoncer = rapetisser
    };
    this.turn = 0; // total des degrés reçus
    this.x = this.settings.xMax / 2;

    this.onMessage = (event) => {
      const message = readBarMessage(event.data);
      if (!message) return;
      if (Number.isFinite(message.x)) this.x = message.x;
      if (Number.isFinite(message.r)) this.turn += message.r;
      this.emit(performance.now());
    };
    this.onConnect = () => this.abuse.reset();
    barre.addEventListener("message", this.onMessage);
    barre.addEventListener("connected", this.onConnect);

    this.zero();
  }

  emit(now) {
    const { turnRatio, xMax, pushShrinks } = this.settings;
    const roll = MathUtils.degToRad(this.turn * turnRatio);
    const pulled = MathUtils.clamp(this.x / xMax, 0, 1);
    // Un tour et une course de barre valent chacun une unité pour la détection.
    const abusive = this.abuse.observe(this.turn / 360, pulled, now);
    this.onMove(roll, pushShrinks ? 1 - pulled : pulled, now, abusive);
  }

  zero() {
    this.turn = 0;
    this.abuse.reset();
    barreState.x = 0;
    barreState.r = 0;
    barre.send({ action: "zero" });
  }

  setDebug(folder) {
    folder
      .add(barreState, "x", 0, 200, 1)
      .name("x (enfoncer / tirer)")
      .listen();
    folder.add(barreState, "r", -2000, 2000, 1).name("r total (°)").listen();
    folder
      .add(this.settings, "turnRatio", -3, 3, 0.1)
      .name("° Père Noël / ° barre");
    folder.add(this.settings, "xMax", 50, 400, 1).name("x tirée au max");
    folder.add(this.settings, "pushShrinks").name("Enfoncer = rapetisser");
    folder.add(this, "zero").name("Remettre à zéro");
    const actions = {
      usb: () =>
        connectUSB().catch((error) => console.warn("[USB]", error.message)),
    };
    folder.add(actions, "usb").name("Brancher la barre USB");
  }

  destroy() {
    barre.removeEventListener("message", this.onMessage);
    barre.removeEventListener("connected", this.onConnect);
  }
}
