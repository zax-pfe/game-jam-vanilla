import {
  CanvasTexture,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  EquirectangularReflectionMapping,
  FloatType,
  Group,
  HalfFloatType,
  LinearFilter,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  RenderTarget,
  RepeatWrapping,
  Scene,
  SphereGeometry,
  SRGBColorSpace,
  TorusGeometry,
} from "three/webgpu";
import { If, all, mix, step, texture, vec2 } from "three/tsl";
import { disposeAssets } from "../../Assets/disposeAssets.js";
import { UI_COLORS } from "../colors.js";
import { ROW_SLIDE } from "./MenuLabel.js";

// Deux lignes : la poignée qui tourne et celle qui coulisse, puis le joystick.
const ROWS = 2;
const WIDTH = 1400;
const ROW_PIXELS = 350;
export const DIAGRAM_ASPECT = WIDTH / ROW_PIXELS; // d'une seule ligne
const CANDY_RED = "#b3101f";

// La poignée est modelée debout, le long de Y, boule en haut.
const HANDLE_CENTER_Y = 3.94;
const TILT = { x: 0.3, y: -0.62, z: 0.1 }; // de trois quarts, pour voir les flèches en faire le tour
const ROW_HEIGHT = 7; // hauteur d'une ligne, dans les unités du modèle
const VIEW_WIDTH = ROW_HEIGHT * DIAGRAM_ASPECT;
const TURN_X = 4.6 - VIEW_WIDTH / 2; // centres des deux schémas
const SLIDE_X = VIEW_WIDTH / 2 - 8.6;
const SPLIT = 9 / VIEW_WIDTH; // limite entre les deux, en part de la largeur
const CAMERA_FOV = 10; // presque sans perspective : tous les schémas se voient sous le même angle

const ARROW_TUBE = 0.23;
const STRIPES = 11; // sur la flèche courbe
const HEAD_LENGTH = 1.15;
const HEAD_RADIUS = 0.62;
const TURN_ARROW_HEIGHT = 2.5; // place de la flèche le long de la poignée
const TURN_ARROW_RADIUS = 2.15;
const TURN_ARROW_ARC = 4.2; // longueur de la flèche, en radians
const SLIDE_ARROW_GAP = 0.6; // écart entre la poignée et la flèche droite
const SLIDE_ARROW_LENGTH = 1.5; // sans la pointe

// Un mouvement dans un sens, une pause, puis le même dans l'autre.
const TURN_SECONDS = 4;
const TURN_ANGLE = Math.PI * 2;
const SLIDE_SECONDS = 2.6;
const SLIDE_DISTANCE = 2;
const PAUSE_SECONDS = 0.5;
const ARROW_FADE_SECONDS = 0.35;

// Joystick : poussé dans chaque direction, puis un tour complet.
const STICK_SCALE = 60; // le modèle est en mètres
const STICK_PIVOT = 0.0045; // dessus du socle, dans le modèle
const STICK_VIEW = 0.6; // vu d'un peu au-dessus
const STICK_TILT = 0.48; // inclinaison maximale, en radians
const STICK_DIRECTIONS = [[1, 0], [-1, 0], [0, 1], [0, -1]]; // droite, gauche, haut, bas
const STICK_MOVE_SECONDS = 0.5;
const STICK_PUSH_SECONDS = 1.4; // aller, maintien et retour
const STICK_CIRCLE_SECONDS = 4.2;

const STILL_TIME = 1.2; // moment affiché en mouvement réduit : toutes les flèches sont visibles

