import {
  Box3,
  BoxGeometry,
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
import addChimneyRoof, { CHIMNEY_X } from "../World/ChimneyRoof.js";
import addIntroSnow from "../World/IntroSnow.js";
import Santa from "../World/Santa.js";
import BaseScene from "./BaseScene.js";

const SANTA_X = 2.4;
const SANTA_Z = 0;
const SANTA_SCALE = 1.3;
const IDLE_ANIMATION = "Fist Pump"; // pose d'attente sur le toit
const TURN_ANIMATION = "turning"; // demi-tour vers la cheminée, joué au clic
const TURN_PORTION = 0.5; // part de "turning" jouée avant d'enchaîner sur le saut (0 à 1)
const START_ANIMATION = "Jump Into Chimney"; // saut dans la cheminée (joué une fois)
const START_FADE = 0.5; // durée de chaque fondu entre animations, en secondes
const IDLE_ROTATION_Y = -0.3; // orientation pendant la pose d'attente (radians)
const START_ROTATION_Y = MathUtils.degToRad(-90); // orientation pendant le saut, atteinte pendant le fondu
// Repères du saut (visibles seulement en debug) : départ en rouge, arrivée en vert.
const JUMP_MARKERS = {
  start: { color: 0xff2a2a, position: [0.76, 2.34, 0] }, // sommet du saut
  end: { color: 0x2aff4a, position: [-0.14, -0.31, 0] }, // au fond de la cheminée
};
const MARKER_SIZE = 0.12;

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
    this.addCityBackdrop(items.get("nightCity"));
    this.santa = new Santa(this.instance, items.get("santa"), IDLE_ANIMATION);
    const { root } = this.santa;
    root.position.set(SANTA_X, 0, SANTA_Z);
    root.scale.setScalar(SANTA_SCALE);
    root.rotation.y = IDLE_ROTATION_Y;
    this.santa.update(0);

    roof.updateMatrixWorld(true);
    const pose = new Box3().setFromObject(root, true);
    root.position.y = snowHeightAt(roof, root.position.x, root.position.z) - pose.min.y - 0.045;
    root.rotation.x = 0.1;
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
    this.updateTurn(delta);
    this.updateJump();
  }

  /** Enchaîne sur le saut une fois TURN_PORTION de l'animation "turning" jouée. */
  updateJump() {
    if (!this.jumpPending) return;
    const turning = this.santa.actions.get(TURN_ANIMATION);
    if (turning && turning.time < turning.getClip().duration * TURN_PORTION) return;
    this.jumpPending = false;
    this.santa.play(START_ANIMATION, START_FADE, { once: true });
  }

  /** Fait tourner le Père Noël vers START_ROTATION_Y pendant le fondu du saut. */
  updateTurn(delta) {
    if (!this.turn) return;
    this.turn.elapsed += delta;
    const t = Math.min(this.turn.elapsed / START_FADE, 1);
    this.santa.root.rotation.y = MathUtils.lerp(
      this.turn.from,
      START_ROTATION_Y,
      MathUtils.smoothstep(t, 0, 1),
    );
    if (t === 1) this.turn = null;
  }

  /**
   * Pose d'attente -> "turning" (fondu) -> à TURN_PORTION de "turning", saut dans la
   * cheminée (fondu). Le saut est lancé par updateJump().
   */
  startAnimation() {
    // Si la séquence a déjà été lancée, on repart de la pose d'attente pour la rejouer.
    if (this.santa.animation !== IDLE_ANIMATION) {
      this.santa.play(IDLE_ANIMATION, 0);
      this.santa.root.rotation.y = IDLE_ROTATION_Y;
    }
    this.santa.play(TURN_ANIMATION, START_FADE, { once: true });
    this.jumpPending = true;
    this.turn = { from: this.santa.root.rotation.y, elapsed: 0 };
  }

  setDebug(debug) {
    // Mêmes réglages que dans le jeu : animation, taille, position, rotation...
    const folder = this.addDebugFolder(debug, "Santa");
    folder.add({ start: () => this.startAnimation() }, "start").name("Start anim");
    this.santa.setDebug(folder);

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
