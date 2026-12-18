import leds from "../Light/LedManager.js";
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
import KeyboardInput from "../Input/KeyboardInput.js";
import MouseController from "../Input/MouseController.js";
import { angleToTarget } from "../Game/passage.js";
import BaseScene from "./BaseScene.js";
import DepthEnding from "./DepthEnding.js";
import Chimney from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Collectibles from "../World/Collectible/Collectibles.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Obstacles, { getStartScroll } from "../World/Obstacle.js";
import Santa from "../World/Santa.js";
import { applyCurve, curve } from "../Rendering/WorldCurve.js";
import { applyFade, fade } from "../Rendering/DistanceFade.js";

import {
  ENDING_SETTINGS,
  ENDING_STYLES,
  INTRO_FALL_DURATION,
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  REFERENCE_FALL_SPEED,
} from "../Game/config.js";

// Déplacement dans la cheminée (joystick ou flèches) : distance maximale et ressort.
const MOVE_RANGE = { x: 2.2, y: 1.1 };
const SPRING = { stiffness: 190, damping: 0.83 };
const PASSAGE_CENTER_RADIUS = 0.05;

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
const PASSAGE_ROLL_RESPONSE = 26;
const INITIAL_SPEED_EFFECT = 0.15;
const FULL_SPEED_EFFECT_RATIO = 1.25;

