import {
  AdditiveBlending, Color, Euler, ExtrudeGeometry, Group, MathUtils, Mesh, MeshBasicNodeMaterial,
  MeshStandardNodeMaterial, Path, Quaternion, Shape, ShapeGeometry, ShapeUtils, Vector2, Vector3,
} from "three/webgpu";
import {
  color, materialOpacity, mx_noise_float, positionGeometry, positionView, reference, smoothstep, uniform, uv, vec2,
} from "three/tsl";
import {
  OBSTACLE_EFFECTS,
  OBSTACLE_SPACING,
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  PLAYER_ROLL_LIMIT,
} from "../Game/config.js";
import EventEmitter from "../Utils/EventEmitter.js";
import poses from "../Game/obstacle-poses.json";
import clearance from "../Game/pose-clearance.json";
import { allowsPassageAssist, angleToTarget, fitsOpening, fitsOpeningThroughTurn, measurePassage } from "../Game/passage.js";
import applyChimneyBrickTextures from "./Materials/ChimneyBrickMaterial.js";

const REVEAL_DELAY = 1;
const REVEAL_LENGTH = 3;
const HALF_THICKNESS = OBSTACLE_THICKNESS / 2;
const ASSIST_APPROACH_DISTANCE = 1.35;
const ASSIST_RELEASE_DISTANCE = 0.65;

/** Profondeur à laquelle un mur commence à apparaître. */
function getRevealZ(cameraZ, fallSpeed) {
  return cameraZ + OBSTACLE_THICKNESS / 2 - OBSTACLE_SPACING + fallSpeed * REVEAL_DELAY;
}

/** Défilement de départ (négatif ou nul) pour que le premier mur n’apparaisse pas avant `seconds`. */
export function getStartScroll(seconds, cameraZ, fallSpeed) {
  return Math.min(0, getRevealZ(cameraZ, fallSpeed) - fallSpeed * seconds + OBSTACLE_SPACING);
}

