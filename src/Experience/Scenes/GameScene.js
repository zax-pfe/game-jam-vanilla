import { Group, MathUtils } from "three/webgpu";
import MouseController from "../Input/MouseController.js";
import { angleToTarget, gradePassage } from "../Game/passage.js";
import BaseScene from "./BaseScene.js";
import Chimney from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Obstacles from "../World/Obstacle.js";
import Santa from "../World/Santa.js";
import { applyCurve } from "../Rendering/WorldCurve.js";
import { applyFade } from "../Rendering/DistanceFade.js";

import { OBSTACLE_THICKNESS, PLAYER_MAX_SCALE, PLAYER_MIN_SCALE, PLAYER_ROLL_LIMIT } from "../Game/config.js";

/** Courbure + fondu de distance : à appeler sur tout objet ajouté à la scène. */
function applyWorldEffects(object) {
  applyCurve(object);
  applyFade(object);
}

/** Scène de jeu : la cheminée qui défile et le Père Noël qui tombe. */
export default class GameScene extends BaseScene {
  constructor(canvas, camera, hud) {
    super("game");
    this.canvas = canvas;
    this.camera = camera;
    this.hud = hud;
    this.cameraPosition = [0.55, 0.18, 7.52];
    this.cameraTarget = [-0.04, -0.04, 0.25];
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
    this.santaRoll = new Group();
    this.santaRoll.name = "Santa Roll";
    this.instance.add(this.santaRoll);
    this.santa = new Santa(this.santaRoll, items.get("santa"));
    this.santa.root.rotation.set(MathUtils.degToRad(-105), Math.PI, MathUtils.degToRad(1));
    this.environment.santaFill.target = this.santa.root;
    this.obstacles = new Obstacles(this.instance, this.chimney, this.santa, this.santa.root.rotation, this.camera.instance);
    await this.obstacles.loadMaterial();
    applyWorldEffects(this.instance);
    // Les décors sont clonés au fil du défilement : on traite aussi les modèles sources.
    for (const model of Object.values(this.decorations.models).flat()) applyWorldEffects(model);
    if (this.canvas) {
      this.mouse = new MouseController(this.canvas, (x, y) => {
        this.santaRoll.rotation.z = MathUtils.lerp(PLAYER_ROLL_LIMIT, -PLAYER_ROLL_LIMIT, x);
        const scale = y <= 0.5
          ? MathUtils.lerp(PLAYER_MAX_SCALE, 1, y * 2)
          : MathUtils.lerp(1, PLAYER_MIN_SCALE, (y - 0.5) * 2);
        this.santa.root.scale.setScalar(scale);
        this.updatePassageDebug?.();
      });
    }
  }

  update(delta) {
    this.elapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.decorations.update(distance);
    this.smoke.update(distance, this.elapsed);
    const passed = this.obstacles.update(distance, delta);
    if (passed) {
      this.hud?.showPassage(gradePassage(this.santaRoll.rotation.z, this.santa.root.scale.x, passed));
    }
    this.updatePassageCamera();
    this.environment.update(distance);
    this.santa.update(delta);
    this.updatePassageDebug?.();
  }

  updatePassageCamera() {
    const passedZ = this.camera.instance.position.z + OBSTACLE_THICKNESS / 2;
    const returnZ = Math.max(passedZ + 0.1, Math.min(passedZ + 3.8, this.chimney.recycleZ));
    for (const { mesh, center } of this.obstacles.walls) {
      const z = mesh.position.z;
      const approachZ = z - this.santa.root.position.z;
      if (approachZ <= -16 || z >= returnZ) continue;

      const approach = MathUtils.smootherstep(approachZ, -16, -9);
      const leave = MathUtils.smootherstep(z, passedZ, returnZ);
      this.camera.setPassageFocus(approach * (1 - leave), center.x, center.y);
      return;
    }
    this.camera.setPassageFocus(0);
  }

  setDebug(debug) {
    const { chimney, environment } = this;

    const walls = this.addDebugFolder(debug, "Chimney");
    walls.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
    walls.add(chimney.parallax, "value").name("Parallax");

    this.santa.setDebug(this.addDebugFolder(debug, "Santa"));
    this.setPassageDebug(this.addDebugFolder(debug, "Passage"));

    const lights = this.addDebugFolder(debug, "Environment");
    lights.add(environment.ambient, "intensity", 0, 5, 0.01).name("Ambient");
    lights.add(environment.nearGlow, "intensity", 0, 120, 1).name("Near glow");
    lights.add(environment.deepGlow, "intensity", 0, 120, 1).name("Deep glow");
    lights.add(environment.coolFill, "intensity", 0, 120, 1).name("Cool fill");
    lights.add(environment.santaFill, "intensity", 0, 120, 1).name("Santa fill");
    // lights.add(this.instance.fog, "density", 0, 0.15, 0.001).name("Fog density");
  }

  setPassageDebug(folder) {
    const labels = ["Pose", "Player angle", "Wall angle", "Angle to target", "Player scale", "Wall scale"];
    const values = Object.fromEntries(labels.map(label => [label, "—"]));
    const inputs = labels.map(label => {
      const { input } = folder.addString(values, label);
      input.readOnly = true;
      return input;
    });
    const degrees = (radians) => `${MathUtils.radToDeg(radians).toFixed(1)}°`;
    const scale = (value) => `${value.toFixed(3)}×`;

    this.updatePassageDebug = () => {
      const wall = this.obstacles.active;
      const playerAngle = this.santaRoll.rotation.z;
      const relativeAngle = wall ? angleToTarget(playerAngle, wall.angle) : 0;
      const readings = [
        wall?.clip ?? "—",
        degrees(playerAngle),
        wall ? degrees(wall.angle) : "—",
        wall ? degrees(relativeAngle) : "—",
        scale(this.santa.root.scale.x),
        wall ? scale(wall.scale) : "—",
      ];
      for (const [index, input] of inputs.entries()) {
        if (input.value !== readings[index]) input.value = readings[index];
      }
    };
    this.updatePassageDebug();
  }

  destroy(debug) {
    this.hud?.clearPassage();
    this.mouse?.destroy();
    this.santa?.destroy();
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    super.destroy(debug);
  }
}