/** Schémas 3D de l'écran des contrôles : la poignée (tourner, pousser et tirer) et le joystick. Dessinés dans une texture. */
export default class MenuDiagrams {
  constructor() {
    this.target = new RenderTarget(WIDTH, ROW_PIXELS * ROWS, { type: HalfFloatType, samples: 4 });
    this.target.texture.name = "Menu diagrams";
    this.scene = new Scene();
    this.scene.environment = createEnvironment();
    this.scene.environmentIntensity = 0.42;
    const distance = ROW_HEIGHT * ROWS / 2 / Math.tan(MathUtils.degToRad(CAMERA_FOV / 2));
    this.camera = new PerspectiveCamera(CAMERA_FOV, DIAGRAM_ASPECT / ROWS, 1, distance * 2);
    this.camera.position.z = distance;
    this.clearColor = new Color();
    this.time = 0;

    const key = new DirectionalLight("#fff0d2", 1.1);
    key.position.set(-3, 6, 7);
    const rim = new DirectionalLight("#8fb8ff", 1.2);
    rim.position.set(5, -2, -4);
    this.scene.add(key, rim);

    this.stripes = createStripes();
    this.bodyMaterial = new MeshStandardMaterial({ map: this.stripes, roughness: 0.35 });
    this.headMaterial = new MeshStandardMaterial({ color: CANDY_RED, roughness: 0.35 });
    this.head = new ConeGeometry(HEAD_RADIUS, HEAD_LENGTH, 20);
    this.cap = new SphereGeometry(ARROW_TUBE, 12, 8);
    this.turn = this.createDiagram(TURN_X);
    this.slide = this.createDiagram(SLIDE_X);
    this.turn.arrows = [1, -1].map((direction) => this.createTurnArrow(direction));
    this.slide.arrows = [1, -1].map((direction) => this.createSlideArrows(direction));
    this.createStick();
    this.setTime(STILL_TIME); // flèches visibles, pour les compiler au préchauffage
  }

  load(items) {
    for (const diagram of [this.turn, this.slide]) {
      diagram.handle = items.get("controllerHandle").scene;
      // Le fichier garde la pose de la scène Blender : la remettre droite et centrée.
      const model = diagram.handle.children[0];
      model.position.set(0, -HANDLE_CENTER_Y, 0);
      model.rotation.set(0, 0, 0);
      diagram.pivot.add(diagram.handle);
    }

    // Le joystick est d'un seul tenant : séparer le manche du socle pour l'incliner seul.
    let model;
    items.get("joystick").scene.traverse((child) => { if (child.isMesh) model = child; });
    const [base, stick] = splitGeometry(model.geometry, STICK_PIVOT * 1.5);
    stick.translate(0, -STICK_PIVOT, 0);
    for (const [group, geometry] of [[this.stickBase, base], [this.stick, stick]]) {
      const mesh = new Mesh(geometry, model.material);
      mesh.scale.setScalar(STICK_SCALE);
      group.add(mesh);
    }
  }

  createDiagram(x) {
    // Dans `pivot`, l'axe Y est celui de la poignée.
    const pivot = new Group();
    pivot.rotation.z = -Math.PI / 2;
    const tilt = new Group();
    tilt.position.set(x, ROW_HEIGHT / 2, 0);
    tilt.rotation.set(TILT.x, TILT.y, TILT.z);
    tilt.add(pivot);
    this.scene.add(tilt);
    return { pivot };
  }

  /** Une longue flèche en sucre d'orge qui s'enroule autour de la poignée. direction : 1 ou -1. */
  createTurnArrow(direction) {
    const group = new Group();
    group.position.y = TURN_ARROW_HEIGHT - HANDLE_CENTER_Y;
    this.turnBody ??= new TorusGeometry(TURN_ARROW_RADIUS, ARROW_TUBE, 12, 64, TURN_ARROW_ARC);
    const arrow = new Group();
    const tip = new Mesh(this.head, this.headMaterial);
    tip.position.set(Math.cos(TURN_ARROW_ARC) * TURN_ARROW_RADIUS, Math.sin(TURN_ARROW_ARC) * TURN_ARROW_RADIUS, 0);
    // Suivre la courbe : le cône avance de la moitié de sa longueur sur la tangente.
    tip.rotation.z = TURN_ARROW_ARC + HEAD_LENGTH / 2 / TURN_ARROW_RADIUS;
    tip.translateY(HEAD_LENGTH / 2);
    const end = new Mesh(this.cap, this.headMaterial); // bout arrondi
    end.position.x = TURN_ARROW_RADIUS;
    arrow.add(new Mesh(this.turnBody, this.bodyMaterial), tip, end);
    group.add(arrow);
    // Couché autour de l'axe Y ; l'autre face du cercle donne l'autre sens.
    group.rotation.x = -direction * Math.PI / 2;
    this.turn.pivot.add(group);
    return group;
  }

