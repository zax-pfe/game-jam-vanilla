import {
  Box3,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  SpotLight,
  Vector3,
} from "three/webgpu";
import { lights } from "three/tsl";
import addChimneyRoof, { CHIMNEY_X } from "../World/ChimneyRoof.js";
import addIntroSnow from "../World/IntroSnow.js";
import Santa from "../World/Santa.js";
import BaseScene from "./BaseScene.js";

const SANTA_X = 2.4;
const SANTA_Z = 0;
const IDLE_ANIMATION = "+ Sitting + Drinking - Seamless Loop";
const INTRO_ANIMATION = "+ Full Intro - Throw Stand Turn Jump";
const SEQUENCE = { speed: 1, fade: 0.4 };
// Repères en secondes dans le clip Throw Stand Turn Jump.
const JUMP_TAKEOFF = 8.97;
const CAMERA_OVER_SHAFT = 9.63;
const DIVE_FADE_START = 10.19;
const DIVE_BLACK = 10.47;
const CAMERA_FOLLOW_HEIGHT = 2.7;
// Gorgée dans « Sitting + Drinking » : la bouteille arrive à la bouche à 9,4 s (et y reste jusqu'à 12,9 s).
const DRINK_AT = 9.45;
// Sons de l'intro, en secondes dans le clip « Full Intro » (mesurés sur les os du Père Noël).
// [moment, son, options, version] : sans version, le son joue à chaque fois.
// Deux versions des voix, tirées au hasard à chaque partie :
//   "courte" = « hop » + « allez allez » en se levant, puis une phrase devant la cheminée ;
//   "longue" = une seule longue phrase, de quand il se lève jusqu'à l'élan du saut.
const LONG_VERSION_CHANCE = 1 / 3;
const INTRO_SOUNDS = [
  [1.0, "bottleSfx"], // il lance la bouteille : le bruit part quand son bras est tendu (1 s)
  [2.4, "getUpHop", null, "courte"], // « hop » : les hanches décollent du toit
  [3.15, "getUp", null, "courte"], // « allez allez », une fois debout (2,4 à 3,9 s)
  [5.65, "introChimney", { ifQuiet: true }, "courte"], // devant la cheminée (~2,8 s), seulement s'il s'est tu
  [2.4, "introLong", null, "longue"], // la longue phrase (5,7 s) : finit à 8,1 s, avant l'élan
  [3.0, "steps"], // pas dans la neige : chaque pied qui se repose
  [4.1, "steps"],
  [4.7, "steps"],
  [5.35, "steps"],
  [JUMP_TAKEOFF - 0.17, "jump"], // « hop » de l'élan (dossier jump/, voice-01 ou 02) : les jambes poussent (8,8 s)
  [JUMP_TAKEOFF, "jumpSfx"], // il quitte le toit
  [JUMP_TAKEOFF + 0.5, "startGame"], // réplique de départ (« Hiya », « Banzai »…)
  [DIVE_FADE_START, "wallSuccessSfx"], // whoosh : il entre dans le conduit
  [DIVE_FADE_START + 0.15, "wind", { fadeIn: 0.8 }], // le vent de la chute démarre et continue dans la partie
];
const CITY_BACKDROP_POSITION = [-0.82, 22, -34];
const SANTA_LIGHT_HEIGHT = new Vector3(0, 0.98, 0);
const SANTA_KEY_OFFSET = new Vector3(-1.05, 0.85, 2.3);
const SANTA_RIM_OFFSET = new Vector3(0.9, 0.65, -1.65);

const BOTTLES = [
  { x: CHIMNEY_X + 0.68, z: 0.38, yaw: -0.43 },
  { x: CHIMNEY_X - 0.6, z: 0.67, yaw: 0.58, roll: Math.PI / 2 },
  { x: 1.98, z: 1.16, yaw: -0.25, roll: -Math.PI / 2 },
];

