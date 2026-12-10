import { Group } from "three/webgpu";
import { createDecorationModels, disposeDecorationModels } from "./DecorationModels.js";

const SECTION_LENGTH = 2.5;
const SECTION_COUNT = 16;
const POOL_LENGTH = SECTION_LENGTH * SECTION_COUNT;
const BASE_SCALE = { ledge: 1.1, wall: 1.45, web: 2.3 };
const TYPES = ["web", "web", "web", "web", "web", "ledge", "ledge", "wall", "wall", "wall"];

const pick = (items) => items[Math.floor(Math.random() * items.length)];

export default class Decorations {
  constructor(parent, chimney, assetScene) {
    this.root = new Group();
    this.root.name = "Decorations";
    parent.add(this.root);

    this.models = createDecorationModels(assetScene);
    this.types = TYPES.filter((type) => this.models[type].length);
    this.recycleZ = chimney.entranceZ + SECTION_LENGTH / 2;

    const x = chimney.width / 2;
    const y = chimney.height / 2;
    const quarter = Math.PI / 2;
    // Le premier point est en bas à gauche. Les autres tournent autour de Z.
    this.corners = [[-x, -y, 0], [x, -y, quarter], [x, y, Math.PI], [-x, y, -quarter]];
    this.walls = [[-x, 0, 0, y], [0, -y, quarter, x], [x, 0, Math.PI, y], [0, y, -quarter, x]];

    this.sections = Array.from({ length: SECTION_COUNT }, (_, index) => {
      const group = new Group();
      group.name = "Decor section " + (index + 1);
      const startZ = chimney.entranceZ - SECTION_LENGTH * (index + 0.5);
      const section = { group, startZ, instances: new Map() };
      this.root.add(group);
      this.populate(section);
      return section;
    });
    this.update(chimney.scroll.value);
  }

  populate(section) {
    section.group.clear();

    const type = pick(this.types);
    const anchor = Math.floor(Math.random() * this.walls.length);
    this.place(section, type, anchor);

    if (Math.random() < 0.35) {
      const other = pick(this.types.filter((item) => item !== type));
      const otherAnchor = (anchor + 1 + Math.floor(Math.random() * 3)) % this.walls.length;
      this.place(section, other, otherAnchor);
    }
  }

  place(section, type, anchor) {
    const [x, y, rotation, halfSpan = 0] = (type === "wall" ? this.walls : this.corners)[anchor];
    const source = pick(this.models[type]);
    const model = section.instances.get(source) ?? source.clone(true);
    section.instances.set(source, model);
    model.position.set(0, 0, 0);
    const scaleRange = type === "ledge" ? 0.2 : 0.1;
    model.scale.copy(source.scale).multiplyScalar(BASE_SCALE[type] * (0.95 + Math.random() * scaleRange));
    model.rotation.copy(source.rotation);
    model.rotation.z += rotation;
    // Le dessus des rebords (Y local) regarde la caméra (+Z).
    if (type === "ledge" || /^web_/i.test(source.name)) model.rotateX(Math.PI / 2);

    // La trappe de tirage est exportée avec sa normale le long de Y.
    if (/^damper_/i.test(source.name)) model.rotateZ(-Math.PI / 2);
    const offset = (Math.random() * 2 - 1) * Math.max(0, halfSpan - 0.8);
    model.position.set(x - Math.sin(rotation) * offset, y + Math.cos(rotation) * offset, (Math.random() - 0.5) * 0.3);
    section.group.add(model);
  }

  update(distance) {
    for (const section of this.sections) {
      const pastEntrance = section.startZ + distance - this.recycleZ;
      if (pastEntrance > 0) {
        section.startZ -= Math.ceil(pastEntrance / POOL_LENGTH) * POOL_LENGTH;
        this.populate(section);
      }
      section.group.position.z = section.startZ + distance;
    }
  }

  destroy() {
    this.root.removeFromParent();
    disposeDecorationModels(this.models);
  }
}