  /** Une flèche droite dans l'axe de la poignée, du côté où elle va. direction : 1 vers la boule, -1 vers le bout. */
  createSlideArrows(direction) {
    const group = new Group();
    this.slideBody ??= createStraightBody();
    const arrow = new Group();
    const tip = new Mesh(this.head, this.headMaterial);
    tip.position.y = (SLIDE_ARROW_LENGTH + HEAD_LENGTH) / 2;
    const end = new Mesh(this.cap, this.headMaterial);
    end.position.y = -SLIDE_ARROW_LENGTH / 2;
    arrow.add(new Mesh(this.slideBody, this.bodyMaterial), tip, end);
    arrow.position.y = direction * (HANDLE_CENTER_Y + SLIDE_ARROW_GAP + SLIDE_ARROW_LENGTH / 2);
    if (direction < 0) arrow.rotation.z = Math.PI;
    group.add(arrow);
    this.slide.pivot.add(group);
    return group;
  }

  /** Place du joystick, entourée de quatre flèches. Le modèle arrive dans `load`. */
  createStick() {
    const root = new Group();
    root.position.set(TURN_X, -ROW_HEIGHT / 2 - 1.1, 0);
    root.rotation.x = STICK_VIEW;
    this.scene.add(root);

    this.stickBase = new Group();
    this.stick = new Group(); // pivote au niveau du socle
    this.stick.position.y = STICK_PIVOT * STICK_SCALE;
    root.add(this.stickBase, this.stick);

    this.stickArrows = STICK_DIRECTIONS.map(([x, y]) => {
      const arrow = new Mesh(this.head, this.headMaterial);
      arrow.position.set(x * 2.95, 0, -y * 2.95);
      // La pointe, modelée vers +Y, se couche vers l'extérieur.
      arrow.rotation.set(-y * Math.PI / 2, 0, -x * Math.PI / 2);
      root.add(arrow);
      return arrow;
    });
  }

  setTime(time) {
    const turn = getSwing(time, TURN_SECONDS);
    const angle = turn.progress * TURN_ANGLE;
    if (this.turn.handle) this.turn.handle.rotation.y = turn.reverse ? -angle : angle;
    showArrows(this.turn.arrows, turn);
    for (const group of this.turn.arrows) group.children[0].rotation.z = angle;

    const slide = getSwing(time, SLIDE_SECONDS);
    const offset = (slide.reverse ? 0.5 - slide.progress : slide.progress - 0.5) * SLIDE_DISTANCE;
    if (this.slide.handle) this.slide.handle.position.y = offset;
    showArrows(this.slide.arrows, slide);
    for (const group of this.slide.arrows) group.position.y = offset;

    const [x, y] = getStickPosition(time);
    this.stick.rotation.set(-y * STICK_TILT, 0, -x * STICK_TILT);
    for (const [index, arrow] of this.stickArrows.entries()) {
      const [arrowX, arrowY] = STICK_DIRECTIONS[index];
      arrow.scale.setScalar(0.7 + 0.5 * Math.max(0, x * arrowX + y * arrowY)); // celle visée grossit
    }
  }

  enter() {
    this.time = 0;
  }

  /** animate : false en mouvement réduit, les schémas restent alors fixes. */
  update(delta, animate) {
    this.time = animate ? this.time + delta : STILL_TIME;
    this.setTime(this.time);
  }

  render(renderer) {
    const target = renderer.getRenderTarget();
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(this.clearColor);
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(0x000000, 0);
    renderer.render(this.scene, this.camera);
    renderer.setClearColor(this.clearColor, alpha);
    renderer.setRenderTarget(target);
  }

  /** `uv` : position dans la ligne `row` (0 à 1). `getOpacity(column)` : opacité de la colonne 0 ou 1. */
  composite(result, uv, row, getOpacity) {
    If(all(uv.greaterThanEqual(0)).and(all(uv.lessThanEqual(1))), () => {
      const opacity = getOpacity(step(SPLIT, uv.x)).toVar();
      const x = uv.x.sub(opacity.oneMinus().mul(ROW_SLIDE / WIDTH));
      const art = texture(this.target.texture).sample(vec2(x, uv.y.add(row).div(ROWS))).level(0).toVar();
      // Rendu sur fond noir transparent : la couleur est déjà multipliée par l'alpha.
      result.rgb.assign(mix(result.rgb, art.rgb.div(art.a.max(0.001)), art.a.mul(opacity)));
    });
  }

  destroy() {
    disposeAssets([this.scene]);
    this.scene.environment.dispose();
    this.target.dispose();
  }
}