/** Murs à franchir. Émet « passage » (note et écarts) dès qu’un mur est franchi ou percuté. */
export default class Obstacles extends EventEmitter {
  constructor(scene, chimney, santa, fallRotation, camera, decorations) {
    super();
    this.chimney = chimney;
    this.camera = camera;
    this.revealZ = uniform(0);
    this.santa = santa;
    this.decorations = decorations;
    this.root = new Group();
    this.root.name = "Pose Obstacles";
    scene.add(this.root);

    this.decorations?.setupObstacleGarlands(this.revealZ, REVEAL_LENGTH);
    this.brick = new MeshStandardNodeMaterial({ color: 0x51332e, roughness: 0.9 });
    const edge = new MeshStandardNodeMaterial({ color: 0x43302c, roughness: 1 });
    edge.colorNode = color(0x513832).mul(mx_noise_float(positionGeometry.mul(28)).mul(0.35).add(0.75));

    const interior = positionGeometry.x.abs().lessThan(chimney.width / 2 - 0.05)
      .and(positionGeometry.y.abs().lessThan(chimney.height / 2 - 0.05));
    this.crossLights = {
      yellowColor: uniform(new Color("#ffc16a")),
      blueColor: uniform(new Color("#b7dcff")),
      yellowIntensity: uniform(1),
      blueIntensity: uniform(1),
    };
    const crossedLight = crossedOpeningLight(this.crossLights);
    edge.emissiveNode = crossedLight.mul(interior.select(1.7, 0));

    const glowMaterial = createGlowMaterial(crossedLight);
    this.walls = poses
      .filter(({ clip }) => santa.actions.has(clip))
      .map((pose, index) => {
        const { geometry, glowGeometry, ...opening } = createWall(chimney.width, chimney.height, pose.contour);
        const mesh = new Mesh(geometry, [this.brick, edge]);
        const glow = new Mesh(glowGeometry, glowMaterial);
        glow.name = "Warm light behind opening";
        glow.position.z = -HALF_THICKNESS - 0.16;
        glow.renderOrder = -1;
        mesh.add(glow);
        mesh.name = `Obstacle ${pose.clip}`;
        this.root.add(mesh);
        const wall = {
          mesh,
          clip: pose.clip,
          contour: pose.contour,
          glow,
          depth: clearance.poses[pose.clip],
          ...opening,
          passage: {},
          startZ: -(index + 1) * OBSTACLE_SPACING,
          rotation: new Quaternion().setFromEuler(new Euler(...pose.rotation.map(MathUtils.degToRad))),
        };
        this.decorations?.mountOnObstacle(wall, chimney.width, chimney.height, OBSTACLE_THICKNESS);
        return wall;
      });
    // Fondu de sortie à l'approche de la caméra (réglable dans le debug).
    this.fadeOut = {
      enabled: OBSTACLE_EFFECTS.fadeOut,
      start: OBSTACLE_EFFECTS.fadeOutStart,
      end: OBSTACLE_EFFECTS.fadeOutEnd,
    };
    this.fallRotation = new Quaternion().setFromEuler(fallRotation);
    this.active = undefined;
    // Pendant la chute libre du début, le Père Noël reste en « fall », de dos.
    this.posing = false;
    this.backRotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI).multiply(this.fallRotation);
    santa.root.quaternion.copy(this.backRotation);
    this.rotationTarget = null;
    this.scroll = chimney.scroll.value;
    this.update(this.scroll, 0, 0, true);
  }

  /** Orientation du Père Noël quand aucun mur ne lui impose sa pose. */
  get freeRotation() {
    return this.posing ? this.fallRotation : this.backRotation;
  }

  /** Habille les obstacles avec les textures de briques préchargées (`items` : Resources). */
  applyTextures(items) {
    if (!applyChimneyBrickTextures(this.brick, items, { grey: true, stains: this.chimney.wallStains })) {
      console.warn("Textures des obstacles indisponibles : couleur unie.");
    }
  }

  prepareReveal() {
    this.revealMaterials = new Map();
    this.opaqueMaterials = new Map();
    this.revealOpacity = reference("userData.revealOpacity", "float");
  }

  getWarmupMeshes() {
    const warmup = new Group();
    const wall = this.walls[0];
    if (!wall) return warmup;

    // On garde ces objets hors scène pour conserver les pipelines des deux états du mur.
    for (const revealing of [false, true]) {
      const sample = wall.mesh.clone(false);
      sample.position.set(0, 0, 0);
      sample.visible = true;
      sample.add(wall.glow.clone(false));
      const garland = this.decorations?.obstacleGarland;
      if (garland) sample.add(garland.clone(true));
      sample.traverse((mesh) => {
        if (!mesh.isMesh) return;
        mesh.frustumCulled = false;
        if (mesh.userData.accentColor !== undefined) {
          mesh.userData.accentColor = new Color(mesh.userData.accentColor);
        }
        if (!revealing) return;
        mesh.userData.revealOpacity = 0.5;
        mesh.material = Array.isArray(mesh.material)
          ? mesh.material.map((material) => this.getRevealMaterial(material))
          : this.getRevealMaterial(mesh.material);
      });
      warmup.add(sample);
    }
    return warmup;
  }

  updateReveal(wall, opacity) {
    if (!this.revealMaterials) return;
    const revealing = opacity > 0 && opacity < 1;
    if (!revealing && !wall.revealing) return;

    wall.mesh.traverse((mesh) => {
      if (!mesh.isMesh) return;
      if (revealing) mesh.userData.revealOpacity = opacity;
      if (revealing === wall.revealing) return;
      const swap = (material) => revealing
        ? this.getRevealMaterial(material)
        : this.opaqueMaterials.get(material);
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
    });
    wall.revealing = revealing;
  }

  getRevealMaterial(material) {
    if (!this.revealMaterials.has(material)) {
      const fading = material.clone();
      fading.positionNode = material.positionNode;
      fading.outputNode = material.outputNode;
      fading.emissiveNode = material.emissiveNode;
      fading.transparent = true;
      fading.depthWrite = false;
      fading.opacityNode = (material.opacityNode ?? materialOpacity).mul(this.revealOpacity);
      this.revealMaterials.set(material, fading);
      this.opaqueMaterials.set(fading, material);
    }
    return this.revealMaterials.get(material);
  }

  destroy() {
    if (!this.revealMaterials) return;
    for (const wall of this.walls) this.updateReveal(wall, 1);
    for (const material of this.revealMaterials.values()) material.dispose();
  }

  update(scroll, delta, roll, centered) {
    const { santa, walls } = this;
    const loop = OBSTACLE_SPACING * walls.length;
    const recycleZ = this.chimney.recycleZ;
    const playerZ = santa.root.position.z;
    const previousScroll = this.scroll;
    this.scroll = scroll;
    const cameraZ = this.camera.position.z;
    this.revealZ.value = getRevealZ(cameraZ, this.chimney.fallSpeed);
    let active;
    let assistedRoll;
    for (const wall of walls) {
      const z = wall.startZ + scroll;
      if (z > recycleZ) {
        wall.startZ -= Math.ceil((z - recycleZ) / loop) * loop;
        const { geometry, glowGeometry, ...opening } = createWall(this.chimney.width, this.chimney.height, wall.contour);
        wall.mesh.geometry.dispose();
        wall.mesh.geometry = geometry;
        wall.glow.geometry.dispose();
        wall.glow.geometry = glowGeometry;
        Object.assign(wall, opening);
        wall.passage = {};
        this.decorations?.mountOnObstacle(wall, this.chimney.width, this.chimney.height, OBSTACLE_THICKNESS);
      } else {
        const result = this.gradeCrossing(wall, wall.startZ + previousScroll, z, roll, centered);
        if (result) this.emit("passage", result);
        if (this.posing && centered && !wall.passage.offCenter) {
          assistedRoll ??= this.getPassageRoll(wall, z - playerZ, roll);
        }
      }
      wall.mesh.position.z = wall.startZ + scroll;
      const reveal = MathUtils.smoothstep(
        wall.mesh.position.z, this.revealZ.value, this.revealZ.value + REVEAL_LENGTH,
      );
      const opacity = reveal * this.fadeOutOpacity(cameraZ - wall.mesh.position.z);
      wall.mesh.visible = opacity > 0;
      this.updateReveal(wall, opacity);

      const poseEnd = playerZ + Math.max(1.2, wall.depth.maxZ * santa.root.scale.x + HALF_THICKNESS);
      if (this.posing && wall.mesh.position.z <= poseEnd && (!active || wall.mesh.position.z > active.mesh.position.z)) {
        active = wall;
      }
    }

    if (active !== this.active) {
      this.active = active;
      santa.play(active?.clip ?? "fall", 0.35);
      this.rotationTarget = active?.rotation ?? this.freeRotation;
    }

    if (this.rotationTarget) {
      santa.root.quaternion.rotateTowards(this.rotationTarget, delta * 8);
      if (santa.root.quaternion.angleTo(this.rotationTarget) < 0.001) {
        santa.root.quaternion.copy(this.rotationTarget);
        this.rotationTarget = null;
      }
    }
    return assistedRoll;
  }

  getPassageRoll(wall, distance, roll) {
    const scale = this.santa.root.scale.x;
    const contact = wall.depth.minZ * scale - HALF_THICKNESS;
    const clear = wall.depth.maxZ * scale + HALF_THICKNESS;
    const start = contact - ASSIST_APPROACH_DISTANCE;
    const end = clear + ASSIST_RELEASE_DISTANCE;
    if (distance <= start || distance >= end) return;

    // On accompagne l'entrée, puis on garde l'alignement obtenu jusqu'à la sortie du mur.
    const result = wall.passage.result ?? measurePassage(roll, scale, wall);
    if (!allowsPassageAssist(result.grade)) return;
    if (result.requiresClearance && (wall.passage.clipped || !fitsOpeningThroughTurn(roll, scale, wall))) return;

    const approach = MathUtils.smoothstep(distance, start, contact);
    const release = 1 - MathUtils.smoothstep(distance, clear, end);
    return roll + angleToTarget(roll, wall.angle) * approach * release;
  }

  /** Opacité du fondu de sortie selon la distance mur -> caméra (1 : opaque). */
  fadeOutOpacity(distanceToCamera) {
    const { enabled, start, end } = this.fadeOut;
    if (!enabled) return 1;
    return MathUtils.smoothstep(distanceToCamera, Math.min(end, start - 0.01), start);
  }

  gradeCrossing(wall, previousZ, z, roll, centered) {
    const { passage, depth } = wall;
    if (passage.scored) return;
    const { z: playerZ } = this.santa.root.position;
    const scale = this.santa.root.scale.x;
    const front = playerZ + depth.minZ * scale;
    const back = playerZ + depth.maxZ * scale;
    if (z + HALF_THICKNESS >= front && previousZ - HALF_THICKNESS <= back) {
      // Garder le décentrage en mémoire jusqu'à la fin du passage.
      if (!centered) passage.offCenter = true;
      // Un Père Noël trop petit doit passer sans toucher le mur pour obtenir Good.
      if (!passage.clipped) passage.clipped = !fitsOpening(roll, scale, wall);
    }
    if (previousZ < playerZ && z >= playerZ) passage.result = measurePassage(roll, scale, wall);
    if (!passage.result) return;

    const missed = passage.offCenter || (passage.result.requiresClearance && passage.clipped);
    if (!missed && passage.result.grade !== "Not passed" && z - HALF_THICKNESS <= back) return;
    passage.scored = true;
    return missed ? { ...passage.result, grade: "Not passed" } : passage.result;
  }
}