export default class IntroScene extends BaseScene {
  constructor(_canvas, camera) {
    super("intro");
    this.camera = camera;
    this.cameraPosition = [-0.39, 1.29, 3.8];
    this.cameraTarget = [this.cameraPosition[0], this.cameraPosition[1], 0];
    this.instance.background = new Color(0x0c1a31);

    const ambient = new HemisphereLight(0x8db5df, 0x2b405b, 0.82);
    const moonlight = new DirectionalLight(0x88c8ff, 1.65);
    moonlight.position.set(-3, 5, -8);
    const fill = new DirectionalLight(0x90b5d8, 0.55);
    fill.position.set(4, 2, 6);
    this.santaLightTarget = new Object3D();
    this.santaKey = new SpotLight(0xffe6cf, 23, 5.2, 0.62, 0.88);
    this.santaRim = new SpotLight(0xb6d5ff, 10, 4.6, 0.67, 0.82);
    for (const light of [this.santaKey, this.santaRim]) {
      light.target = this.santaLightTarget;
      light.visible = false;
    }
    this.santaLights = lights([ambient, this.santaKey, this.santaRim]);
    this.instance.add(ambient, moonlight, fill, this.santaLightTarget, this.santaKey, this.santaRim);
    addIntroSnow(this.instance);
  }

  async load(items) {
    const decor = items.get("chimneyDecor")?.scene;
    const roof = addChimneyRoof(this.instance, SANTA_X, SANTA_Z, items, decor);
    this.santaShadow = roof.userData.santaShadow;
    this.addCityBackdrop(items.get("nightCity"));
    this.santa = new Santa(this.instance, items.get("santa"), IDLE_ANIMATION, { cinematic: true });
    if (![IDLE_ANIMATION, INTRO_ANIMATION].every((name) => this.santa.actions.has(name))) {
      throw new Error("Clips d'introduction manquants dans le modèle de Santa.");
    }
    this.santa.update(0);

    roof.updateMatrixWorld(true);
    this.phase = "idle";
    this.sequence = { ...SEQUENCE };
    this.shadowStrength = this.santaShadow.strength.value;
    this.shadowPosition = new Vector3();
    this.seatedHeight = this.santa.rig.position.y;
    this.santa.root.traverse((child) => {
      if (!child.isMesh) return;
      for (const material of [child.material].flat()) {
        if (material.isMeshStandardMaterial) material.lightsNode = this.santaLights;
      }
    });
    this.santa.rig.getWorldPosition(this.shadowPosition);
    this.updateSantaLights(this.shadowPosition);
    this.addBottles(roof, items.get("bottle")?.scene);
    this.addSeat(roof, decor?.getObjectByName("ledge_03_mesh"));
  }

  updateSantaLights(position) {
    const target = this.santaLightTarget.position.copy(position).add(SANTA_LIGHT_HEIGHT);
    this.santaKey.position.copy(target).add(SANTA_KEY_OFFSET);
    this.santaRim.position.copy(target).add(SANTA_RIM_OFFSET);
  }

  addBottles(roof, model) {
    if (!model) return;

    const bounds = new Box3();
    const center = new Vector3();
    for (const { x, z, yaw, roll = 0 } of BOTTLES) {
      const bottle = model.clone(true);
      bottle.scale.setScalar(0.72);
      bottle.rotation.set(0, yaw, roll, "YXZ");
      bounds.setFromObject(bottle, true).getCenter(center);
      const snowInset = 0.023;
      const y = snowHeightAt(roof, x, z) - bounds.min.y - snowInset;
      bottle.position.set(x - center.x, y, z - center.z);
      this.instance.add(bottle);
    }
  }

  addSeat(roof, bricks) {
    this.santa.root.updateMatrixWorld(true);
    const hips = this.santa.model.getObjectByName("mixamorigHips");
    const position = hips.getWorldPosition(new Vector3());
    const ground = snowHeightAt(roof, position.x, position.z);
    const height = Math.max(0.18, position.y - ground - 0.13);
    const seat = new Group();
    seat.name = "Santa's seat";
    if (bricks) {
      seat.add(bricks);
      // La face de pose du décor pointe vers +Z dans le GLB.
      bricks.rotation.x = -Math.PI / 2;
      const bounds = new Box3().setFromObject(bricks, true);
      const base = bounds.getCenter(new Vector3());
      base.y = bounds.min.y;
      bricks.position.sub(base);
      seat.scale.setScalar(height / (bounds.max.y - bounds.min.y));
    } else {
      const material = new MeshStandardMaterial({ color: 0x51332e, roughness: 0.95 });
      const base = new Mesh(new BoxGeometry(0.56, height, 0.5), material);
      base.position.y = height / 2;
      seat.add(base);
    }
    seat.position.set(position.x + 0.07, ground, position.z - 0.1);
    seat.rotation.y = this.santa.rig.rotation.y;
    this.instance.add(seat);
  }