/** Scène de jeu : la cheminée qui défile et le Père Noël qui tombe. */
export default class GameScene extends BaseScene {
  playerRoll = 0;
  aligningPassage = false;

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
    this.game = new GameManager();
    this.chimney.scroll.value = getStartScroll(
      INTRO_FALL_DURATION,
      this.cameraPosition[2],
      this.game.fallSpeed,
    );
    // Le temps est écoulé : la cloche sonne la fin, juste après le dernier bip.
    this.game.on("finish", ({ reason }) => {
      if (reason === "time") this.onSound?.("endBell");
    });
    this.game.on("damage", () => {
      this.camera.shake();
      leds.hit();
    });
    this.warningFacing = new Quaternion();
    this.worldElapsed = 0;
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
    // Item = le type d'objet ramassé. Le son part au moment où il l'attrape (onPick) ;
    // les points et la vie comptent quand il est avalé, ou quand la bouteille arrive dans la jauge (onCollect).
    this.collectibles.onPick = (Item) => this.onCollect?.(Item); // le son et l'ivresse (Experience.js)
    this.collectibles.onCollect = (Item) => this.game.collect(Item); // les points, la vie (GameManager.js)
    // Où est un élément du HUD, en 3D : le point à 2,2 devant la caméra qui tombe dessus à l'écran.
    // Les bonus qui volent y vont : la bouteille vers la bouteille de vie, le shot vers le chrono.
    this.collectibles.hudTarget = (target, place) => {
      const element = place === "time" ? this.hud?.timer?.element : this.hud?.bottle?.element;
      const box = element?.getBoundingClientRect();
      const camera = this.camera.instance;
      const origin = camera.getWorldPosition(new Vector3());
      const across = place === "time" ? 0.5 : 0.35; // le chrono : au milieu ; la bouteille : vers son ventre
      const x = box?.width ? ((box.left + box.width * across) / innerWidth) * 2 - 1 : 0.8;
      const y = box?.height ? -((box.top + box.height * 0.5) / innerHeight) * 2 + 1 : 0.8;
      return target.set(x, y, 0.5).unproject(camera).sub(origin).normalize().multiplyScalar(2.2).add(origin);
    };
    this.obstacles = new Obstacles(
      this.instance,
      this.chimney,
      this.santa,
      this.santa.root.rotation,
      this.camera.instance,
      this.decorations,
    );
    this.obstacles.on("passage", (passage) => {
      this.game.pass(passage);
      this.playPassageSound(passage.grade);
    });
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
    this.velocity = { x: 0, y: 0 };
  }

  /** Les contrôleurs n'écoutent qu'une fois la partie affichée, pas pendant le menu. */
  enter() {
    if (this.hud) {
      this.hud.connect(this.game);
      this.hud.onCountdown = this.playCountdown;
    }
    const onMove = (roll, size, now, abusive) => this.handleInput(roll, size, now, abusive);
    if (this.canvas) this.mouse = new MouseController(this.canvas, onMove);
    this.bar = new BarController(onMove);
    this.keyboard = new KeyboardInput();
  }

  // Le bip monte en volume et en hauteur à chaque seconde, de 5 s à 1 s.
  playCountdown = (second) => {
    const urgency = 1 - (second - 1) / 4;
    this.onSound?.("uiCountdown", { rate: 1 + urgency * 0.3, volume: 0.5 + 0.3 * urgency });
  };

  /** roll : angle en radians. size : 0 = le plus grand, 0,5 = normal, 1 = le plus petit. */
  setPlayer(roll, size) {
    if (this.game.status !== "playing") return;
    this.playerRoll = roll;
    if (!this.aligningPassage) this.santaRoll.rotation.z = roll;
    const scale = size <= 0.5
      ? MathUtils.lerp(PLAYER_MAX_SCALE, 1, size * 2)
      : MathUtils.lerp(1, PLAYER_MIN_SCALE, (size - 0.5) * 2);

    this.santa.root.scale.setScalar(scale);
    this.updatePassageDebug?.();
  }

  handleInput(roll, size, now, abusive) {
    if (this.game.status !== "playing") return;
    if (abusive) {
      this.game.warn();
      if (this.game.status === "paused") {
        this.warningStarted = now;
        this.previousRoll = this.santaRoll.rotation.z;
      }
      return;
    }

    this.setPlayer(roll, size);
  }

  async prepareRender(renderer) {
    const view = this.createView();
    this.environment.update(0, 0, view);
    this.decorations.update(0, view);
    this.decorations.updateLights(view);
    this.collectibles.prewarm();
    // Gardés hors scène ensuite, pour conserver les pipelines de tous les états.
    this.warmup = this.obstacles.getWarmupMeshes();
    this.warmup.add(...this.decorations.getWarmupModels());
    this.instance.add(this.warmup);
    try {
      await super.prepareRender(renderer, view);
    } finally {
      this.warmup.removeFromParent();
    }
  }

  get speedEffect() {
    if (this.game.status === "paused") return 0;
    // À la fin, les effets de vitesse retombent avec le défilement.
    const endRatio =
      this.game.status === "playing" ? 1 : (this.depthEnding?.effectRatio ?? 0);
    if (endRatio === 0) return 0;

    const speedRatio = this.game.fallSpeed / REFERENCE_FALL_SPEED;
    const progress = MathUtils.smoothstep(
      speedRatio,
      1,
      FULL_SPEED_EFFECT_RATIO,
    );
    const intensity = MathUtils.lerp(INITIAL_SPEED_EFFECT, 1, progress);
    return intensity * speedRatio * this.game.timeScale * endRatio;
  }

  update(delta, realDelta = delta) {
    if (this.game.status === "paused") {
      this.santa.root.quaternion.rotateTowards(this.warningFacing, delta * 6);
      this.santaRoll.rotation.z = MathUtils.damp(
        this.santaRoll.rotation.z,
        0,
        8,
        delta,
      );
      const now = performance.now();
      const mouseQuiet = this.mouse?.abuse.isQuiet(now) ?? true;
      if (now - this.warningStarted >= 1800 && mouseQuiet && this.bar.abuse.isQuiet(now)) {
        this.santaRoll.rotation.z = this.previousRoll;
        this.obstacles.rotationTarget =
          this.obstacles.active?.rotation ?? this.obstacles.freeRotation;
        this.mouse?.abuse.reset();
        this.bar.abuse.reset();
        this.game.resume();
      }
      return;
    }
    if (this.game.status === "finished") {
      this.updateEnding(delta);
      return;
    }

    const activeTime = this.game.advance(realDelta);
    if (this.game.elapsed >= INTRO_FALL_DURATION) this.obstacles.posing = true;
    this.chimney.fallSpeed = this.game.fallSpeed;
    this.game.updateTimeScale(this.nearestWallDistance(), realDelta);
    this.advanceTunnel(
      Math.min(activeTime, MAX_PLAY_STEP) * this.game.timeScale,
    );
    this.updatePassageDebug?.();
    this.hud?.update(this.game, this.santaRoll.rotation.z, realDelta);
    this.game.checkEnd();
    if (this.game.status === "finished") this.startEnding();
  }

  /** Le style choisi dans le debug est lu une seule fois, au début de la fin. */
  startEnding() {
    if (ENDING_SETTINGS.style === "depth") {
      this.depthEnding = new DepthEnding(this);
      // Il s'enfonce tout de suite : sa voix part, douce, et s'éteint avec le vent et la musique.
      const fade = ENDING_SETTINGS.duration + ENDING_SETTINGS.fadeDuration;
      this.onSound?.("fallOutro", { fadeOut: fade });
      this.onSound?.("fallSfx", { fadeOut: fade }); // le bruit de la chute
      this.onSound?.("wind", { stop: fade });
      this.onSound?.("gameMusic", { stop: fade });
    } else this.startEndShot();
  }

  advanceTunnel(delta) {
    this.worldElapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.smoke.update(distance, this.worldElapsed);
    const direction = this.keyboard.getDirection();
    this.moveSanta(delta, direction);
    const { x, y } = this.santaRoll.position;
    // Le joystick est déjà filtré par Axis. Le ressort a aussi besoin de revenir au centre.
    const centered = direction.x === 0 && direction.y === 0 && Math.hypot(x, y) <= PASSAGE_CENTER_RADIUS;
    const assistedRoll = this.obstacles.update(distance, delta, this.playerRoll, centered);
    this.updatePlayerRoll(assistedRoll, delta);
    const [firstWall] = this.obstacles.walls;
    // Le premier mur est devenu opaque : il cache les objets placés derrière lui.
    if (!this.collectibles.root.visible && firstWall.mesh.visible && !firstWall.revealing) {
      this.collectibles.root.visible = true;
    }
    this.collectibles.update(delta, distance, this.chimney, this.camera.instance.position.z);
    this.updatePassageCamera();
    this.updateTunnelLighting();
    this.santa.update(delta);
  }

  updatePlayerRoll(assistedRoll, delta) {
    if (assistedRoll === undefined && !this.aligningPassage) return;

    // La note utilise toujours l'angle donné par le joueur.
    const shownRoll = this.santaRoll.rotation.z;
    const error = angleToTarget(shownRoll, assistedRoll ?? this.playerRoll);
    this.aligningPassage = assistedRoll !== undefined || Math.abs(error) > 0.003;
    this.santaRoll.rotation.z = this.aligningPassage
      ? shownRoll + MathUtils.damp(0, error, PASSAGE_ROLL_RESPONSE, delta)
      : this.playerRoll;
  }

  /** Déplace le Père Noël avec un ressort. direction : de -1 à 1 sur chaque axe. */
  moveSanta(delta, direction) {
    const { position } = this.santaRoll;
    for (const axis of ["x", "y"]) {
      const target = direction[axis] * MOVE_RANGE[axis];
      this.velocity[axis] +=
        (target - position[axis]) * SPRING.stiffness * delta;
      this.velocity[axis] *= SPRING.damping;
      position[axis] += this.velocity[axis] * delta;
    }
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
      startOffset: this.santaRoll.position.clone(),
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
  }

  updateEnding(delta) {
    if (!this.endShot && !this.depthEnding) this.startEnding();
    if (this.depthEnding) this.depthEnding.update(delta);
    else this.updateSideEnding(delta);
  }

  updateSideEnding(delta) {
    const camera = this.camera.instance;
    const shot = this.endShot;
    if (shot.elapsed >= END_DURATION) {
      const transitionEnd = END_DURATION + END_FADE_DURATION;
      if (shot.elapsed >= transitionEnd) return;
      shot.elapsed = Math.min(shot.elapsed + delta, transitionEnd);
      this.hud?.setEndingFade(
        MathUtils.smoothstep(shot.elapsed, END_DURATION, transitionEnd),
      );
      if (shot.elapsed >= transitionEnd) this.onFinish?.(this.game.result);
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
      this.onSound?.("fallSfx", {
        fadeOut: END_RELEASE_DURATION + END_FADE_DURATION,
      }); // le bruit de la chute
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
    this.santaRoll.position.copy(shot.startOffset).multiplyScalar(1 - framing);
    const key = this.environment.santaFill;
    key.position.lerpVectors(shot.startKeyPosition, shot.keyPosition, framing);
    key.position.z -= cameraDrop;
    key.intensity = shot.startKeyIntensity * MathUtils.lerp(1, 0.55, framing);
    this.updateTunnelLighting();
    this.santa.update(delta * (1 - 0.6 * Math.sin(Math.PI * slow) ** 2));
  }

  /** Distance entre le Père Noël et le mur visible le plus proche. */
  nearestWallDistance() {
    const santaZ = this.santa.root.position.z;
    let nearest = Infinity;
    for (const { mesh } of this.obstacles.walls) {
      if (mesh.visible)
        nearest = Math.min(nearest, Math.abs(mesh.position.z - santaZ));
    }
    return nearest;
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
    this.game.setDebug(this.addDebugFolder(debug, "Game manager"));
    this.hud?.setDebug(this.addDebugFolder(debug, "Interface"));

    this.setEndingDebug(this.addDebugFolder(debug, "Ending"));

    const santa = this.addDebugFolder(debug, "Santa");
    // Échelle, rotation et animation sont pilotées par le jeu : on les lit dans « Passage ».
    this.santa.setDebug(santa, { driven: true });
    const move = debug.addFolder("Déplacement (clavier)", santa);
    move.add(SPRING, "stiffness", 10, 400, 1).name("Vitesse (raideur)");
    move.add(SPRING, "damping", 0.5, 0.99, 0.01).name("Rebond (amortissement)");
    move.add(MOVE_RANGE, "x", 0, 3, 0.05).name("Distance gauche / droite");
    move.add(MOVE_RANGE, "y", 0, 2, 0.05).name("Distance haut / bas");
    this.setPassageDebug(debug.addFolder("Passage", santa));
    this.collectibles.setDebug(this.addDebugFolder(debug, "Collectibles"));
    this.bar.setDebug(this.addDebugFolder(debug, "Barre (Axis)"));

    const walls = this.addDebugFolder(debug, "Chimney", debug.world);
    walls.add(chimney.parallax, "value").name("Parallax");
    walls.add(chimney.wallStains, "value", 0, 0.6, 0.01).name("Wall stains");

    const obstacles = this.addDebugFolder(debug, "Obstacles", debug.world);
    const wallFade = debug.addFolder("Fade out", obstacles);
    const { fadeOut } = this.obstacles;
    wallFade.add(fadeOut, "enabled").name("Enabled");
    wallFade.add(fadeOut, "start", 0, 15, 0.1).name("Start (m)");
    wallFade.add(fadeOut, "end", 0, 15, 0.1).name("End (m)");
    const cross = debug.addFolder("X cross light", obstacles);
    const { yellowColor, blueColor, yellowIntensity, blueIntensity } =
      this.obstacles.crossLights;
    cross.add(yellowIntensity, "value", 0, 3, 0.05).name("Yellow intensity");
    cross.addColor(yellowColor, "value").name("Yellow color");
    cross.add(blueIntensity, "value", 0, 3, 0.05).name("Blue intensity");
    cross.addColor(blueColor, "value").name("Blue color");

    const lights = this.addDebugFolder(debug, "Lights");
    const beams = debug.addFolder("Beams", lights);
    beams.add(environment, "beamAngle", 15, 75, 1).name("Angle (°)");
    beams.add(environment.beam.length, "value", 1, 9, 0.1).name("Length");
    beams.add(environment, "ventFogIntensity", 0, 1, 0.01).name("Glow");
    beams.addColor(environment.beam.color, "value").name("Color");
    const house = debug.addFolder("House lights", lights);
    house.add(environment, "fireIntensity", 0, 250, 1).name("Intensity");
    house.add(environment, "ventDistance", 1, 24, 0.1).name("Range");
    house.add(environment, "ventSpotAngle", 15, 105, 1).name("Spot angle (°)");
    house.add(environment, "ventSoftness", 0, 1, 0.01).name("Softness");
    house.add(environment, "ventDecay", 1, 3, 0.05).name("Falloff");
    house.addColor(environment, "ventColor").name("Color");

    const tunnel = debug.addFolder("Tunnel", lights);
    tunnel.add(environment.ambient, "intensity", 0, 5, 0.01).name("Ambient");
    tunnel.addColor(environment.ambient, "color").name("Ambient color");
    const [nearGlow, deepGlow] = environment.tunnelLights.map(
      ({ light }) => light,
    );
    tunnel.add(nearGlow, "intensity", 0, 160, 1).name("Near glow");
    tunnel.add(deepGlow, "intensity", 0, 160, 1).name("Deep glow");
    tunnel.add(environment.coolFill, "intensity", 0, 120, 1).name("Cool fill");
    const santaLights = debug.addFolder("Santa lights", lights);
    santaLights
      .add(environment.santaFill, "intensity", 0, 160, 1)
      .name("Key intensity");
    santaLights.addColor(environment.santaFill, "color").name("Key color");
    santaLights
      .add(environment.santaRim, "intensity", 0, 120, 1)
      .name("Rim intensity");
    santaLights.addColor(environment.santaRim, "color").name("Rim color");
  }

  setEndingDebug(folder) {
    folder.add(ENDING_SETTINGS, "style", ENDING_STYLES).name("Animation");
    const play = () => {
      if (this.game.status !== "playing") return;
      this.game.cheated = true;
      this.game.finish("time");
    };
    folder.add({ play }, "play").name("Play ending");
    const depth = folder.addFolder("Depth settings").close();
    depth
      .add(ENDING_SETTINGS, "santaAnimation", [...this.santa.actions.keys()])
      .name("Santa animation");
    depth.add(ENDING_SETTINGS, "distance", 5, 50, 1).name("Distance (m)");
    depth
      .add(ENDING_SETTINGS, "easePower", 1, 5, 0.1)
      .name("Ease in-out power");
    depth
      .add(ENDING_SETTINGS, "slowDuration", 0.2, 5, 0.1)
      .name("Slow down (s)");
    depth.add(ENDING_SETTINGS, "duration", 1, 8, 0.1).name("Before black (s)");
    depth
      .add(ENDING_SETTINGS, "fadeDuration", 0.1, 3, 0.1)
      .name("Fade to black (s)");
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
      const playerAngle = this.playerRoll;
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
    this.depthEnding?.destroy();
    this.game.clearListeners();
    this.obstacles?.clearListeners();
    if (this.hud?.onCountdown === this.playCountdown) {
      this.hud.onCountdown = null;
      this.hud.hide();
    }
    this.mouse?.destroy();
    this.bar?.destroy();
    this.keyboard?.destroy();
    this.santa?.destroy();
    this.obstacles?.destroy();
    this.decorations?.destroy();
    this.smoke.destroy();
    this.chimney.destroy();
    super.destroy(debug);
  }
}
