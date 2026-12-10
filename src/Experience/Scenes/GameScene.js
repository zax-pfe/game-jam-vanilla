import BaseScene from "./BaseScene.js";
import Chimney from "../World/Chimney.js";
import Environment from "../World/Environment.js";
import Santa from "../World/Santa.js";
import { applyCurve } from "../Rendering/WorldCurve.js";

/** Scène de jeu : la cheminée qui défile et le Père Noël qui tombe. */
export default class GameScene extends BaseScene {
  constructor() {
    super("game");
    this.environment = new Environment(this.instance);
    this.chimney = new Chimney(this.instance);
  }

  async load(items) {
    await this.chimney.loadMaterial();
    this.santa = new Santa(this.instance, items.get("santa"));
    applyCurve(this.instance);
  }

  update(delta) {
    this.chimney.update(delta);
    this.santa.update(delta);
  }

  setDebug(debug) {
    const { chimney, environment } = this;

    const walls = this.addDebugFolder(debug, "Chimney");
    walls.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
    walls.add(chimney.parallax, "value").name("Parallax");

    this.santa.setDebug(this.addDebugFolder(debug, "Santa"));

    const lights = this.addDebugFolder(debug, "Environment");
    lights.add(environment.ambient, "intensity", 0, 5, 0.01).name("Ambient");
    lights.add(environment.nearGlow, "intensity", 0, 120, 1).name("Near glow");
    lights.add(environment.deepGlow, "intensity", 0, 120, 1).name("Deep glow");
    lights.add(environment.coolFill, "intensity", 0, 120, 1).name("Cool fill");
    lights.add(this.instance.fog, "density", 0, 0.15, 0.001).name("Fog density");
  }

  destroy(debug) {
    this.santa?.destroy();
    this.chimney.destroy();
    super.destroy(debug);
  }
}
