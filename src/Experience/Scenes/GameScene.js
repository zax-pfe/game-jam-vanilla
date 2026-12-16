import {
  Color,
  Group,
  MathUtils,
  Matrix4,
  Quaternion,
  Vector3,
} from "three/webgpu";
import BarController from "../Input/BarController.js";
import GameManager from "../Game/GameManager.js";
import ControllerAbuse from "../Input/ControllerAbuse.js";
import MouseController from "../Input/MouseController.js";
import { angleToTarget } from "../Game/passage.js";
import BaseScene from "./BaseScene.js";
import Chimney, { DEFAULT_FALL_SPEED } from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Obstacles from "../World/Obstacle.js";
import Santa from "../World/Santa.js";
import Collectibles from "../World/Collectible/Collectibles.js";
import { applyCurve, curve } from "../Rendering/WorldCurve.js";
import { applyFade, fade } from "../Rendering/DistanceFade.js";
import KeyboardInput from "../Input/KeyboardInput.js";

import {
  GAME_CONFIG,
  OBSTACLE_EFFECTS,
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  PLAYER_ROLL_LIMIT,
} from "../Game/config.js";

// distance de déplacement dans la cheminée
const MOVE_RANGE = { x: 2.2, y: 1.1 };
const SPRING = { stiffness: 190, damping: 0.83 };

/** Courbure + fondu de distance : à appeler sur tout objet ajouté à la scène. */
function applyWorldEffects(object, vents) {
  applyCurve(object);
  applyFade(object, vents);
}

