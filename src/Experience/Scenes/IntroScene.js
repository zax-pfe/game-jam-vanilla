import {
  Box3,
  BoxGeometry,
  Color,
  DirectionalLight,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  PointLight,
  Quaternion,
  Raycaster,
  SRGBColorSpace,
  Vector3,
} from "three/webgpu";
import gsap from "gsap";
import addChimneyRoof, { CHIMNEY_X } from "../World/ChimneyRoof.js";
import addIntroSnow from "../World/IntroSnow.js";
import Santa from "../World/Santa.js";
import BaseScene from "./BaseScene.js";

const SANTA_X = 2.4;
const SANTA_Z = 0;
const SANTA_SCALE = 1.35; // taille sur le toit, avant le saut
const IDLE_ANIMATION = "Intro Sitting Drinking";
const STAND_ANIMATION = "Intro Stand Up";
const TURN_ANIMATION = "Intro Drunk Turn Step";
const START_ANIMATION = "Intro Jump Into Chimney";
const JUMP_X = 1.2;
const START_ROTATION_Y = MathUtils.degToRad(-90); // orientation pendant le saut : face à la cheminée (-X)
// Repères du saut (visibles seulement en debug) : départ en rouge, arrivée en vert.
const JUMP_MARKERS = {
  start: { color: 0xff2a2a, position: [CHIMNEY_X, 2.34, 0] }, // sommet du saut
  end: { color: 0x2aff4a, position: [CHIMNEY_X, -1.35, 0] }, // entièrement sous l'ouverture
};
const MARKER_SIZE = 0.12;
// Les quatre clips restent séparés dans Blender. La scène gère les déplacements,
// la direction de la cheminée et l'effet magique, avec une seule horloge pour le tout.
const SEQUENCE = {
  speed: 1,
  fade: 0.25, // attente assise -> lever
  standOverlap: 0.16, // fondu lever -> pas ivres
  jumpFade: 0.18,
  rotationStart: 0.08, // depuis le début des pas
  rotationDuration: 1,
  stepStart: 0.35,
  takeoff: 0.8, // saut : il quitte le toit
  apex: 1.3, // saut : il passe par le point rouge, sommet de la trajectoire
  endWidth: 0.28, // largeur et profondeur finales ; la hauteur reste inchangée
  scaleStart: 0.95, // saut : début de l'amincissement avant la descente
  // Sons (secondes depuis Start), calés sur les clips :
  drinkAt: 1.7, // glouglou : la main arrive à la bouche à 1,65 s de « Intro Sitting Drinking »
  startVoiceDelay: 0.5, // la réplique de départ (start/) 0,5 s après le bruit du saut
  hopAt: 0.68, // « hop » : les hanches commencent à monter dans « Intro Stand Up » (0,71 s)
  getUpAt: 1.45, // réplique « get up », juste après le « hop »
  bottleFall: 0.35, // la bouteille touche la neige 0,35 s après avoir quitté sa main
  // Pas dans la neige : le 1er quand il finit de se lever, puis un tous les 0,4 s pendant qu'il avance vers la cheminée
  steps: [1.62, 2.05, 2.45, 2.85],
  enterChimney: -0.15, // whoosh : un peu avant de disparaître dans le conduit
  windFade: 0.8, // le vent de la chute monte dès l'entrée dans la cheminée (secondes)
};

const BOTTLES = [
  { x: CHIMNEY_X + 0.68, z: 0.38, yaw: -0.43 },
  { x: CHIMNEY_X - 0.6, z: 0.67, yaw: 0.58, roll: Math.PI / 2 },
  { x: 1.98, z: 1.16, yaw: -0.25, roll: -Math.PI / 2 },
];