function crossedOpeningLight({ yellowColor, blueColor, yellowIntensity, blueIntensity }) {
  const x = positionGeometry.x.mul(0.82);
  const y = positionGeometry.y;
  const yellow = smoothstep(0.05, 0.85, y.sub(x).abs()).oneMinus();
  const blue = smoothstep(0.05, 0.85, y.add(x).abs()).oneMinus();
  return yellowColor.mul(yellow).mul(yellowIntensity).add(blueColor.mul(blue).mul(blueIntensity));
}

function createGlowMaterial(crossedLight) {
  const material = new MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending });
  material.colorNode = color("#d78640").add(crossedLight.mul(0.23));
  const radius = uv().sub(vec2(0.48, 0.55)).mul(vec2(1.05, 0.95)).length();
  const halo = smoothstep(0.07, 0.68, radius).oneMinus();
  const approach = smoothstep(2.5, 7, positionView.z.negate());
  const density = mx_noise_float(uv().mul(vec2(3.2, 4.5))).mul(0.15).add(0.42);
  material.opacityNode = halo.mul(approach).mul(density);
  return material;
}

function createGlowGeometry(vertices) {
  const geometry = new ShapeGeometry(new Shape(vertices));
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  const uvs = geometry.getAttribute("uv");
  for (let index = 0; index < uvs.count; index++) {
    uvs.setXY(index,
      MathUtils.inverseLerp(min.x, max.x, uvs.getX(index)),
      MathUtils.inverseLerp(min.y, max.y, uvs.getY(index)),
    );
  }
  return geometry;
}

