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
const IDLE_ANIMATION = "Fist Pump"; // pose d'attente sur le toit
const TURN_ANIMATION = "turning"; // demi-tour vers la cheminée, joué au clic
const START_ANIMATION = "Jump Into Chimney"; // saut dans la cheminée (joué une fois)
const IDLE_ROTATION_Y = -0.3; // orientation pendant la pose d'attente (radians)
const START_ROTATION_Y = MathUtils.degToRad(-90); // orientation pendant le saut, atteinte pendant le premier fondu
// Repères du saut (visibles seulement en debug) : départ en rouge, arrivée en vert.
const JUMP_MARKERS = {
  start: { color: 0xff2a2a, position: [0.76, 2.34, 0] }, // sommet du saut
  end: { color: 0x2aff4a, position: [-0.14, -0.31, 0] }, // au fond de la cheminée
};
const MARKER_SIZE = 0.12;
// Timings de la séquence « Start anim », en secondes (réglables dans le debug, dossier Santa).
// Les moments du saut sont calés sur l'animation "Jump Into Chimney" (comptés depuis son début) :
// accroupi 0.55-0.8 s, décollage ~0.85 s, sommet ~1.2 s, réception ~1.63 s.
// "turning" ne pivote pas le personnage : il fait deux pas sur place (0.2-0.8 s et 1.15-1.45 s),
// c'est la rotation du groupe qui fait le demi-tour pendant ces pas.
const SEQUENCE = {
  fade: 0.35, // durée de chaque fondu entre deux animations
  rotationStart: 0.1, // début du demi-tour (depuis le clic)
  rotationDuration: 1.35, // durée du demi-tour, le temps des deux pas de "turning"
  jumpAt: 1.45, // lancement de "Jump Into Chimney" (depuis le clic), après le second pas
  takeoff: 0.85, // le Père Noël quitte le toit (depuis le début du saut)
  apex: 1.25, // il passe par le point rouge, sommet du saut
  landing: 1.95, // il atteint le point vert, au fond de la cheminée
  endScale: 0.5, // taille à l'arrivée dans la cheminée (part de SANTA_SCALE)
  scaleStart: 1.2, // début du rétrécissement (depuis le début du saut), quand il retombe
  scaleDuration: 0.75, // durée du rétrécissement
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
    root.rotation.y = IDLE_ROTATION_Y;
    this.santa.update(0);

    roof.updateMatrixWorld(true);
    const pose = new Box3().setFromObject(root, true);
    root.position.y = snowHeightAt(roof, root.position.x, root.position.z) - pose.min.y - 0.045;
    root.rotation.x = 0.1;
    this.santaHome = root.position.clone(); // point de départ, pour rejouer la séquence
    this.sequence = { ...SEQUENCE };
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
   * Séquence d'entrée dans la cheminée, en timeline gsap (voir SEQUENCE) :
   * - demi-tour : "turning" en fondu, le groupe pivote vers START_ROTATION_Y pendant les pas ;
   * - saut : "Jump Into Chimney" en fondu ; le déplacement ne démarre qu'au décollage
   *   de l'animation, pour que les pieds ne glissent pas pendant l'appel ;
   * - vertical : trajectoire en cloche, ralentit en montant vers le point rouge
   *   (power2.out) puis accélère en tombant vers le point vert (power2.in) ;
   * - horizontal : suit la courbe toit -> rouge -> vert sans à-coup, en passant
   *   par le rouge au sommet ;
   * - rétrécissement pendant la chute dans la cheminée.
   * Chaque clic repart de la pose d'attente et relit les réglages et les repères.
   */
  startAnimation() {
    this.timeline?.kill();
    const { santa, sequence: timing } = this;
    const { root } = santa;
    const { start: apexPoint, end: landingPoint } = this.markers;

    // Retour à la pose d'attente.
    santa.play(IDLE_ANIMATION, 0);
    root.position.copy(this.santaHome);
    root.rotation.y = IDLE_ROTATION_Y;
    root.scale.setScalar(SANTA_SCALE);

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
    const landing = jumpAt + Math.max(timing.landing, timing.apex + 0.01);
    const rise = apex - takeoff;
    const fall = landing - apex;

    this.timeline = gsap
      .timeline()
      // Demi-tour
      .call(() => santa.play(TURN_ANIMATION, timing.fade, { once: true }), null, 0)
      .to(
        root.rotation,
        { y: START_ROTATION_Y, duration: timing.rotationDuration, ease: "sine.inOut" },
        timing.rotationStart,
      )
      // Saut
      .call(() => santa.play(START_ANIMATION, timing.fade, { once: true }), null, jumpAt)
      .to(root.position, { y: apexPoint.position.y, duration: rise, ease: "power2.out" }, takeoff)
      .to(root.position, { y: landingPoint.position.y, duration: fall, ease: "power2.in" }, apex)
      .to(
        horizontal,
        { u: 1, duration: rise + fall, ease: apexEase(rise / (rise + fall)), onUpdate: moveHorizontal },
        takeoff,
      )
      // Rétrécissement dans la cheminée
      .to(
        root.scale,
        {
          x: timing.endScale,
          y: timing.endScale,
          z: timing.endScale,
          duration: timing.scaleDuration,
          ease: "power1.in",
        },
        jumpAt + timing.scaleStart,
      );
  }

  setDebug(debug) {
    // Mêmes réglages que dans le jeu : animation, taille, position, rotation...
    const folder = this.addDebugFolder(debug, "Santa");
    folder.add({ start: () => this.startAnimation() }, "start").name("Start anim");
    // Timings de la séquence (secondes), pris en compte au prochain « Start anim ».
    const timing = this.sequence;
    folder.add(timing, "fade", 0, 2, 0.01).name("Fade duration");
    folder.add(timing, "rotationStart", 0, 3, 0.01).name("Turn start");
    folder.add(timing, "rotationDuration", 0.05, 3, 0.01).name("Turn duration");
    folder.add(timing, "jumpAt", 0, 3, 0.01).name("Jump anim at");
    folder.add(timing, "takeoff", 0, 2.17, 0.01).name("Takeoff");
    folder.add(timing, "apex", 0, 3, 0.01).name("Apex (red)");
    folder.add(timing, "landing", 0, 4, 0.01).name("Landing (green)");
    folder.add(timing, "endScale", 0.05, 3, 0.01).name("End scale");
    folder.add(timing, "scaleStart", 0, 3, 0.01).name("Scale start");
    folder.add(timing, "scaleDuration", 0.05, 3, 0.01).name("Scale duration");
    const logTiming = () => console.log("Santa sequence", { ...timing });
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
    shadowFolder.add(shadow.strength, "value", 0, 1, 0.01).name("Strength");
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
        jump.add(marker.position, axis, -4, 4, 0.01).name(`${label} ${axis.toUpperCase()}`);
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