export default class IntroScene extends BaseScene {
  constructor() {
    super("intro");
    this.cameraPosition = [-0.82, 1.25, 4.35];
    this.cameraTarget = [this.cameraPosition[0], this.cameraPosition[1], 0];
    this.instance.background = new Color(0x102848);

    const ambient = new HemisphereLight(0x8db5df, 0x2b405b, 1.05);
    const moonlight = new DirectionalLight(0x88c8ff, 3.8);
    moonlight.position.set(-3, 5, -8);
    const fill = new DirectionalLight(0x90b5d8, 0.9);
    fill.position.set(4, 2, 6);
    const santaFill = new PointLight(0xffe6d6, 14, 5);
    santaFill.position.set(SANTA_X + 0.6, 1.75, SANTA_Z + 2.2);
    this.instance.add(ambient, moonlight, fill, santaFill);
    addIntroSnow(this.instance);
  }

  async load(items) {
    const roof = addChimneyRoof(this.instance, SANTA_X, SANTA_Z, items);
    this.santaShadow = roof.userData.santaShadow;
    this.addCityBackdrop(items.get("nightCity"));
    const asset = items.get("santa");
    const intro = items.get("santaIntro");
    this.santa = new Santa(
      this.instance,
      { ...asset, animations: [...asset.animations, ...intro.animations] },
      IDLE_ANIMATION,
    );
    const { root } = this.santa;
    root.position.set(SANTA_X, 0, SANTA_Z);
    root.scale.setScalar(SANTA_SCALE);
    // Face caméra : le modèle regarde +Z, on l'oriente vers la position de la caméra de l'intro.
    const [cameraX, , cameraZ] = this.cameraPosition;
    this.idleRotationY = Math.atan2(cameraX - SANTA_X, cameraZ - SANTA_Z);
    root.rotation.y = this.idleRotationY;
    this.santa.update(0);

    roof.updateMatrixWorld(true);
    const pose = new Box3().setFromObject(root, true);
    root.position.y =
      snowHeightAt(roof, root.position.x, root.position.z) - pose.min.y - 0.045;
    this.santaHome = root.position.clone(); // point de départ, pour rejouer la séquence
    this.roof = roof;
    this.phase = "idle";
    this.sequence = { ...SEQUENCE };
    this.shadowStrength = this.santaShadow.strength.value; // rétablie à chaque relance
    this.addBottles(roof, items.get("bottle")?.scene);
    this.addSeat(roof);
    this.addHandBottle(items.get("bottle")?.scene);
    this.addJumpMarkers();
  }

