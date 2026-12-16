import { Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from "three/webgpu";
import { modelWorldMatrix, positionGeometry, uniform, vec4 } from "three/tsl";
import applyChimneyBrickTextures from "./Materials/ChimneyBrickMaterial.js";

const WIDTH = 8;
const HEIGHT = WIDTH * 9 / 16;
const LENGTH = 76;
const ENTRANCE_Z = 9;
export const DEFAULT_FALL_SPEED = 4.5;
// Subdivisions dans la longueur : la courbure (WorldCurve) déplace les sommets, il en faut assez.
const LENGTH_SEGMENTS = 152;
const END_ENTRANCE_EXTENSION = 24;

export default class Chimney {
  constructor(parent) {
    this.root = new Group();
    this.root.name = "Chimney";
    this.root.position.z = ENTRANCE_Z - LENGTH / 2;

    this.width = WIDTH;
    this.height = HEIGHT;
    this.entranceZ = ENTRANCE_Z;
    this.recycleZ = ENTRANCE_Z + 3;
    this.speed = DEFAULT_FALL_SPEED;
    this.speedMultiplier = 1;
    this.scroll = uniform(0);
    this.parallax = uniform(true);
    this.wallStains = uniform(0.29);
    this.material = new MeshStandardNodeMaterial({ color: 0x51332e, roughness: 0.88 });
    this.material.name = "Chimney Brick";
    this.horizontal = new PlaneGeometry(WIDTH, LENGTH, 1, LENGTH_SEGMENTS);
    this.vertical = new PlaneGeometry(HEIGHT, LENGTH, 1, LENGTH_SEGMENTS);

    // X local suit le périmètre, Y local pointe dans le sens de la chute (-Z).
    const floor = new Mesh(this.horizontal, this.material);
    floor.name = "Chimney Floor";
    floor.position.y = -HEIGHT / 2;
    floor.rotation.x = -Math.PI / 2;

    const ceiling = new Mesh(this.horizontal, this.material);
    ceiling.name = "Chimney Ceiling";
    ceiling.position.y = HEIGHT / 2;
    ceiling.rotation.set(Math.PI / 2, 0, Math.PI);

    const left = new Mesh(this.vertical, this.material);
    left.name = "Chimney Left";
    left.position.x = -WIDTH / 2;
    left.rotation.set(0, Math.PI / 2, -Math.PI / 2);

    const right = new Mesh(this.vertical, this.material);
    right.name = "Chimney Right";
    right.position.x = WIDTH / 2;
    right.rotation.set(0, -Math.PI / 2, Math.PI / 2);

    this.root.add(floor, ceiling, left, right);
    parent.add(this.root);
  }

  extendEntranceForEnding() {
    // All four walls map their local -Y edge to the entrance (+Z).
    for (const geometry of [this.horizontal, this.vertical]) {
      const position = geometry.getAttribute("position");
      for (let index = 0; index < position.count; index++) {
        const y = position.getY(index);
        if (y === -LENGTH / 2) position.setY(index, y - END_ENTRANCE_EXTENSION);
      }
      position.needsUpdate = true;
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  }

  /** Habille les murs avec les textures de briques préchargées (`items` : Resources). */
  applyTextures(items) {
    this.horizontal.computeTangents();
    this.vertical.computeTangents();
    const options = { scroll: this.scroll, parallax: this.parallax, grey: true, stains: this.wallStains };
    if (!applyChimneyBrickTextures(this.material, items, options)) {
      console.warn("Textures de la cheminée indisponibles : couleur unie.");
    }
  }

  setVents(vents) {
    // On découpe les briques avant la courbure, dans le même espace que les renfoncements.
    const world = modelWorldMatrix.mul(vec4(positionGeometry, 1)).xyz;
    for (const { opening, normal, halfHeight, halfLength, corner } of vents) {
      const offset = world.sub(opening);
      const depth = offset.xy.dot(normal).abs();
      const across = offset.y.mul(normal.x).sub(offset.x.mul(normal.y)).abs();
      const along = offset.z.abs();
      const diagonal = across.div(halfHeight).add(along.div(halfLength));
      const inside = depth.lessThan(0.01)
        .and(across.lessThan(halfHeight)).and(along.lessThan(halfLength))
        .and(diagonal.lessThan(corner));
      this.material.maskNode = this.material.maskNode?.and(inside.not()) ?? inside.not();
    }
  }

  update(delta) {
    this.scroll.value += this.fallSpeed * delta;
  }

  get fallSpeed() {
    return this.speed * this.speedMultiplier;
  }

  destroy() {
    this.root.removeFromParent();
    this.horizontal.dispose();
    this.vertical.dispose();
    this.material.dispose();
  }
}