  update(delta) {
    const action = this.phase === "intro" ? this.sequenceAction : this.santa.actions.get(IDLE_ANIMATION);
    const previousTime = action?.time ?? 0;
    this.santa.update(this.phase === "intro" ? delta * this.sequence.speed : delta);
    const time = action?.time ?? 0;
    if (this.phase === "idle" && (previousTime < DRINK_AT || time < previousTime) && time >= DRINK_AT) {
      this.onSound?.("drink", { ifQuiet: true });
    }
    if (action === this.sequenceAction) {
      // Les sons suivent les repères du clip complet (INTRO_SOUNDS, en haut du fichier).
      for (const [at, sound, options, version] of INTRO_SOUNDS) {
        if (version && version !== this.voiceVersion) continue;
        if (previousTime < at && time >= at) this.onSound?.(sound, options ?? undefined);
      }
    }
    if (this.phase === "complete") return;
    const position = this.santa.rig.getWorldPosition(this.shadowPosition);
    this.updateSantaLights(position);
    if (this.phase !== "intro") return;
    const { x, z } = position;
    this.santaShadow.center.value.set(x + this.shadowOffset.x, z + this.shadowOffset.y);
    const lift = this.santa.rig.position.y - this.seatedHeight;
    const strength = this.shadowStrength * (1 - MathUtils.smoothstep(lift, 0.08, 0.7));
    this.santaShadow.strength.value = Math.min(this.santaShadow.strength.value, strength);
    if (this.setDiveFade && this.phase === "intro") this.updateDive(this.sequenceAction.time);
  }

  updateDive(time) {
    if (time < JUMP_TAKEOFF) return;

    const { instance: camera, controls } = this.camera;
    if (!this.dive) {
      this.dive = {
        position: camera.position.clone(),
        rotation: camera.quaternion.clone(),
        controlsEnabled: controls?.enabled,
        followPosition: new Vector3(),
        target: new Vector3(),
        aim: new Matrix4(),
        followRotation: new Quaternion(),
      };
      if (controls) controls.enabled = false;
    }

    const shot = this.dive;
    const { x, y, z } = this.shadowPosition;
    const overhead = MathUtils.smoothstep(time, JUMP_TAKEOFF, CAMERA_OVER_SHAFT);
    const shaftX = MathUtils.lerp(x, CHIMNEY_X, overhead);
    shot.followPosition.set(shaftX, y + CAMERA_FOLLOW_HEIGHT, 0.09);
    camera.position.lerpVectors(shot.position, shot.followPosition, overhead);
    shot.target.set(shaftX, y + 1.15, z);
    shot.followRotation.setFromRotationMatrix(shot.aim.lookAt(camera.position, shot.target, camera.up));
    const aim = MathUtils.smoothstep(time, JUMP_TAKEOFF, JUMP_TAKEOFF + 0.42);
    camera.quaternion.slerpQuaternions(shot.rotation, shot.followRotation, aim);

    this.setDiveFade(MathUtils.smoothstep(time, DIVE_FADE_START, DIVE_BLACK));
    if (time >= DIVE_BLACK) this.finishAnimation();
  }

  releaseDiveCamera(restoreView = false) {
    if (!this.dive) return;

    const { instance: camera, controls } = this.camera;
    if (restoreView) {
      camera.position.copy(this.dive.position);
      camera.quaternion.copy(this.dive.rotation);
    }
    if (controls) controls.enabled = this.dive.controlsEnabled;
    this.dive = null;
  }

  resetAnimation() {
    this.resolveSequence?.(false);
    this.releaseDiveCamera(true);
    this.setDiveFade = null;
    this.phase = "idle";
    this.santa.rig.visible = true;
    this.santa.play(IDLE_ANIMATION, 0, { restart: true });
    this.santa.update(0);
    const { x, z } = this.santa.rig.getWorldPosition(this.shadowPosition);
    this.updateSantaLights(this.shadowPosition);
    this.santaShadow.center.value.set(x + this.shadowOffset.x, z + this.shadowOffset.y);
    this.santaShadow.strength.value = this.shadowStrength;
  }

  finishAnimation() {
    this.phase = "complete";
    this.santa.rig.visible = false;
    this.santaShadow.strength.value = 0;
    this.setDiveFade?.(1);
    this.resolveSequence?.(true);
  }

