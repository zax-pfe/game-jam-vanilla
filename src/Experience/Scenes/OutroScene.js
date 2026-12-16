import { Color } from "three/webgpu";
import BaseScene from "./BaseScene.js";

export default class OutroScene extends BaseScene {
  constructor(canvas, camera, hud) {
    super("outro");
    this.hud = hud;
    this.instance.background = new Color("#2e1f3a");
  }

  showResult(result) {
    this.hud?.showResult(result);
  }

  destroy(debug) {
    this.hud?.hide();
    super.destroy(debug);
  }
}
