import { Group, MathUtils } from "three/webgpu";
import MouseController from "../Input/MouseController.js";
import { angleToTarget } from "../Game/passage.js";
import BaseScene from "./BaseScene.js";
import Chimney from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Obstacles from "../World/Obstacle.js";
import Santa from "../World/Santa.js";
import { applyCurve } from "../Rendering/WorldCurve.js";
import { applyFade } from "../Rendering/DistanceFade.js";

import {
  OBSTACLE_EFFECTS,
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  PLAYER_ROLL_LIMIT,
} from "../Game/config.js";

/** Courbure + fondu de distance : à appeler sur tout objet ajouté à la scène. */
function applyWorldEffects(object, vents) {
  applyCurve(object);
  applyFade(object, vents);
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
    this.chimney = new Chimney(this.instance);
    this.environment = new Environment(this.instance, this.chimney);
    this.smoke = new ChimneySmoke(this.instance, this.chimney);
    this.elapsed = 0; // temps passé dans la scène (animation de la fumée)
    // Ralenti pendant la traversée d'un mur (réglable dans le debug).
    this.slowMotion = {
      enabled: OBSTACLE_EFFECTS.slowMotion,
      factor: OBSTACLE_EFFECTS.slowFactor,
      range: OBSTACLE_EFFECTS.slowRange,
      core: OBSTACLE_EFFECTS.slowCore,
    };
    this.timeScale = 1;
  }

  async load(items) {
    this.chimney.applyTextures(items);
    this.decorations = new Decorations(
      this.instance,
      this.chimney,
      items.get("chimneyDecor")?.scene,
    );
    this.santaRoll = new Group();
    this.santaRoll.name = "Santa Roll";
    this.instance.add(this.santaRoll);
    this.santa = new Santa(this.santaRoll, items.get("santa"));
    this.santa.root.rotation.set(MathUtils.degToRad(-105), 0, MathUtils.degToRad(1));
    this.environment.lightSanta(this.santa.root);
    this.obstacles = new Obstacles(
      this.instance, this.chimney, this.santa, this.santa.root.rotation, this.camera.instance, this.decorations,
    );
    this.obstacles.applyTextures(items);
    const { vents } = this.environment;
    applyWorldEffects(this.instance, vents);
    // Les décors sont clonés au fil du défilement : on traite aussi les modèles sources.
    for (const model of Object.values(this.decorations.models).flat()) applyWorldEffects(model, vents);
    if (this.decorations.obstacleGarland) applyWorldEffects(this.decorations.obstacleGarland, vents);
    this.obstacles.prepareReveal();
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

  update(realDelta) {
    // Tout le jeu avance au rythme du ralenti : défilement, obstacles, animations.
    this.timeScale = this.computeTimeScale();
    const delta = realDelta * this.timeScale;
    this.elapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.smoke.update(distance, this.elapsed);
    const grade = this.obstacles.update(distance, delta, this.santaRoll.rotation.z);
    if (grade) this.hud?.showPassage(grade);
    this.updatePassageCamera();
    this.environment.update(distance, this.elapsed, this.camera.instance);
    this.decorations.update(distance, this.camera.instance);
    this.decorations.updateLights(this.camera.instance);
    this.santa.update(delta);
    this.updatePassageDebug?.();
  }

  /**
   * Vitesse du temps : 1 loin des murs, `factor` au cœur de la traversée.
   * Calculée d'après la position du mur le plus proche du Père Noël : le ralenti
   * s'installe et se relâche en douceur, sans saut de vitesse.
   */
  computeTimeScale() {
    const { enabled, factor, range, core } = this.slowMotion;
    if (!enabled || !this.obstacles) return 1;
    const santaZ = this.santa.root.position.z;
    let nearest = Infinity;
    for (const { mesh } of this.obstacles.walls) {
      if (mesh.visible) nearest = Math.min(nearest, Math.abs(mesh.position.z - santaZ));
    }
    const slow = 1 - MathUtils.smoothstep(nearest, Math.min(core, range - 0.01), range);
    return MathUtils.lerp(1, factor, slow);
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

    const effects = this.addDebugFolder(debug, "Obstacle effects");
    const { fadeOut } = this.obstacles;
    effects.add(fadeOut, "enabled").name("Wall fade out");
    effects.add(fadeOut, "start", 0, 15, 0.1).name("Fade out start (m)");
    effects.add(fadeOut, "end", 0, 15, 0.1).name("Fade out end (m)");
    const slow = this.slowMotion;
    effects.add(slow, "enabled").name("Slow motion");
    effects.add(slow, "factor", 0.05, 1, 0.01).name("Slow factor");
    effects.add(slow, "range", 0.2, 10, 0.1).name("Slow range (m)");
    effects.add(slow, "core", 0, 5, 0.05).name("Full slow range (m)");

    const cross = this.addDebugFolder(debug, "X cross light");
    const { yellowColor, blueColor, yellowIntensity, blueIntensity } = this.obstacles.crossLights;
    cross.add(yellowIntensity, "value", 0, 3, 0.05).name("Yellow intensity");
    cross.addColor(yellowColor, "value").name("Yellow color");
    cross.add(blueIntensity, "value", 0, 3, 0.05).name("Blue intensity");
    cross.addColor(blueColor, "value").name("Blue color");

    const beams = this.addDebugFolder(debug, "Light beams");
    beams.add(environment, "beamAngle", 15, 75, 1).name("Beam angle (°)");
    beams.add(environment.beam.length, "value", 1, 9, 0.1).name("Beam length");
    beams.add(environment, "ventFogIntensity", 0, 1, 0.01).name("Beam glow");
    beams.addColor(environment.beam.color, "value").name("Beam color");
    beams.add(environment, "fireIntensity", 0, 250, 1).name("House light intensity");
    beams.add(environment, "ventDistance", 1, 24, 0.1).name("House light range");
    beams.add(environment, "ventSpotAngle", 15, 105, 1).name("House spot angle (°)");
    beams.add(environment, "ventSoftness", 0, 1, 0.01).name("House light softness");
    beams.add(environment, "ventDecay", 1, 3, 0.05).name("House light falloff");
    beams.addColor(environment, "ventColor").name("House light color");

    const sceneLights = this.addDebugFolder(debug, "Scene lights");
    sceneLights.add(environment.ambient, "intensity", 0, 5, 0.01).name("Ambient");
    sceneLights.addColor(environment.ambient, "color").name("Ambient color");
    const [nearGlow, deepGlow] = environment.tunnelLights.map(({ light }) => light);
    sceneLights.add(nearGlow, "intensity", 0, 160, 1).name("Near glow");
    sceneLights.add(deepGlow, "intensity", 0, 160, 1).name("Deep glow");
    sceneLights.add(environment.coolFill, "intensity", 0, 120, 1).name("Cool fill");
    sceneLights.add(environment.santaFill, "intensity", 0, 160, 1).name("Santa key");
    sceneLights.addColor(environment.santaFill, "color").name("Key color");
    sceneLights.add(environment.santaRim, "intensity", 0, 120, 1).name("Santa rim");
    sceneLights.addColor(environment.santaRim, "color").name("Rim color");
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
    this.obstacles?.destroy();
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    super.destroy(debug);
  }
}
