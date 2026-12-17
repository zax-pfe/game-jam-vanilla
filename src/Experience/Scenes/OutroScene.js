import { Color } from "three/webgpu";
import BaseScene from "./BaseScene.js";

export default class OutroScene extends BaseScene {
  constructor(canvas, camera, hud) {
    super("outro");
    this.hud = hud;
    this.instance.background = new Color("#2e1f3a");
  }

  showResult(result) {
    const tick = (step) =>
      this.onSound?.("uiScore", { rate: 1 + step * 0.012 });
    this.hud?.showResult(result, tick);
  }

  destroy(debug) {
    this.hud?.hide();
    super.destroy(debug);
  }
}
