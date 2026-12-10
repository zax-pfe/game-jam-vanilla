import { Color } from "three/webgpu";
import BaseScene from "./BaseScene.js";

/** Scène d'outro : à composer. Pour l'instant, un simple fond. */
export default class OutroScene extends BaseScene {
  constructor() {
    super("outro");
    this.instance.background = new Color("#2e1f3a");
  }
}