const END_CAMERA_DURATION = 0.7;
// Son d'un mur traversé : ton du whoosh au hasard (1 = normal)
const PASSAGE_PITCH = { min: 0.85, max: 1.2 };
const END_FOLLOW_DURATION = 1.55;
const END_RELEASE_DURATION = 1.85;
const END_BRAKE_DURATION = 0.65;
const END_SLOW_DURATION = 0.65;
const END_FALL_SPEED = 3.1;
const END_DURATION = END_FOLLOW_DURATION + END_RELEASE_DURATION;
const END_FADE_DURATION = 0.55;
const END_FOG = new Color("#0a0b0d");
const END_SHAFT_WIDTH_IN_FRAME = 0.52;
const SHAFT_UP = new Vector3(0, 0, 1);
const MAX_PLAY_STEP = 0.1;
const CLOCK_EPSILON = 1e-9;
const INITIAL_SPEED_EFFECT = 0.15;
const FULL_SPEED_EFFECT_RATIO = 1.25;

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
    this.run = new GameManager();
    this.controller = new ControllerAbuse();
    this.warningFacing = new Quaternion();
    this.worldElapsed = 0;
    // Ralenti pendant la traversée d'un mur (réglable dans le debug).
    this.slowMotion = {
      enabled: OBSTACLE_EFFECTS.slowMotion,
      factor: OBSTACLE_EFFECTS.slowFactor,
      range: OBSTACLE_EFFECTS.slowRange,
      core: OBSTACLE_EFFECTS.slowCore,
    };
    this.timeScale = 1;
    this.warningSpeedMultiplier = 1;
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
    this.santa.root.rotation.set(
      MathUtils.degToRad(-105),
      0,
      MathUtils.degToRad(1),
    );
    this.environment.lightSanta(this.santa.root);
    this.collectibles = new Collectibles(
      this.instance,
      items,
      this.santaRoll,
      this.santa,
      MOVE_RANGE,
    );
    // Item = le type d'objet ramassé (Cookie…) : Item.type pour les points, Item.sound pour le son.
    this.collectibles.onCollect = (Item) => {
      this.run.collect(Item);
      this.onCollect?.(Item);
    };
    this.obstacles = new Obstacles(
      this.instance,
      this.chimney,
      this.santa,
      this.santa.root.rotation,
      this.camera.instance,
      this.decorations,
    );
    this.obstacles.applyTextures(items);
    const { vents } = this.environment;
    applyWorldEffects(this.instance, vents);
    this.collectibles.prepare = (object) => applyWorldEffects(object, vents);
    // Les décors sont clonés au fil du défilement : on traite aussi les modèles sources.
    for (const model of Object.values(this.decorations.models).flat())
      applyWorldEffects(model, vents);
    if (this.decorations.obstacleGarland)
      applyWorldEffects(this.decorations.obstacleGarland, vents);
    this.obstacles.prepareReveal();
    if (this.canvas) {
      this.mouse = new MouseController(this.canvas, (x, y, now) =>
        this.handleInput(x, y, now),
      );
    }
    // La barre de la borne (Axis) : même chose, mais l'angle n'a pas de limite.
    this.bar = new BarController((roll, size) => this.setPlayer(roll, size));
    this.keyboard = new KeyboardInput();
    this.velocity = { x: 0, y: 0 };
  }

  /** roll : angle en radians. size : 0 = le plus grand, 0.5 = normal, 1 = le plus petit. */
  setPlayer(roll, size) {
    this.santaRoll.rotation.z = roll;
    const scale =
      size <= 0.5
        ? MathUtils.lerp(PLAYER_MAX_SCALE, 1, size * 2)
        : MathUtils.lerp(1, PLAYER_MIN_SCALE, (size - 0.5) * 2);
    this.santa.root.scale.setScalar(scale);
    this.updatePassageDebug?.();
  }

  handleInput(x, y, now) {
    if (this.run.status === "finished") return;
    const abusive = this.controller.observe(x, y, now);
    if (this.run.status !== "playing") return;
    if (abusive) {
      this.run.warn();
      if (this.run.status === "paused") {
        this.warningStarted = now;
        this.previousRoll = this.santaRoll.rotation.z;
        this.hud?.showWarning();
      } else {
        this.hud?.showNotice("« Chao. »");
      }
      return;
    }

    this.santaRoll.rotation.z = MathUtils.lerp(
      PLAYER_ROLL_LIMIT,
      -PLAYER_ROLL_LIMIT,
      x,
    );
    const scale =
      y <= 0.5
        ? MathUtils.lerp(PLAYER_MAX_SCALE, 1, y * 2)
        : MathUtils.lerp(1, PLAYER_MIN_SCALE, (y - 0.5) * 2);
    this.santa.root.scale.setScalar(scale);
    this.updatePassageDebug?.();
  }

  async prepareRender(renderer) {
    const view = this.camera.instance.clone();
    view.position.set(...this.cameraPosition);
    view.lookAt(...this.cameraTarget);
    this.environment.update(0, 0, view);
    this.decorations.update(0, view);
    this.decorations.updateLights(view);
    this.obstacleWarmup = this.obstacles.getWarmupMeshes();
    this.instance.add(this.obstacleWarmup);
    try {
      await renderer.warmScene(this.instance, view);
    } finally {
      this.obstacleWarmup.removeFromParent();
    }
  }

  get speedEffect() {
    if (this.run.status !== "playing") return 0;

    const speedRatio = this.chimney.fallSpeed / DEFAULT_FALL_SPEED;
    const progress = MathUtils.smoothstep(
      speedRatio,
      1,
      FULL_SPEED_EFFECT_RATIO,
    );
    const intensity = MathUtils.lerp(INITIAL_SPEED_EFFECT, 1, progress);
    return intensity * speedRatio * this.timeScale;
  }

  update(delta, realDelta = delta) {
    if (this.run.status === "paused") {
      this.santa.root.quaternion.rotateTowards(this.warningFacing, delta * 6);
      this.santaRoll.rotation.z = MathUtils.damp(
        this.santaRoll.rotation.z,
        0,
        8,
        delta,
      );
      const now = performance.now();
      if (now - this.warningStarted >= 1800 && this.controller.isQuiet(now)) {
        this.santaRoll.rotation.z = this.previousRoll;
        this.obstacles.rotationTarget =
          this.obstacles.active?.rotation ?? this.obstacles.fallRotation;
        this.warningSpeedMultiplier = GAME_CONFIG.warningSpeedMultiplier;
        this.controller.reset();
        this.run.resume();
        this.hud?.resume();
      }
      return;
    }
    if (this.run.status === "finished") {
      this.updateEnding(delta);
      return;
    }

    const activeTime = Math.min(realDelta, this.run.remaining);
    this.run.elapsed += activeTime;
    if (this.run.remaining < CLOCK_EPSILON)
      this.run.elapsed = GAME_CONFIG.duration;
    const steps = Math.floor(
      (this.run.elapsed + CLOCK_EPSILON) / GAME_CONFIG.speedStepSeconds,
    );
    this.chimney.speedMultiplier =
      this.warningSpeedMultiplier * (1 + steps * GAME_CONFIG.speedStepIncrease);
    // Ralenti : le monde (défilement, obstacles, animations) avance plus lentement pendant
    // la traversée d'un mur ; le chrono de la partie, lui, reste en temps réel.
    this.timeScale = this.computeTimeScale();
    const passage = this.advanceTunnel(
      Math.min(activeTime, MAX_PLAY_STEP) * this.timeScale,
    );
    if (passage) {
      this.hud?.showPassage(this.run.pass(passage));
      this.playPassageSound(passage.grade);
    }
    this.updatePassageDebug?.();
    this.hud?.update(this.run, GAME_CONFIG.maxLives);

    if (this.run.lives === 0 || this.run.remaining === 0) {
      this.run.finish(this.run.lives === 0 ? "collision" : "time");
      this.startEndShot();
    }
  }

  advanceTunnel(delta) {
    this.worldElapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.smoke.update(distance, this.worldElapsed);
    const passage = this.obstacles.update(
      distance,
      delta,
      this.santaRoll.rotation.z,
    );

    // Déplacement du Père Noël (joystick de la borne ou flèches du clavier)
    const direction = this.keyboard.getDirection();
    for (const axis of ["x", "y"]) {
      const target = direction[axis] * MOVE_RANGE[axis];
      const position = this.santaRoll.position;
      this.velocity[axis] +=
        (target - position[axis]) * SPRING.stiffness * delta;
      this.velocity[axis] *= SPRING.damping;
      position[axis] += this.velocity[axis] * delta;
    }

    this.collectibles.update(delta, distance, this.chimney);
    this.updatePassageCamera();
    this.updateTunnelLighting();
    this.santa.update(delta);
    return passage;
  }

  updateTunnelLighting() {
    const distance = this.chimney.scroll.value;
    const camera = this.camera.instance;
    this.environment.update(distance, this.worldElapsed, camera);
    this.decorations.update(distance, camera);
    this.decorations.updateLights(camera);
  }

  // Le son du mur, au moment où le Père Noël l'atteint :
  // - percuté (« Not passed ») : le choc (wall/hit/sfx-impact) + un cri de détresse (wall/hit/voice) ;
  // - traversé : le whoosh, chaque fois à un ton différent, + sa réplique (wall/success/voice).
  playPassageSound(grade) {
    if (grade === "Not passed") {
      this.onSound?.("wallHitSfx");
      this.onSound?.("wallHit");
      return;
    }
    const rate =
      PASSAGE_PITCH.min +
      Math.random() * (PASSAGE_PITCH.max - PASSAGE_PITCH.min);
    this.onSound?.("wallSuccessSfx", { rate });
    this.onSound?.("wallSuccess");
  }

  startEndShot() {
    const camera = this.camera.instance;
    const { position, quaternion, scale } = this.santa.root;
    const cameraPosition = new Vector3(
      0,
      -this.chimney.height * 2.7,
      position.z - 0.18,
    );
    const target = new Vector3(0, 0, cameraPosition.z);
    const cameraRotation = new Quaternion().setFromRotationMatrix(
      new Matrix4().lookAt(cameraPosition, target, SHAFT_UP),
    );
    this.endShot = {
      elapsed: 0,
      cameraPosition,
      cameraRotation,
      startCameraPosition: camera.position.clone(),
      startCameraRotation: camera.quaternion.clone(),
      startFov: camera.fov,
      startFog: fade.color.value.clone(),
      startBend: curve.bend.value.clone(),
      walls: this.obstacles.walls
        .filter(({ mesh }) => mesh.visible)
        .map((wall) => ({
          wall,
          opacity: wall.revealing ? wall.mesh.userData.revealOpacity : 1,
        })),
      startKeyPosition: this.environment.santaFill.position.clone(),
      keyPosition: new Vector3(
        0,
        -this.chimney.height * 0.42,
        position.z + 0.45,
      ),
      startKeyIntensity: this.environment.santaFill.intensity,
      controlsEnabled: this.camera.controls?.enabled,
      startSantaPosition: position.clone(),
      startSantaRotation: quaternion.clone(),
      startSantaScale: scale.x,
      startRoll: this.santaRoll.rotation.z,
      santaPosition: new Vector3(
        0,
        this.chimney.height * 0.32,
        position.z + 0.12,
      ),
      santaRotation: new Quaternion(Math.SQRT1_2, 0, 0, Math.SQRT1_2),
    };
    this.instance.background = END_FOG;
    this.chimney.extendEntranceForEnding();
    if (this.camera.controls) this.camera.controls.enabled = false;
    this.santa.play("fall", 0.2);
    this.hud?.showEnding();
  }

  updateEnding(delta) {
    const camera = this.camera.instance;
    if (!this.endShot) this.startEndShot();
    const shot = this.endShot;
    if (shot.elapsed >= END_DURATION) {
      const transitionEnd = END_DURATION + END_FADE_DURATION;
      if (shot.elapsed >= transitionEnd) return;
      shot.elapsed = Math.min(shot.elapsed + delta, transitionEnd);
      this.hud?.setEndingFade(
        MathUtils.smoothstep(shot.elapsed, END_DURATION, transitionEnd),
      );
      if (shot.elapsed >= transitionEnd) this.onFinish?.(this.run.result);
      return;
    }
    delta = Math.min(delta, END_DURATION - shot.elapsed);
    shot.elapsed += delta;
    // La caméra le lâche : sa voix part, déjà douce, et s'éteint pendant qu'il tombe au fond.
    if (!shot.fallVoice && shot.elapsed >= END_FOLLOW_DURATION) {
      shot.fallVoice = true;
      this.onSound?.("fallOutro", {
        fadeOut: END_RELEASE_DURATION + END_FADE_DURATION,
      });
      this.onSound?.("wind", {
        stop: END_RELEASE_DURATION + END_FADE_DURATION,
      }); // le vent retombe avec lui
      this.onSound?.("gameMusic", {
        stop: END_RELEASE_DURATION + END_FADE_DURATION,
      });
    }
    const framing = MathUtils.smootherstep(
      shot.elapsed,
      0,
      END_CAMERA_DURATION,
    );
    const followTime = Math.min(shot.elapsed, END_FOLLOW_DURATION);
    const releaseTime = Math.max(0, shot.elapsed - END_FOLLOW_DURATION);
    const brake = Math.min(releaseTime / END_BRAKE_DURATION, 1);
    const brakeTime =
      END_BRAKE_DURATION * (brake - brake ** 3 + brake ** 4 / 2);
    const cameraDrop = END_FALL_SPEED * (followTime + brakeTime);
    const openingDistance = -this.chimney.height / 2 - shot.cameraPosition.y;
    const halfFrame = this.chimney.width / (2 * END_SHAFT_WIDTH_IN_FRAME);
    const endFov = Math.min(
      80,
      MathUtils.radToDeg(
        2 * Math.atan(halfFrame / (openingDistance * camera.aspect)),
      ),
    );
    camera.position.lerpVectors(
      shot.startCameraPosition,
      shot.cameraPosition,
      framing,
    );
    camera.position.z -= cameraDrop;
    camera.quaternion.slerpQuaternions(
      shot.startCameraRotation,
      shot.cameraRotation,
      framing,
    );
    camera.fov = MathUtils.lerp(shot.startFov, endFov, framing);
    camera.updateProjectionMatrix();
    fade.color.value.copy(shot.startFog).lerp(END_FOG, framing);
    curve.bend.value.copy(shot.startBend).multiplyScalar(1 - framing);
    const verticalSlope = Math.tan(MathUtils.degToRad(endFov / 2));
    fade.cutawayEdge.value =
      this.chimney.width /
      (2 * openingDistance * verticalSlope * camera.aspect);
    fade.cutaway.value = MathUtils.smoothstep(framing, 0.65, 1);
    const wallFade = 1 - MathUtils.smoothstep(framing, 0.15, 0.75);
    for (const { wall, opacity } of shot.walls) {
      wall.mesh.visible = wallFade > 0;
      this.obstacles.updateReveal(wall, opacity * wallFade);
    }

    const slow = Math.min(releaseTime / END_SLOW_DURATION, 1);
    const slowTime =
      END_SLOW_DURATION *
      (slow / 2 - Math.sin(2 * Math.PI * slow) / (4 * Math.PI));
    const fallTime = followTime + releaseTime - 0.6 * slowTime;
    const santaDepth = shot.santaPosition.y - shot.cameraPosition.y;
    const exitDistance =
      santaDepth * verticalSlope +
      1.5 +
      (END_FALL_SPEED * END_BRAKE_DURATION) / 2;
    const remainingDrop = Math.max(
      0,
      exitDistance -
        END_FALL_SPEED * (END_RELEASE_DURATION - 0.3 * END_SLOW_DURATION),
    );
    const exit = MathUtils.smoothstep(
      releaseTime,
      END_SLOW_DURATION,
      END_RELEASE_DURATION,
    );

    const santa = this.santa.root;
    santa.position.lerpVectors(
      shot.startSantaPosition,
      shot.santaPosition,
      framing,
    );
    santa.position.z -= END_FALL_SPEED * fallTime + remainingDrop * exit;
    santa.scale.setScalar(MathUtils.lerp(shot.startSantaScale, 0.82, framing));
    santa.quaternion.slerpQuaternions(
      shot.startSantaRotation,
      shot.santaRotation,
      framing,
    );
    this.santaRoll.rotation.z = MathUtils.lerp(shot.startRoll, 0, framing);
    const key = this.environment.santaFill;
    key.position.lerpVectors(shot.startKeyPosition, shot.keyPosition, framing);
    key.position.z -= cameraDrop;
    key.intensity = shot.startKeyIntensity * MathUtils.lerp(1, 0.55, framing);
    this.updateTunnelLighting();
    this.santa.update(delta * (1 - 0.6 * Math.sin(Math.PI * slow) ** 2));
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
      if (mesh.visible)
        nearest = Math.min(nearest, Math.abs(mesh.position.z - santaZ));
    }
    const slow =
      1 - MathUtils.smoothstep(nearest, Math.min(core, range - 0.01), range);
    return MathUtils.lerp(1, factor, slow);
  }

  updatePassageCamera() {
    const passedZ = this.camera.instance.position.z + OBSTACLE_THICKNESS / 2;
    const returnZ = Math.max(
      passedZ + 0.1,
      Math.min(passedZ + 3.8, this.chimney.recycleZ),
    );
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
    this.hud?.root.classList.add("hud--debug");

    const walls = this.addDebugFolder(debug, "Chimney");
    walls.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
    walls.add(chimney.parallax, "value").name("Parallax");
    walls.add(chimney.wallStains, "value", 0, 0.6, 0.01).name("Wall stains");

    this.santa.setDebug(this.addDebugFolder(debug, "Santa"));

    // Déplacement aux flèches du clavier (le ressort).
    const moveFolder = this.addDebugFolder(debug, "Déplacement (clavier)");
    moveFolder.add(SPRING, "stiffness", 10, 400, 1).name("Vitesse (raideur)");
    moveFolder
      .add(SPRING, "damping", 0.5, 0.99, 0.01)
      .name("Rebond (amortissement)");
    moveFolder
      .add(MOVE_RANGE, "x", 0, 3, 0.05)
      .name("Distance gauche / droite");
    moveFolder.add(MOVE_RANGE, "y", 0, 2, 0.05).name("Distance haut / bas");

    this.collectibles.setDebug(this.addDebugFolder(debug, "Collectibles"));
    this.bar.setDebug(this.addDebugFolder(debug, "Barre (Axis)"));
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
    const { yellowColor, blueColor, yellowIntensity, blueIntensity } =
      this.obstacles.crossLights;
    cross.add(yellowIntensity, "value", 0, 3, 0.05).name("Yellow intensity");
    cross.addColor(yellowColor, "value").name("Yellow color");
    cross.add(blueIntensity, "value", 0, 3, 0.05).name("Blue intensity");
    cross.addColor(blueColor, "value").name("Blue color");

    const beams = this.addDebugFolder(debug, "Light beams");
    beams.add(environment, "beamAngle", 15, 75, 1).name("Beam angle (°)");
    beams.add(environment.beam.length, "value", 1, 9, 0.1).name("Beam length");
    beams.add(environment, "ventFogIntensity", 0, 1, 0.01).name("Beam glow");
    beams.addColor(environment.beam.color, "value").name("Beam color");
    beams
      .add(environment, "fireIntensity", 0, 250, 1)
      .name("House light intensity");
    beams
      .add(environment, "ventDistance", 1, 24, 0.1)
      .name("House light range");
    beams
      .add(environment, "ventSpotAngle", 15, 105, 1)
      .name("House spot angle (°)");
    beams
      .add(environment, "ventSoftness", 0, 1, 0.01)
      .name("House light softness");
    beams.add(environment, "ventDecay", 1, 3, 0.05).name("House light falloff");
    beams.addColor(environment, "ventColor").name("House light color");

    const sceneLights = this.addDebugFolder(debug, "Scene lights");
    sceneLights
      .add(environment.ambient, "intensity", 0, 5, 0.01)
      .name("Ambient");
    sceneLights.addColor(environment.ambient, "color").name("Ambient color");
    const [nearGlow, deepGlow] = environment.tunnelLights.map(
      ({ light }) => light,
    );
    sceneLights.add(nearGlow, "intensity", 0, 160, 1).name("Near glow");
    sceneLights.add(deepGlow, "intensity", 0, 160, 1).name("Deep glow");
    sceneLights
      .add(environment.coolFill, "intensity", 0, 120, 1)
      .name("Cool fill");
    sceneLights
      .add(environment.santaFill, "intensity", 0, 160, 1)
      .name("Santa key");
    sceneLights.addColor(environment.santaFill, "color").name("Key color");
    sceneLights
      .add(environment.santaRim, "intensity", 0, 120, 1)
      .name("Santa rim");
    sceneLights.addColor(environment.santaRim, "color").name("Rim color");
  }

  setPassageDebug(folder) {
    const labels = [
      "Pose",
      "Player angle",
      "Wall angle",
      "Angle to target",
      "Player scale",
      "Wall scale",
    ];
    const values = Object.fromEntries(labels.map((label) => [label, "—"]));
    const inputs = labels.map((label) => {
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
    if (this.endShot) {
      const camera = this.camera.instance;
      camera.fov = this.endShot.startFov;
      fade.color.value.copy(this.endShot.startFog);
      fade.cutaway.value = 0;
      curve.bend.value.copy(this.endShot.startBend);
      camera.updateProjectionMatrix();
      if (this.camera.controls)
        this.camera.controls.enabled = this.endShot.controlsEnabled;
    }
    this.hud?.hide();
    this.mouse?.destroy();
    this.bar?.destroy();
    this.santa?.destroy();
    this.obstacles?.destroy();
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    this.keyboard?.destroy();
    super.destroy(debug);
  }
}
