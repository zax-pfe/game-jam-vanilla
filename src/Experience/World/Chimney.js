import { Group, Mesh, MeshStandardNodeMaterial, PlaneGeometry } from "three/webgpu";
import { uniform } from "three/tsl";
import applyChimneyBrickTextures from "./Materials/ChimneyBrickMaterial.js";

const WIDTH = 8;
const HEIGHT = WIDTH * 9 / 16;
const LENGTH = 76;
const ENTRANCE_Z = 9;
const DEFAULT_FALL_SPEED = 4;
// Subdivisions dans la longueur : la courbure (WorldCurve) déplace les sommets, il en faut assez.
const LENGTH_SEGMENTS = 152;

export default class Chimney {
  constructor(parent) {
    this.root = new Group();
    this.root.name = "Chimney";
    this.root.position.z = ENTRANCE_Z - LENGTH / 2;

    this.width = WIDTH;
    this.height = HEIGHT;
    this.entranceZ = ENTRANCE_Z;
    this.speed = DEFAULT_FALL_SPEED;
    this.scroll = uniform(0);
    this.parallax = uniform(true);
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

  /** Habille les murs avec les textures de briques préchargées (`items` : Resources). */
  applyTextures(items) {
    this.horizontal.computeTangents();
    this.vertical.computeTangents();
    const options = { scroll: this.scroll, parallax: this.parallax };
    if (!applyChimneyBrickTextures(this.material, items, options)) {
      console.warn("Textures de la cheminée indisponibles : couleur unie.");
    }
  }

  update(delta) {
    this.scroll.value += this.speed * delta;
  }

  destroy() {
    this.root.removeFromParent();
    this.horizontal.dispose();
    this.vertical.dispose();
    this.material.dispose();
  }
}
