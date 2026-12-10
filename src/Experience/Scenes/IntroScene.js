import { Color } from "three/webgpu";
import BaseScene from "./BaseScene.js";

/** Scène d'intro : à composer. Pour l'instant, un simple fond. */
export default class IntroScene extends BaseScene {
  constructor() {
    super("intro");
    this.instance.background = new Color("#1d2a3a");
  }
}
