import { Group } from "three/webgpu";
import Chimney from "./Chimney.js";
import ChimneySmoke from "./ChimneySmoke.js";
import Decorations from "./Decorations.js";
import Environment from "./Environment.js";

export default class World {
  constructor(scene) {
    this.root = new Group();
    this.root.name = "World";
    scene.add(this.root);

    this.environment = new Environment(scene);
    this.chimney = new Chimney(this.root);
    this.smoke = new ChimneySmoke(this.root, this.chimney);
  }

  setDecorations(assetScene) {
    this.decorations = new Decorations(this.root, this.chimney, assetScene);
  }

  update(delta, elapsed = 0) {
    this.chimney.update(delta);
    this.decorations.update(this.chimney.scroll.value);
    this.smoke.update(this.chimney.scroll.value, elapsed);
  }

  destroy() {
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    this.root.removeFromParent();
  }
}
