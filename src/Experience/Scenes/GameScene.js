import { MathUtils } from "three/webgpu";
import BaseScene from "./BaseScene.js";
import Chimney from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Santa from "../World/Santa.js";
import { applyCurve } from "../Rendering/WorldCurve.js";
import { applyFade } from "../Rendering/DistanceFade.js";

/** Courbure + fondu de distance : à appeler sur tout objet ajouté à la scène. */
function applyWorldEffects(object) {
  applyCurve(object);
  applyFade(object);
}

/** Scène de jeu : la cheminée qui défile et le Père Noël qui tombe. */
export default class GameScene extends BaseScene {
  constructor() {
    super("game");
    this.environment = new Environment(this.instance);
    this.chimney = new Chimney(this.instance);
    this.smoke = new ChimneySmoke(this.instance, this.chimney);
    this.elapsed = 0; // temps passé dans la scène (animation de la fumée)
  }

  async load(items) {
    await this.chimney.loadMaterial();
    this.decorations = new Decorations(
      this.instance,
      this.chimney,
      items.get("chimneyDecor")?.scene,
    );
    this.santa = new Santa(this.instance, items.get("santa"));
    this.santa.root.rotation.set(MathUtils.degToRad(-105), Math.PI, MathUtils.degToRad(1));
    this.environment.santaFill.target = this.santa.root;
    applyWorldEffects(this.instance);
    // Les décors sont clonés au fil du défilement : on traite aussi les modèles sources.
    for (const model of Object.values(this.decorations.models).flat()) applyWorldEffects(model);
  }

  update(delta) {
    this.elapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.decorations.update(distance);
    this.smoke.update(distance, this.elapsed);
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
    lights.add(environment.santaFill, "intensity", 0, 120, 1).name("Santa fill");
    // lights.add(this.instance.fog, "density", 0, 0.15, 0.001).name("Fog density");
  }

  destroy(debug) {
    this.santa?.destroy();
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    super.destroy(debug);
  }
}