  /** Deux blocs repères (départ rouge, arrivée verte) pour placer le saut dans la cheminée. */
  addJumpMarkers() {
    const geometry = new BoxGeometry(MARKER_SIZE, MARKER_SIZE, MARKER_SIZE);
    this.markers = {};
    for (const [name, { color, position }] of Object.entries(JUMP_MARKERS)) {
      const marker = new Mesh(geometry, new MeshBasicMaterial({ color }));
      marker.name = `Jump ${name}`;
      marker.position.set(...position);
      marker.visible = false; // affichés par setDebug
      this.markers[name] = marker;
      this.instance.add(marker);
    }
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

  addSeat(roof) {
    this.santa.root.updateMatrixWorld(true);
    const hips = this.santa.model.getObjectByName("mixamorigHips");
    const position = hips.getWorldPosition(new Vector3());
    const ground = snowHeightAt(roof, position.x, position.z);
    const height = Math.max(0.18, position.y - ground - 0.13);
    const wood = new MeshStandardMaterial({ color: 0x412c24, roughness: 0.95 });
    const crate = new Mesh(new BoxGeometry(0.56, height, 0.5), wood);
    crate.name = "Santa's seat";
    crate.position.set(
      position.x + 0.07,
      ground + height / 2,
      position.z - 0.1,
    );
    crate.rotation.y = this.idleRotationY;
    this.instance.add(crate);
    const snow = new Mesh(
      new BoxGeometry(0.58, 0.035, 0.52),
      new MeshStandardMaterial({ color: 0xd8e5ee, roughness: 1 }),
    );
    snow.position.y = height / 2;
    crate.add(snow);
  }

  addHandBottle(bottle) {
    if (!bottle) return;
    const hand = this.santa.model.getObjectByName("mixamorigRightHand");
    if (!hand) return;
    bottle.scale.setScalar(0.62);
    const center = new Box3()
      .setFromObject(bottle, true)
      .getCenter(new Vector3());
    bottle.position.sub(center);
    // Un groupe au niveau de la main : le modèle de bouteille est centré autour de la prise.
    const grip = new Group();
    grip.name = "Drinking bottle";
    grip.add(bottle);
    hand.add(grip);
    grip.position.set(0, 0.09, 0);
    this.santa.root.updateMatrixWorld(true);
    grip.quaternion.copy(hand.getWorldQuaternion(new Quaternion()).invert());
    this.handBottle = grip;
    this.bottleHand = hand;
    this.bottleHome = {
      position: grip.position.clone(),
      quaternion: grip.quaternion.clone(),
    };
    this.bottleGroundY =
      snowHeightAt(this.roof, this.santaHome.x, this.santaHome.z) + 0.06;
  }

  update(delta) {
    // La timeline et le squelette avancent du même pas, même quand le rendu ralentit.
    const step =
      delta *
      (this.timeline && this.phase !== "complete" ? this.sequence.speed : 1);
    if (this.timeline && this.phase !== "complete") {
      this.timeline.time(
        Math.min(this.timeline.duration(), this.timeline.time() + step),
      );
      this.santaShadow.center.value.set(
        this.santa.root.position.x + 0.1,
        this.santa.root.position.z + 0.39,
      );
    }
    this.santa.update(step);
    this.updateDrink();
  }

  /** En attendant Start : glouglou à chaque gorgée (le clip tourne en boucle). */
  updateDrink() {
    if (this.phase !== "idle") return;
    const time = this.santa.actions.get(IDLE_ANIMATION).time;
    const last = this.lastIdleTime ?? time;
    const looped = time < last; // le clip est reparti du début
    if ((last < this.sequence.drinkAt || looped) && time >= this.sequence.drinkAt) {
      this.onSound?.("drink", { ifQuiet: true }); // pas si le Père Noël parle déjà
    }
    this.lastIdleTime = time;
  }

  /** Assis -> lever -> pas ivres vers la cheminée -> saut et amincissement magique. */
  startAnimation() {
    this.resolveSequence?.(false);
    this.timeline?.kill();
    const { santa, sequence: timing, santaShadow: shadow } = this;
    const { root, model } = santa;
    const { start: apexPoint, end: landingPoint } = this.markers;
    if (this.phase !== "idle") santa.play(IDLE_ANIMATION, 0, { restart: true });
    root.visible = true;
    root.position.copy(this.santaHome);
    root.rotation.y = this.idleRotationY;
    root.scale.setScalar(SANTA_SCALE);
    model.scale.setScalar(1);
    santa.mixer.timeScale = 1;
    shadow.strength.value = this.shadowStrength;
    if (this.handBottle) {
      this.bottleHand.add(this.handBottle);
      this.handBottle.position.copy(this.bottleHome.position);
      this.handBottle.quaternion.copy(this.bottleHome.quaternion);
      this.handBottle.scale.setScalar(1);
    }

    const turnAt =
      santa.actions.get(STAND_ANIMATION).getClip().duration -
      timing.standOverlap;
    const jumpAt =
      turnAt +
      santa.actions.get(TURN_ANIMATION).getClip().duration -
      timing.jumpFade;
    const takeoff = jumpAt + timing.takeoff;
    const apex = jumpAt + Math.max(timing.apex, timing.takeoff + 0.01);
    const rise = apex - takeoff;
    const fall = fallDuration(
      this.santaHome.y,
      apexPoint.position.y,
      landingPoint.position.y,
      rise,
    );
    const landing = apex + fall;
    const scaleStart = MathUtils.clamp(
      jumpAt + timing.scaleStart,
      takeoff,
      apex - 0.01,
    );
    const completed = new Promise(
      (resolve) => (this.resolveSequence = resolve),
    );
    this.phase = "standing";
    santa.play(STAND_ANIMATION, timing.fade, { once: true, restart: true });

    this.timeline = gsap.timeline({
      paused: true,
      onComplete: () => {
        root.visible = false;
        this.phase = "complete";
        this.resolveSequence?.(true);
        this.resolveSequence = null;
      },
    });
    this.timeline
      .call(
        () => {
          this.phase = "turning";
          santa.play(TURN_ANIMATION, timing.standOverlap, {
            once: true,
            restart: true,
          });
          if (this.handBottle) this.instance.attach(this.handBottle);
        },
        null,
        turnAt,
      )
      .to(
        root.rotation,
        {
          y: START_ROTATION_Y,
          duration: timing.rotationDuration,
          ease: "sine.inOut",
        },
        turnAt + timing.rotationStart,
      )
      .to(
        root.position,
        {
          x: JUMP_X,
          duration: Math.max(0.1, jumpAt - turnAt - timing.stepStart),
          ease: "none",
        },
        turnAt + timing.stepStart,
      )
      .call(
        () => {
          this.phase = "jumping";
          santa.play(START_ANIMATION, timing.jumpFade, {
            once: true,
            restart: true,
          });
        },
        null,
        jumpAt,
      );

    // Sons de l'intro, calés sur la timeline (onSound : voir Experience.js)
    for (const at of timing.steps) this.timeline.call(() => this.onSound?.("steps"), null, at);
    this.timeline
      .call(() => this.onSound?.("getUpHop"), null, timing.hopAt)
      .call(() => this.onSound?.("getUp"), null, timing.getUpAt)
      .call(() => this.onSound?.("bottleSfx"), null, turnAt + timing.bottleFall)
      .call(() => this.onSound?.("wallSuccessSfx"), null, landing + timing.enterChimney)
      .call(() => this.onSound?.("wind", { fadeIn: timing.windFade }), null, landing)
      // Le saut : le bruit, puis la réplique de départ (start/ : « Hiya », « Banzai »…)
      .call(() => this.onSound?.("jumpSfx"), null, takeoff)
      .call(() => this.onSound?.("startGame"), null, takeoff + timing.startVoiceDelay)
      .to(
        shadow.strength,
        { value: 0, duration: rise, ease: "power1.out" },
        takeoff,
      )
      .to(
        root.position,
        {
          x: apexPoint.position.x,
          z: apexPoint.position.z,
          duration: rise,
          ease: "sine.inOut",
        },
        takeoff,
      )
      .to(
        root.position,
        { y: apexPoint.position.y, duration: rise, ease: "power2.out" },
        takeoff,
      )
      .to(
        root.position,
        {
          x: landingPoint.position.x,
          y: landingPoint.position.y,
          z: landingPoint.position.z,
          duration: fall,
          ease: "power2.in",
        },
        apex,
      )
      // Seuls X et Z changent : il garde toute sa hauteur en entrant dans le conduit.
      .to(
        root.scale,
        {
          x: SANTA_SCALE * timing.endWidth,
          z: SANTA_SCALE * timing.endWidth,
          duration: apex - scaleStart,
          ease: "power2.inOut",
        },
        scaleStart,
      );
    if (this.handBottle) {
      this.timeline
        .to(
          this.handBottle.position,
          { y: this.bottleGroundY, duration: 0.35, ease: "power2.in" },
          turnAt,
        )
        .to(
          this.handBottle.rotation,
          { x: Math.PI / 2, z: -0.3, duration: 0.35 },
          turnAt,
        );
    }
    return completed;
  }

  setDebug(debug) {
    // Mêmes réglages que dans le jeu : animation, taille, position, rotation...
    const folder = this.addDebugFolder(debug, "Santa");
    folder
      .add({ start: () => this.startAnimation() }, "start")
      .name("Start anim");
    // Timings de la séquence (secondes), pris en compte au prochain « Start anim ».
    const timing = this.sequence;
    const sequence = debug.addFolder("Sequence", folder);
    sequence.add(timing, "speed", 0.25, 3, 0.05).name("Sequence speed");
    sequence.add(timing, "fade", 0, 2, 0.01).name("Fade sitting → stand");
    sequence.add(timing, "standOverlap", 0, 0.8, 0.01).name("Fade stand → steps");
    sequence.add(timing, "jumpFade", 0, 2, 0.01).name("Fade turn → jump");
    sequence.add(timing, "rotationStart", 0, 3, 0.01).name("Turn start");
    sequence.add(timing, "rotationDuration", 0.05, 3, 0.01).name("Turn duration");
    sequence.add(timing, "stepStart", 0, 1, 0.01).name("Step start");
    sequence.add(timing, "takeoff", 0, 2.17, 0.01).name("Takeoff");
    sequence.add(timing, "apex", 0, 3, 0.01).name("Apex (red)");
    sequence.add(timing, "endWidth", 0.1, 1, 0.01).name("Chimney width (height kept)");
    sequence.add(timing, "scaleStart", 0, 3, 0.01).name("Scale start");
    const logTiming = () => {
      const { start, end } = this.markers;
      const rise = Math.max(timing.apex - timing.takeoff, 0.01);
      const fall = fallDuration(
        this.santaHome.y,
        start.position.y,
        end.position.y,
        rise,
      );
      const stand =
        this.santa.actions.get(STAND_ANIMATION).getClip().duration -
        timing.standOverlap;
      const turn =
        this.santa.actions.get(TURN_ANIMATION).getClip().duration -
        timing.jumpFade;
      const total = stand + turn + timing.takeoff + rise + fall;
      console.log(
        "Santa sequence",
        { ...timing },
        `durée totale : ${(total / timing.speed).toFixed(2)} s`,
      );
    };
    sequence.add({ logTiming }, "logTiming").name("Log timings");
    this.santa.setDebug(folder);

    // Ombre du Père Noël sur la neige.
    const shadow = this.santaShadow;
    const shadowFolder = debug.addFolder("Shadow", folder);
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

    const { start, end } = this.markers;
    start.visible = end.visible = true;
    const jump = debug.addFolder("Jump markers", folder);
    const visibility = {
      get visible() {
        return start.visible;
      },
      set visible(value) {
        start.visible = end.visible = value;
      },
    };
    jump.add(visibility, "visible").name("Visible");
    for (const [label, marker] of [
      ["Start (red)", start],
      ["End (green)", end],
    ]) {
      for (const axis of ["x", "y", "z"]) {
        jump
          .add(marker.position, axis, -10, 10, 0.01)
          .name(`${label} ${axis.toUpperCase()}`);
      }
    }
    // Pour recopier les valeurs trouvées dans JUMP_MARKERS.
    const log = () =>
      console.log(
        "Jump start",
        start.position.toArray(),
        "end",
        end.position.toArray(),
      );
    jump.add({ log }, "log").name("Log positions");
  }

  destroy(debug) {
    this.resolveSequence?.(false);
    this.resolveSequence = null;
    this.timeline?.kill();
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
    const geometry = new PlaneGeometry(
      (height * map.image.width) / map.image.height,
      height,
    );
    const material = new MeshBasicMaterial({ map, toneMapped: false });
    const backdrop = new Mesh(geometry, material);
    backdrop.name = "Distant City";
    backdrop.position.set(this.cameraPosition[0], 22, -34);
    this.instance.add(backdrop);
  }
}

function snowHeightAt(roof, x, z) {
  const ray = new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0));
  return ray.intersectObject(roof)[0]?.point.y ?? 0;
}

/**
 * Durée de la chute du sommet au point d'arrivée, avec la même gravité qu'à la montée
 * (montée de `rise` secondes du toit au sommet) : t = rise · √(hauteur de chute / hauteur de montée).
 */
function fallDuration(startY, apexY, landingY, rise) {
  const up = Math.max(apexY - startY, 0.05);
  const down = Math.max(apexY - landingY, 0.05);
  return rise * Math.sqrt(down / up);
}
