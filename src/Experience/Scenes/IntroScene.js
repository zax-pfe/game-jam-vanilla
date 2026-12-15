import {
  Box3,
  BoxGeometry,
  CatmullRomCurve3,
  Color,
  DirectionalLight,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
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
const IDLE_ANIMATION = "Fist Pump"; // attente sur le toit, face caméra (le fichier n'a pas de clip "idle")
const TURN_ANIMATION = "turning"; // demi-tour vers la cheminée, joué au clic
const START_ANIMATION = "Jump Into Chimney"; // saut dans la cheminée (joué une fois)
const START_ROTATION_Y = MathUtils.degToRad(-90); // orientation pendant le saut : face à la cheminée (-X)
// Repères du saut (visibles seulement en debug) : départ en rouge, arrivée en vert.
const JUMP_MARKERS = {
  start: { color: 0xff2a2a, position: [0.76, 2.34, 0] }, // sommet du saut
  end: { color: 0x2aff4a, position: [-0.14, -0.31, 0] }, // au fond de la cheminée
};
const MARKER_SIZE = 0.12;
// Séquence « Start anim » : ~2.7 s au total avec les valeurs par défaut (réglables dans le debug).
// Calée sur les animations du Père Noël :
// - "turning" ne pivote pas le personnage, il fait deux pas sur place (0.2-0.8 s et 1.15-1.45 s) :
//   c'est la rotation du groupe qui le tourne vers la cheminée ; on enchaîne après le premier pas ;
// - "Jump Into Chimney" : accroupi 0.55-0.8 s, décollage ~0.85 s, sommet ~1.2 s, réception ~1.63 s.
// Les temps ci-dessous sont à vitesse 1 ; `speed` accélère tout (timeline et animations) d'un bloc.
// Les temps marqués « saut » sont comptés depuis le lancement de "Jump Into Chimney".
//   0.00  fondu attente -> turning          0.95  fondu turning -> saut (jumpAt)
//   0.05-0.95  rotation vers la cheminée     1.80  décollage   2.25  sommet (rouge)
//   2.20 -> arrivée  rétrécissement          arrivée au point vert : calculée (même gravité
//   qu'à la montée), plus tard si le point vert est plus bas ; il est caché à l'arrivée.
const SEQUENCE = {
  speed: 1.2, // accélère toute la séquence (1 : vitesse des animations Blender)
  fade: 0.3, // fondu attente -> turning
  jumpFade: 0.3, // fondu turning -> saut
  rotationStart: 0.05, // début de la rotation vers la cheminée (depuis le clic)
  rotationDuration: 0.9, // durée de la rotation, le temps du premier pas de "turning"
  jumpAt: 0.95, // lancement de "Jump Into Chimney" (depuis le clic), après le premier pas
  takeoff: 0.85, // saut : il quitte le toit
  apex: 1.3, // saut : il passe par le point rouge, sommet de la trajectoire
  stretch: 0.08, // étirement vertical au décollage (0 : aucun)
  endScale: 0.5, // taille finale dans la cheminée (part de SANTA_SCALE)
  scaleStart: 1.25, // saut : début du rétrécissement (il finit à l'arrivée au point vert)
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
    this.santa = new Santa(this.instance, items.get("santaInPlace"), IDLE_ANIMATION);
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
    root.position.y = snowHeightAt(roof, root.position.x, root.position.z) - pose.min.y - 0.045;
    this.santaHome = root.position.clone(); // point de départ, pour rejouer la séquence
    this.sequence = { ...SEQUENCE };
    this.shadowStrength = this.santaShadow.strength.value; // rétablie à chaque relance
    this.addBottles(roof, items.get("bottle")?.scene);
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

  update(delta) {
    this.santa.update(delta);
  }

  /**
   * Entrée dans la cheminée, en timeline gsap (voir SEQUENCE) :
   * - il se tourne vers la cheminée pendant les deux pas de "turning" (sine.inOut) ;
   * - "Jump Into Chimney" démarre juste après ; le déplacement n'attend que le décollage
   *   de l'animation, pour que les pieds ne glissent pas pendant l'appel ;
   * - au décollage, léger étirement vertical qui se relâche jusqu'au sommet ;
   * - vertical en cloche : ralentit en montant vers le point rouge (power2.out),
   *   accélère en tombant vers le point vert (power2.in) ;
   * - horizontal : suit la courbe toit -> rouge -> vert sans à-coup ;
   * - l'ombre sur la neige s'efface quand il s'élève ;
   * - il rétrécit à l'entrée dans la cheminée, puis est caché à la fin.
   * Chaque clic repart de la pose d'attente et relit les réglages et les repères.
   */
  startAnimation() {
    this.timeline?.kill();
    const { santa, sequence: timing, santaShadow: shadow } = this;
    const { root, model } = santa;
    const { start: apexPoint, end: landingPoint } = this.markers;

    // Retour à l'attente, face caméra.
    santa.mixer.timeScale = timing.speed; // animations et timeline à la même vitesse
    santa.play(IDLE_ANIMATION, 0);
    root.visible = true;
    root.position.copy(this.santaHome);
    root.rotation.y = this.idleRotationY;
    root.scale.setScalar(SANTA_SCALE);
    model.scale.setScalar(1);
    shadow.strength.value = this.shadowStrength;

    // Trajet horizontal : courbe lisse qui passe par le point rouge (milieu de la courbe).
    const path = new CatmullRomCurve3(
      [this.santaHome.clone(), apexPoint.position.clone(), landingPoint.position.clone()],
      false,
      "centripetal",
    );
    const point = new Vector3();
    const horizontal = { u: 0 };
    const moveHorizontal = () => {
      path.getPoint(horizontal.u, point);
      root.position.x = point.x;
      root.position.z = point.z;
    };

    const jumpAt = timing.jumpAt;
    const takeoff = jumpAt + timing.takeoff;
    const apex = jumpAt + Math.max(timing.apex, timing.takeoff + 0.01);
    const rise = apex - takeoff;
    // Même gravité à la descente qu'à la montée : la durée de chute dépend de sa hauteur.
    const fall = fallDuration(this.santaHome.y, apexPoint.position.y, landingPoint.position.y, rise);
    const landing = apex + fall;
    const scaleStart = Math.min(jumpAt + timing.scaleStart, landing - 0.05);
    const end = landing;
    // Étirement : allongé en hauteur, un peu affiné, volume à peu près conservé.
    const stretched = { x: 1 - timing.stretch / 2, y: 1 + timing.stretch, z: 1 - timing.stretch / 2 };

    this.timeline = gsap
      .timeline()
      // Il se tourne vers la cheminée.
      .call(() => santa.play(TURN_ANIMATION, timing.fade, { once: true }), null, 0)
      .to(
        root.rotation,
        { y: START_ROTATION_Y, duration: timing.rotationDuration, ease: "sine.inOut" },
        timing.rotationStart,
      )
      // Il saute.
      .call(() => santa.play(START_ANIMATION, timing.jumpFade, { once: true }), null, jumpAt)
      .to(model.scale, { ...stretched, duration: 0.18, ease: "power2.out" }, takeoff - 0.08)
      .to(model.scale, { x: 1, y: 1, z: 1, duration: rise, ease: "sine.inOut" }, takeoff + 0.1)
      .to(shadow.strength, { value: 0, duration: rise, ease: "power1.out" }, takeoff)
      .to(root.position, { y: apexPoint.position.y, duration: rise, ease: "power2.out" }, takeoff)
      .to(root.position, { y: landingPoint.position.y, duration: fall, ease: "power2.in" }, apex)
      .to(
        horizontal,
        { u: 1, duration: rise + fall, ease: apexEase(rise / (rise + fall)), onUpdate: moveHorizontal },
        takeoff,
      )
      // Il rétrécit pour entrer dans la cheminée, puis disparaît.
      .to(
        root.scale,
        {
          x: timing.endScale,
          y: timing.endScale,
          z: timing.endScale,
          duration: landing - scaleStart,
          ease: "power2.inOut",
        },
        scaleStart,
      )
      .call(() => (root.visible = false), null, end)
      .timeScale(timing.speed);
  }

  setDebug(debug) {
    // Mêmes réglages que dans le jeu : animation, taille, position, rotation...
    const folder = this.addDebugFolder(debug, "Santa");
    folder.add({ start: () => this.startAnimation() }, "start").name("Start anim");
    // Timings de la séquence (secondes), pris en compte au prochain « Start anim ».
    const timing = this.sequence;
    folder.add(timing, "speed", 0.25, 3, 0.05).name("Sequence speed");
    folder.add(timing, "fade", 0, 2, 0.01).name("Fade idle → turn");
    folder.add(timing, "jumpFade", 0, 2, 0.01).name("Fade turn → jump");
    folder.add(timing, "rotationStart", 0, 3, 0.01).name("Turn start");
    folder.add(timing, "rotationDuration", 0.05, 3, 0.01).name("Turn duration");
    folder.add(timing, "jumpAt", 0, 3, 0.01).name("Jump anim at");
    folder.add(timing, "takeoff", 0, 2.17, 0.01).name("Takeoff");
    folder.add(timing, "apex", 0, 3, 0.01).name("Apex (red)");
    folder.add(timing, "stretch", 0, 0.3, 0.01).name("Takeoff stretch");
    folder.add(timing, "endScale", 0.05, 3, 0.01).name("End scale");
    folder.add(timing, "scaleStart", 0, 3, 0.01).name("Scale start");
    const logTiming = () => {
      const { start, end } = this.markers;
      const rise = Math.max(timing.apex - timing.takeoff, 0.01);
      const fall = fallDuration(this.santaHome.y, start.position.y, end.position.y, rise);
      const total = timing.jumpAt + timing.takeoff + rise + fall;
      console.log("Santa sequence", { ...timing }, `durée totale : ${(total / timing.speed).toFixed(2)} s`);
    };
    folder.add({ logTiming }, "logTiming").name("Log timings");
    this.santa.setDebug(folder);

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

    const { start, end } = this.markers;
    start.visible = end.visible = true;
    const jump = this.addDebugFolder(debug, "Jump markers");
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
        jump.add(marker.position, axis, -10, 10, 0.01).name(`${label} ${axis.toUpperCase()}`);
      }
    }
    // Pour recopier les valeurs trouvées dans JUMP_MARKERS.
    const log = () =>
      console.log("Jump start", start.position.toArray(), "end", end.position.toArray());
    jump.add({ log }, "log").name("Log positions");
  }

  destroy(debug) {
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
    const geometry = new PlaneGeometry((height * map.image.width) / map.image.height, height);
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
 * Ease gsap pour l'avancée horizontale sur la courbe : atteint 0.5 (le point rouge,
 * milieu de la courbe) à `apexRatio` du saut, avec une vitesse qui varie en douceur
 * (u(s) = a·s + b·s², sans cassure au sommet).
 */
function apexEase(apexRatio) {
  const s = MathUtils.clamp(apexRatio, 0.05, 0.95);
  // u(s) = 0.5 et u(1) = 1 ; |b| <= 1 pour que l'avancée ne recule jamais.
  const b = MathUtils.clamp((0.5 - s) / (s * s - s), -1, 1);
  const a = 1 - b;
  return (t) => a * t + b * t * t;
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
