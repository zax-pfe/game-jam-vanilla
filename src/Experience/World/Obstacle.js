import { ExtrudeGeometry, Group, MathUtils, Mesh, MeshStandardNodeMaterial, Path, Quaternion, Shape, ShapeUtils, Euler, Vector2 } from "three/webgpu";
import { color, mx_noise_float, positionGeometry, positionWorld, smoothstep, uniform } from "three/tsl";
import {
  OBSTACLE_SPACING,
  OBSTACLE_THICKNESS,
  PLAYER_MAX_SCALE,
  PLAYER_MIN_SCALE,
  PLAYER_ROLL_LIMIT,
} from "../Game/config.js";
import poses from "../Game/obstacle-poses.json";
import loadChimneyBrickTextures from "./Materials/ChimneyBrickMaterial.js";

const REVEAL_DELAY = 1;
const REVEAL_LENGTH = 3;

export default class Obstacles {
  constructor(scene, chimney, santa, fallRotation, camera) {
    this.chimney = chimney;
    this.camera = camera;
    this.revealZ = uniform(0);
    this.santa = santa;
    this.root = new Group();
    this.root.name = "Pose Obstacles";
    scene.add(this.root);

    const appearance = smoothstep(this.revealZ, this.revealZ.add(REVEAL_LENGTH), positionWorld.z);
    this.brick = new MeshStandardNodeMaterial({ color: 0x51332e, roughness: 0.9, alphaHash: true });
    const edge = new MeshStandardNodeMaterial({ color: 0x43302c, roughness: 1, alphaHash: true });
    this.brick.opacityNode = appearance;
    edge.opacityNode = appearance;
    edge.colorNode = color(0x513832).mul(mx_noise_float(positionGeometry.mul(28)).mul(0.35).add(0.75));

    this.walls = poses
      .filter(({ clip }) => santa.actions.has(clip))
      .map((pose, index) => {
        const { geometry, angle, scale, center } = createWall(chimney.width, chimney.height, pose.contour);
        const mesh = new Mesh(geometry, [this.brick, edge]);
        mesh.name = `Obstacle ${pose.clip}`;
        this.root.add(mesh);
        return {
          mesh,
          clip: pose.clip,
          contour: pose.contour,
          center,
          angle,
          scale,
          startZ: -(index + 1) * OBSTACLE_SPACING,
          rotation: new Quaternion().setFromEuler(new Euler(...pose.rotation.map(MathUtils.degToRad))),
        };
      });
    this.fallRotation = new Quaternion().setFromEuler(fallRotation);
    this.active = undefined;
    this.rotationTarget = null;
    this.scroll = chimney.scroll.value;
    this.update(this.scroll, 0);
  }

  async loadMaterial() {
    try {
      await loadChimneyBrickTextures(this.brick);
    } catch (error) {
      console.warn("Impossible de charger les textures des obstacles.", error);
    }
  }

  update(scroll, delta) {
    const { santa, walls } = this;
    const loop = OBSTACLE_SPACING * walls.length;
    const recycleZ = this.chimney.recycleZ;
    const playerZ = santa.root.position.z;
    const passageZ = playerZ + 1.2;
    const previousScroll = this.scroll;
    this.scroll = scroll;
    const cameraZ = this.camera.position.z;
    this.revealZ.value = cameraZ + OBSTACLE_THICKNESS / 2 - OBSTACLE_SPACING + this.chimney.speed * REVEAL_DELAY;
    let active;
    let passed;
    for (const wall of walls) {
      const z = wall.startZ + scroll;
      if (wall.startZ + previousScroll < playerZ && z >= playerZ) {
        passed = { angle: wall.angle, scale: wall.scale };
      }
      if (z > recycleZ) {
        wall.startZ -= Math.ceil((z - recycleZ) / loop) * loop;
        const { geometry, angle, scale, center } = createWall(this.chimney.width, this.chimney.height, wall.contour);
        wall.mesh.geometry.dispose();
        wall.mesh.geometry = geometry;
        wall.angle = angle;
        wall.center = center;
        wall.scale = scale;
      }
      wall.mesh.position.z = wall.startZ + scroll;
      wall.mesh.visible = wall.mesh.position.z + OBSTACLE_THICKNESS / 2 >= this.revealZ.value;

      if (wall.mesh.position.z <= passageZ && (!active || wall.mesh.position.z > active.mesh.position.z)) {
        active = wall;
      }
    }

    if (active !== this.active) {
      this.active = active;
      santa.play(active?.clip ?? "fall", 0.35);
      this.rotationTarget = active?.rotation ?? this.fallRotation;
    }

    if (this.rotationTarget) {
      santa.root.quaternion.rotateTowards(this.rotationTarget, delta * 8);
      if (santa.root.quaternion.angleTo(this.rotationTarget) < 0.001) {
        santa.root.quaternion.copy(this.rotationTarget);
        this.rotationTarget = null;
      }
    }
    return passed;
  }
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

  const geometry = new ExtrudeGeometry(wall, { depth: OBSTACLE_THICKNESS, bevelEnabled: false });
  geometry.translate(0, 0, -OBSTACLE_THICKNESS / 2);
  return { geometry, angle, scale, center: openingCenter(points) };
}

function openingCenter(points) {
  const vertices = points.map(([x, y]) => new Vector2(x, y));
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
