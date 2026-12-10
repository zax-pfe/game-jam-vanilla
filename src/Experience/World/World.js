import { Group } from "three/webgpu";
import Chimney from "./Chimney.js";
import Environment from "./Environment.js";

export default class World {
  constructor(scene) {
    this.root = new Group();
    this.root.name = "World";
    scene.add(this.root);

    this.environment = new Environment(scene);
    this.chimney = new Chimney(this.root);
  }

  destroy() {
    this.chimney.destroy();
    this.root.removeFromParent();
  }
}
