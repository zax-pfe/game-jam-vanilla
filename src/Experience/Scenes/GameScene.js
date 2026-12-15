import { Group, MathUtils, Vector3 } from "three/webgpu";
import BarController from "../Input/BarController.js";
import MouseController from "../Input/MouseController.js";
import { angleToTarget } from "../Game/passage.js";
import BaseScene from "./BaseScene.js";
import Chimney from "../World/Chimney.js";
import ChimneySmoke from "../World/ChimneySmoke.js";
import Decorations from "../World/Decorations.js";
import Environment from "../World/Environment.js";
import Obstacles from "../World/Obstacle.js";
import Santa from "../World/Santa.js";
import Cookie, { outline as cookieOutline } from "../World/Collectible/Cookie.js";
import CookieBurst, { BURST } from "../World/Collectible/CookieBurst.js";
import { applyCurve } from "../Rendering/WorldCurve.js";
import { applyFade } from "../Rendering/DistanceFade.js";
import KeyboardInput from "../Input/KeyboardInput.js";
import {
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  PLAYER_ROLL_LIMIT,
} from "../Game/config.js";

// distance de déplacement dans la cheminée
const MOVE_RANGE = { x: 2.2, y: 1.1 };
const SPRING = { stiffness: 100, damping: 0.83 }; 
const COOKIE_COUNT = 16;
const COOKIE_LINE_GAP = 1.4; 
const COOKIE_GROUP_GAP = { min: 5, max: 10 }; 