/** Aller-retour : avancée du mouvement en cours (0 à 1), son sens, et la taille de ses flèches. */
function getSwing(time, seconds) {
  const phase = time % (2 * (seconds + PAUSE_SECONDS));
  const reverse = phase >= seconds + PAUSE_SECONDS;
  const elapsed = Math.min(phase % (seconds + PAUSE_SECONDS), seconds);
  const scale = MathUtils.smoothstep(elapsed, 0, ARROW_FADE_SECONDS)
    * (1 - MathUtils.smoothstep(elapsed, seconds - ARROW_FADE_SECONDS, seconds));
  return { progress: MathUtils.smoothstep(elapsed, 0, seconds), reverse, scale };
}

/** Position du joystick, de -1 à 1 sur chaque axe. */
function getStickPosition(time) {
  const pushes = STICK_PUSH_SECONDS * STICK_DIRECTIONS.length;
  const elapsed = time % (pushes + STICK_CIRCLE_SECONDS);
  const getAmount = (t, seconds) => MathUtils.smoothstep(t, 0, STICK_MOVE_SECONDS)
    * (1 - MathUtils.smoothstep(t, seconds - STICK_MOVE_SECONDS, seconds));
  if (elapsed < pushes) {
    const [x, y] = STICK_DIRECTIONS[Math.floor(elapsed / STICK_PUSH_SECONDS)];
    const amount = getAmount(elapsed % STICK_PUSH_SECONDS, STICK_PUSH_SECONDS);
    return [x * amount, y * amount];
  }
  const t = elapsed - pushes;
  const angle = MathUtils.smoothstep(t, STICK_MOVE_SECONDS / 2, STICK_CIRCLE_SECONDS - STICK_MOVE_SECONDS / 2) * Math.PI * 2;
  const amount = getAmount(t, STICK_CIRCLE_SECONDS);
  return [Math.cos(angle) * amount, Math.sin(angle) * amount];
}

function showArrows(groups, { reverse, scale }) {
  for (const [index, group] of groups.entries()) {
    const size = index === Number(reverse) ? scale : 0;
    group.visible = size > 0;
    for (const arrow of group.children) arrow.scale.setScalar(Math.max(size, 0.001));
  }
}

/** Sépare les triangles qui restent sous `height` de ceux qui montent plus haut. */
function splitGeometry(geometry, height) {
  const { position } = geometry.attributes;
  const index = geometry.index.array;
  const parts = [[], []];
  for (let i = 0; i < index.length; i += 3) {
    const triangle = index.slice(i, i + 3);
    const top = Math.max(...Array.from(triangle, (vertex) => position.getY(vertex)));
    parts[Number(top > height)].push(...triangle);
  }
  return parts.map((part) => {
    const result = geometry.clone();
    result.setIndex(part);
    return result;
  });
}

/** Cylindre dont les rayures suivent la longueur, comme sur l'anneau. */
function createStraightBody() {
  const geometry = new CylinderGeometry(ARROW_TUBE, ARROW_TUBE, SLIDE_ARROW_LENGTH, 12, 1, true);
  const { uv } = geometry.attributes;
  const length = SLIDE_ARROW_LENGTH / (TURN_ARROW_RADIUS * TURN_ARROW_ARC);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i) * length, uv.getX(i));
  return geometry;
}

function createStripes() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = UI_COLORS.cream;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = CANDY_RED;
  for (const x of [-64, 0, 64]) {
    ctx.beginPath();
    ctx.moveTo(x, 64);
    ctx.lineTo(x + 32, 64);
    ctx.lineTo(x + 96, 0);
    ctx.lineTo(x + 64, 0);
    ctx.fill();
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.wrapS = map.wrapT = RepeatWrapping;
  map.repeat.set(STRIPES, 1);
  return map;
}

/** Reflets du métal : un ciel de nuit bleuté et deux bandes de lumière chaude. */
function createEnvironment() {
  const width = 64;
  const height = 32;
  const data = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const up = y / (height - 1); // 0 : sol, 1 : zénith
      const warm = Math.exp(-(((up - 0.72) / 0.1) ** 2)) * 3 + Math.exp(-(((up - 0.3) / 0.06) ** 2)) * 0.7;
      data.set([0.12 + 0.2 * up + warm, 0.14 + 0.24 * up + warm * 0.86, 0.22 + 0.4 * up + warm * 0.66, 1], (y * width + x) * 4);
    }
  }
  const map = new DataTexture(data, width, height);
  map.type = FloatType;
  map.mapping = EquirectangularReflectionMapping;
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  return map;
}