function createWall(width, height, contour) {
  const angle = MathUtils.randFloat(-PLAYER_ROLL_LIMIT, PLAYER_ROLL_LIMIT);
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotated = contour.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]);
  const extentX = Math.max(...rotated.map(([x]) => Math.abs(x)));
  const extentY = Math.max(...rotated.map(([, y]) => Math.abs(y)));
  const border = 0.14;
  const maxScale = Math.min(PLAYER_MAX_SCALE, (width / 2 - border) / extentX, (height / 2 - border) / extentY);
  if (maxScale < PLAYER_MIN_SCALE) throw new Error("Opening does not fit inside the obstacle.");
  const scale = MathUtils.randFloat(PLAYER_MIN_SCALE, maxScale);
  const points = rotated.map(([x, y]) => [x * scale, y * scale]);

  const wall = new Shape();
  wall.moveTo(-width / 2, -height / 2);
  wall.lineTo(width / 2, -height / 2);
  wall.lineTo(width / 2, height / 2);
  wall.lineTo(-width / 2, height / 2);
  wall.closePath();


  const opening = new Path();
  opening.moveTo(...points[0]);
  for (const point of points.slice(1)) opening.lineTo(...point);
  opening.closePath();
  wall.holes.push(opening);
  const vertices = points.map(([x, y]) => new Vector2(x, y));

  const geometry = new ExtrudeGeometry(wall, { depth: OBSTACLE_THICKNESS, bevelEnabled: false });
  geometry.translate(0, 0, -OBSTACLE_THICKNESS / 2);
  const minY = Math.min(...points.map(([, y]) => y));
  const maxY = Math.max(...points.map(([, y]) => y));
  const glowGeometry = createGlowGeometry(vertices);
  return { geometry, glowGeometry, angle, scale, minY, maxY, center: openingCenter(vertices) };
}

function openingCenter(vertices) {
  const triangles = ShapeUtils.triangulateShape(vertices, []);
  const center = new Vector2();
  let bestRadius = 0;

  // Chercher un point intérieur au contour avec assez de place pour la caméra.
  for (const [i, j, k] of triangles) {
    const a = vertices[i], b = vertices[j], c = vertices[k];
    const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a);
    const perimeter = ab + bc + ca;
    const area2 = Math.abs((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));
    const radius = area2 / perimeter;
    if (radius <= bestRadius) continue;

    bestRadius = radius;
    center.copy(a).multiplyScalar(bc).addScaledVector(b, ca).addScaledVector(c, ab).divideScalar(perimeter);
  }
  return center;
}