const COOKIE_REACH = { ahead: 1.5, behind: 0.6, xy: 1.2 };
const EAT_SCALE = { amount: 0.18, duration: 0.22 };
const MOUTH = { y: 0.25, z: 0.3 };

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
  }

  async load(items, resources) {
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
    this.cookies = [];
    let z = -5;
    while (this.cookies.length < COOKIE_COUNT) {
      const size = Math.random() < 0.5 ? 1 : 3 + Math.floor(Math.random() * 2);
      let leader = null; // le 1er cookie du groupe choisit la place, les autres le suivent
      for (let i = 0; i < size && this.cookies.length < COOKIE_COUNT; i++) {
        const cookie = new Cookie(this.instance, {
          scene: items.get("cookie").scene.clone(),
        });
        cookie.startZ = z - i * COOKIE_LINE_GAP;
        cookie.leader = leader ?? cookie;
        leader = cookie.leader;
        this.placeCookie(cookie);
        this.cookies.push(cookie);
      }
      const gap = COOKIE_GROUP_GAP.min + Math.random() * (COOKIE_GROUP_GAP.max - COOKIE_GROUP_GAP.min);
      z -= (size - 1) * COOKIE_LINE_GAP + gap;
    }
    this.cookieLoop = -5 - z; 
    this.score = 0; 
    this.cookieBurst = new CookieBurst(this.instance);
    this.eatTime = 1; 
    this.mouth = new Vector3();
    this.obstacles = new Obstacles(
      this.instance,
      this.chimney,
      this.santa,
      this.santa.root.rotation,
      this.camera.instance,
      this.decorations,
    );
    await Promise.all([
      this.chimney.loadMaterial(resources),
      this.obstacles.loadMaterial(resources),
    ]);
    const { vents } = this.environment;
    applyWorldEffects(this.instance, vents);
    // Les décors sont clonés au fil du défilement : on traite aussi les modèles sources.
    for (const model of Object.values(this.decorations.models).flat())
      applyWorldEffects(model, vents);
    if (this.decorations.obstacleGarland)
      applyWorldEffects(this.decorations.obstacleGarland, vents);
    this.obstacles.prepareReveal();
    if (this.canvas) {
      this.mouse = new MouseController(this.canvas, (x, y) => {
        this.setPlayer(
          MathUtils.lerp(PLAYER_ROLL_LIMIT, -PLAYER_ROLL_LIMIT, x),
          y,
        );
      });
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

  update(delta) {
    this.elapsed += delta;
    this.chimney.update(delta);
    const distance = this.chimney.scroll.value;
    this.smoke.update(distance, this.elapsed);
    const grade = this.obstacles.update(
      distance,
      delta,
      this.santaRoll.rotation.z,
    );
    if (grade) this.hud?.showPassage(grade);

    // Déplacement du père noel
    const direction = this.keyboard.getDirection();
    for (const axis of ["x", "y"]) {
      const target = direction[axis] * MOVE_RANGE[axis];
      const position = this.santaRoll.position;

      this.velocity[axis] +=
        (target - position[axis]) * SPRING.stiffness * delta;

      this.velocity[axis] *= SPRING.damping;

      position[axis] += this.velocity[axis] * delta;
    }

    // Placement du cookie
    const loop = this.cookieLoop;
    const santa = this.santaRoll.position;
    const mouth = this.mouth.set(santa.x, santa.y + MOUTH.y, santa.z + MOUTH.z);
    for (const cookie of this.cookies) {
      const previousZ = cookie.home.z;
      let z = cookie.startZ + distance;
      if (z > this.chimney.recycleZ) {
        // passé derrière la caméra
        cookie.startZ -= loop;
        // nouvelle place au hasard
        this.placeCookie(cookie);
        z -= loop;
        cookie.collected = false;
        cookie.reset();
      }
      cookie.home.z = z;
      if (cookie.update(delta, mouth)) {
        this.cookieBurst.emit(mouth, this.santa.root.scale.x);
        this.eatTime = 0;
      }
      if (!cookie.collected && this.touchesSanta(cookie, previousZ))
        this.collect(cookie);
    }
    this.cookieBurst.update(delta, this.chimney.speed);
    this.updateEatScale(delta);

    this.updatePassageCamera();
    this.environment.update(distance, this.elapsed, this.camera.instance);
    this.decorations.update(distance, this.camera.instance);
    this.decorations.updateLights(this.camera.instance);
    this.santa.update(delta);
    this.updatePassageDebug?.();
  }

  /** Le 1er cookie d'un groupe tire une place au hasard ; les suivants se mettent derrière lui. */
  placeCookie(cookie) {
    if (cookie.leader === cookie) cookie.randomize(MOVE_RANGE);
    else cookie.home.copy(cookie.leader.home);
  }

  /** Les joues gonflent : plus large que haut, puis il revient (sur santaRoll, pas sur sa taille de jeu). */
  updateEatScale(delta) {
    if (this.eatTime >= 1) return;
    this.eatTime = Math.min(1, this.eatTime + delta / EAT_SCALE.duration);
    const k = EAT_SCALE.amount * Math.sin(this.eatTime * Math.PI);
    this.santaRoll.scale.set(1 + k, 1 + k * 0.5, 1 + k);
  }

  /** Le cookie est passé à la profondeur du Père Noël (cette image), assez près de lui. */
  touchesSanta(cookie, previousZ) {
    const santa = this.santaRoll.position;
    const z = cookie.home.z;
    const crossed =
      z >= santa.z - COOKIE_REACH.ahead && previousZ <= santa.z + COOKIE_REACH.behind;
    if (!crossed) return false;
    const dx = cookie.root.position.x - santa.x;
    const dy = cookie.root.position.y - santa.y;
    const reach = COOKIE_REACH.xy * this.santa.root.scale.x;
    return Math.hypot(dx, dy) < reach;
  }

  collect(cookie) {
    cookie.collected = true;
    cookie.startEating(); // il file dans la bouche (miettes + joues à l'arrivée)
    this.score += 1;
    this.onCollect?.("cookie");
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

    const walls = this.addDebugFolder(debug, "Chimney");
    walls.add(chimney, "speed", 0, 16, 0.1).name("Fall speed");
    walls.add(chimney.parallax, "value").name("Parallax");

    this.santa.setDebug(this.addDebugFolder(debug, "Santa"));

    // Déplacement aux flèches du clavier (le ressort).
    const moveFolder = this.addDebugFolder(debug, "Déplacement (clavier)");
    moveFolder.add(SPRING, "stiffness", 10, 200, 1).name("Vitesse (raideur)");
    moveFolder.add(SPRING, "damping", 0.5, 0.99, 0.01).name("Rebond (amortissement)");
    moveFolder.add(MOVE_RANGE, "x", 0, 3, 0.05).name("Distance gauche / droite");
    moveFolder.add(MOVE_RANGE, "y", 0, 2, 0.05).name("Distance haut / bas");

    const cookieFolder = this.addDebugFolder(debug, "Cookie : contour");
    cookieFolder.addColor(cookieOutline.color, "value").name("Couleur");
    cookieFolder.add(cookieOutline.width, "value", 0, 0.15, 0.005).name("Épaisseur");
    cookieFolder.add(cookieOutline.glow, "value", 0, 5, 0.1).name("Brillance");
    cookieFolder.add(cookieOutline.pulse, "value", 0, 1, 0.05).name("Clignote");
    cookieFolder.add(COOKIE_REACH, "xy", 0.2, 3, 0.05).name("Ramassage : rayon");
    cookieFolder.add(COOKIE_REACH, "ahead", 0, 5, 0.1).name("Aspiré à (devant)");
    cookieFolder.add(BURST, "count", 0, 40, 1).name("Miettes : nombre");
    cookieFolder.add(BURST, "speed", 0, 6, 0.1).name("Miettes : vitesse");
    cookieFolder.add(BURST, "gravity", 0, 20, 0.5).name("Miettes : gravité");
    cookieFolder.add(BURST, "life", 0.1, 1.5, 0.05).name("Miettes : durée");
    cookieFolder.add(BURST, "size", 0.01, 0.2, 0.005).name("Miettes : taille");
    cookieFolder.add(EAT_SCALE, "amount", 0, 0.5, 0.01).name("Père Noël : grossit de");
    cookieFolder.add(EAT_SCALE, "duration", 0.05, 0.5, 0.01).name("Père Noël : durée (s)");
    this.bar.setDebug(this.addDebugFolder(debug, "Barre (Axis)"));
    this.setPassageDebug(this.addDebugFolder(debug, "Passage"));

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
    this.hud?.clearPassage();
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