  /** Fond l'attente assise vers la séquence complète, puis laisse le jeu prendre le relais. */
  startAnimation(setDiveFade) {
    if (this.phase !== "idle") this.resetAnimation();
    const { santa, sequence } = this;
    const { x, z } = santa.rig.getWorldPosition(this.shadowPosition);
    this.shadowOffset = this.santaShadow.center.value.clone();
    this.shadowOffset.x -= x;
    this.shadowOffset.y -= z;
    santa.root.visible = true;
    santa.rig.visible = true;
    this.santaShadow.strength.value = this.shadowStrength;
    this.phase = "intro";
    this.voiceVersion = Math.random() < LONG_VERSION_CHANCE ? "longue" : "courte";
    this.setDiveFade = setDiveFade;

    this.sequenceAction = santa.actions.get(INTRO_ANIMATION);
    return new Promise((resolve) => {
      const finish = (completed) => {
        santa.mixer.removeEventListener("finished", onFinish);
        this.resolveSequence = null;
        resolve(completed);
      };
      const onFinish = (event) => {
        if (event.action === this.sequenceAction) this.finishAnimation();
      };
      this.resolveSequence = finish;
      santa.mixer.addEventListener("finished", onFinish);
      santa.play(INTRO_ANIMATION, sequence.fade, { once: true });
    });
  }

  setDebug(debug) {
    // Mêmes réglages que dans le jeu : animation, taille, position, rotation...
    const folder = this.addDebugFolder(debug, "Santa");
    folder.add({ start: () => this.startAnimation() }, "start").name("Start anim");
    folder.add(this.sequence, "speed", 0.25, 3, 0.05).name("Sequence speed");
    folder.add(this.sequence, "fade", 0, 2, 0.01).name("Fade sitting → intro");
    this.santa.setDebug(folder);

    const lightFolder = this.addDebugFolder(debug, "Santa lighting");
    lightFolder.add(this.santaKey, "intensity", 0, 65, 0.5).name("Warm key");
    lightFolder.add(this.santaRim, "intensity", 0, 45, 0.5).name("Cool rim");
    lightFolder.addColor(this.santaKey, "color").name("Key color");
    lightFolder.addColor(this.santaRim, "color").name("Rim color");

    // Ombre du Père Noël sur la neige.
    const shadow = this.santaShadow;
    const shadowFolder = this.addDebugFolder(debug, "Santa shadow");
    shadowFolder.add(shadow.center.value, "x", -4, 4, 0.01).name("Position X");
    shadowFolder.add(shadow.center.value, "y", -3, 3, 0.01).name("Position Z");
    shadowFolder.add(shadow.inner, "value", 0, 2, 0.01).name("Inner radius");
    shadowFolder.add(shadow.outer, "value", 0.01, 3, 0.01).name("Outer radius");
    shadowFolder.add(shadow.stretch.value, "x", 0.2, 4, 0.01).name("Squash X");
    shadowFolder.add(shadow.stretch.value, "y", 0.2, 4, 0.01).name("Squash Z");
    shadowFolder
      .add(shadow.strength, "value", 0, 1, 0.01)
      .name("Strength")
      .onChange((value) => (this.shadowStrength = value));
    const logShadow = () =>
      console.log("Santa shadow", {
        center: shadow.center.value.toArray(),
        stretch: shadow.stretch.value.toArray(),
        inner: shadow.inner.value,
        outer: shadow.outer.value,
        strength: shadow.strength.value,
      });
    shadowFolder.add({ logShadow }, "logShadow").name("Log values");
  }

  leave(debug) {
    // La caméra est déjà placée pour la scène suivante : on la libère sans la déplacer.
    this.releaseDiveCamera();
    if (this.phase !== "idle") this.resetAnimation();
    super.leave(debug);
  }

  destroy(debug) {
    this.resolveSequence?.(false);
    this.releaseDiveCamera();
    this.santa?.destroy();
    super.destroy(debug);
  }

  /** `map` : texture préchargée (partagée, libérée par Resources), ou null si absente. */
  addCityBackdrop(map) {
    if (!map) {
      console.warn("Panorama de l’intro indisponible.");
      return;
    }
    map.colorSpace = SRGBColorSpace;

    const height = 57;
    const geometry = new PlaneGeometry((height * map.image.width) / map.image.height, height);
    const material = new MeshBasicMaterial({ map, color: 0x8795b7, toneMapped: false });
    const backdrop = new Mesh(geometry, material);
    backdrop.name = "Distant City";
    backdrop.position.set(...CITY_BACKDROP_POSITION);
    this.instance.add(backdrop);
  }
}

function snowHeightAt(roof, x, z) {
  const ray = new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0));
  return ray.intersectObject(roof)[0]?.point.y ?? 0;
}
