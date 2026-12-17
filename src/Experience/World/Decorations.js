import { Box3, Color, Group, MathUtils, PointLight, Vector3 } from "three/webgpu";
import {
  color,
  materialColor,
  materialEmissive,
  mix,
  normalGeometry,
  positionGeometry,
  reference,
  smoothstep,
} from "three/tsl";
import { disposeAssets } from "../Assets/disposeAssets.js";
import { fade } from "../Rendering/DistanceFade.js";
import { bendViewPosition } from "../Rendering/WorldCurve.js";
import { createDecorationModels } from "./DecorationModels.js";

const SECTION_LENGTH = 2.5;
// Le retour se fait au-delà du brouillard et de la dernière paroi, même pour une guirlande longue.
const SECTION_COUNT = 36;
const POOL_LENGTH = SECTION_LENGTH * SECTION_COUNT;
const DECOR_DEPTH_MARGIN = 7;
const BASE_SCALE = { ledge: 1.1, wall: 1.95, web: 2.3 };
const TYPES = ["web", "web", "web", "web", "web", "ledge", "ledge", "wall", "wall", "wall"];
const COOL_WHITE = "#c8e3ff";
const WHITE_ACCENT = new Color(COOL_WHITE);
const SECONDARY_ACCENTS = ["#ff655e", "#8ce68b", "#ffe394"].map((hex) => new Color(hex));
const ACCENT_LIGHT_RANGE = 2.8;
const ACCENT_LIGHT_INTENSITY = 0.72;
const OBSTACLE_GARLAND_CHANCE = 0.1;

const pick = (items) => items[Math.floor(Math.random() * items.length)];

export default class Decorations {
  constructor(parent, chimney, assetScene) {
    this.root = new Group();
    this.root.name = "Decorations";
    parent.add(this.root);

    this.models = createDecorationModels(assetScene);
    this.garland = this.models.wall.find((model) => model.name === "hooks_01_lit");
    if (this.garland) {
      this.garlandBounds = new Box3().setFromObject(this.garland);
      const { min, max } = this.garlandBounds;
      this.garlandScale = max.z > min.z ? chimney.width / (max.z - min.z) : 1;
    }
    this.metalAccents = new Map();
    this.setupMetalAccents();
    this.obstacleGarlands = new Map();
    this.lightCandidates = [];
    this.accentLights = this.metalAccents.size ? Array.from({ length: 2 }, () => {
      const light = new PointLight(0xffffff, 0, ACCENT_LIGHT_RANGE, 2);
      light.name = "Metal decor accent";
      this.root.add(light);
      return light;
    }) : [];
    this.types = TYPES.filter((type) => this.models[type].length);
    this.recycleZ = chimney.recycleZ + 3;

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
      const section = { group, startZ, instances: new Map(), accents: [] };
      this.root.add(group);
      return section;
    });
  }

  setupMetalAccents() {
    const materials = new Map();
    const accent = reference("userData.accentColor", "color");
    const tint = mix(color(COOL_WHITE), accent, smoothstep(-0.35, 0.35, positionGeometry.z));
    const facing = normalGeometry.x.max(0).mul(0.7).add(0.3);
    const reflection = materialColor.rgb.mul(tint).mul(facing).mul(0.48);
    for (const model of this.models.wall) {
      if (!/^(hatch|hooks|strap)_\d+_lit$/.test(model.name)) continue;
      const metal = model.getObjectByName(model.name + "_mesh");
      if (!metal?.isMesh) continue;

      const original = metal.material;
      if (!materials.has(original)) {
        const material = original.clone();
        material.emissiveNode = materialEmissive.add(reflection);
        materials.set(original, material);
      }
      metal.material = materials.get(original);
      metal.userData.accentColor = WHITE_ACCENT;

      const offset = new Box3().setFromObject(metal).getCenter(new Vector3());
      model.worldToLocal(offset);
      offset.x += 0.55;
      const offsets = [offset];
      if (model === this.garland) {
        offsets[0] = offset.clone().add(new Vector3(0, 0, -0.34));
        offsets.push(offset.clone().add(new Vector3(0, 0, 0.34)));
      }
      this.metalAccents.set(model, { meshName: metal.name, offsets });
    }
  }

  setupObstacleGarlands(revealZ, revealLength) {
    if (!this.garland) return;
    this.obstacleRevealZ = revealZ;
    this.obstacleRevealLength = revealLength;
    this.obstacleGarland = this.garland.clone(true);
    const materials = new Map();
    this.obstacleGarland.traverse((mesh) => {
      if (!mesh.material) return;
      const original = mesh.material;
      if (!materials.has(original)) {
        const material = original.clone();
        material.emissiveNode = original.emissiveNode;
        materials.set(original, material);
      }
      mesh.material = materials.get(original);
      if (original.emissiveNode) mesh.userData.accentColor = WHITE_ACCENT;
    });
  }

  mountOnObstacle(wall, width, height, thickness) {
    if (!this.obstacleGarland) return;
    let accent = this.obstacleGarlands.get(wall.mesh);
    if (Math.random() >= OBSTACLE_GARLAND_CHANCE) {
      if (accent) accent.model.visible = false;
      return;
    }

    if (!accent) {
      const model = this.obstacleGarland.clone(true);
      accent = this.makeAccent(model, this.metalAccents.get(this.garland));
      wall.mesh.add(model);
      this.obstacleGarlands.set(wall.mesh, accent);
    } else {
      this.pickAccentColor(accent);
    }

    const { min, max } = this.garlandBounds;
    const top = height / 2 - wall.maxY;
    const bottom = wall.minY + height / 2;
    const onTop = top >= bottom;
    const gap = onTop ? top : bottom;
    const scaleY = Math.min(1.3, (gap - 0.04) / (max.y - min.y));
    const y = onTop ? height / 2 - 0.02 - max.y * scaleY : -height / 2 + 0.02 - min.y * scaleY;
    accent.model.visible = true;
    accent.model.rotation.set(0, -Math.PI / 2, 0);
    accent.model.scale.set(1.45, scaleY, width * 0.9 / (max.z - min.z));
    accent.model.position.set((min.z + max.z) * accent.model.scale.z / 2, y, thickness / 2 + 0.01);
  }

  /** Une copie de chaque variante, pour préchauffer aussi celles que le tirage n'a pas encore placées. */
  getWarmupModels() {
    return Object.values(this.models).flat().map((source) => {
      const model = source.clone(true);
      // La copie des userData passe par JSON : la couleur doit être recréée.
      model.traverse(({ userData }) => {
        if (userData.accentColor !== undefined) userData.accentColor = WHITE_ACCENT;
      });
      return model;
    });
  }

  makeAccent(model, { meshName, offsets }) {
    const accent = { model, metal: model.getObjectByName(meshName), offsets };
    this.pickAccentColor(accent);
    return accent;
  }

  pickAccentColor(accent) {
    accent.tint = accent.offsets.length > 1 ? pick(SECONDARY_ACCENTS) : WHITE_ACCENT;
    accent.metal.userData.accentColor = accent.tint;
  }

  populate(section) {
    section.group.clear();
    section.accents.length = 0;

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
    if (source === this.garland) model.scale.z = source.scale.z * this.garlandScale;
    model.rotation.copy(source.rotation);
    model.rotation.z += rotation;
    // Le dessus des rebords (Y local) regarde la caméra (+Z).
    if (type === "ledge" || /^web_/i.test(source.name)) model.rotateX(Math.PI / 2);

    // La trappe de tirage est exportée avec sa normale le long de Y.
    if (/^damper_/i.test(source.name)) model.rotateZ(-Math.PI / 2);
    const offset = (Math.random() * 2 - 1) * Math.max(0, halfSpan - 0.8);
    model.position.set(x - Math.sin(rotation) * offset, y + Math.cos(rotation) * offset, (Math.random() - 0.5) * 0.3);
    section.group.add(model);

    const accent = this.metalAccents.get(source);
    if (accent) section.accents.push(this.makeAccent(model, accent));
  }

  update(distance, camera) {
    const view = camera?.matrixWorldInverse.elements;
    for (const section of this.sections) {
      const pastEntrance = section.startZ + distance - this.recycleZ;
      if (pastEntrance > 0) {
        section.startZ -= Math.ceil(pastEntrance / POOL_LENGTH) * POOL_LENGTH;
        section.ready = false;
      }
      const z = section.startZ + distance;
      section.group.position.z = z;
      if (view) {
        const depth = -(view[10] * z + view[14]);
        section.group.visible = depth > -DECOR_DEPTH_MARGIN && depth < fade.far.value + DECOR_DEPTH_MARGIN;
      }
      if (section.group.visible && !section.ready) {
        this.populate(section);
        section.ready = true;
      }
    }
  }

  updateLights(camera) {
    if (!this.accentLights.length) return;

    const candidates = this.lightCandidates;
    candidates.length = 0;
    for (const section of this.sections) {
      if (!section.group.visible) continue;
      for (const accent of section.accents) this.addLightCandidate(accent, camera, 1);
    }
    for (const [wall, accent] of this.obstacleGarlands) {
      if (!wall.visible || !accent.model.visible) continue;
      const revealZ = this.obstacleRevealZ.value;
      const reveal = MathUtils.smoothstep(wall.position.z, revealZ, revealZ + this.obstacleRevealLength);
      if (reveal > 0) this.addLightCandidate(accent, camera, reveal);
    }
    candidates.sort((a, b) => Math.abs(a.depth - 6) - Math.abs(b.depth - 6));

    const first = candidates[0];
    for (const [index, light] of this.accentLights.entries()) {
      const secondary = index === 1 && first?.offsets.length > 1;
      const accent = secondary ? first : candidates[index];
      if (!accent) {
        light.intensity = 0;
        continue;
      }
      const { model, offsets, tint, depth, reveal } = accent;
      const visible = MathUtils.smoothstep(depth, -2, 0) * (1 - MathUtils.smoothstep(depth, 14, 22));
      model.updateWorldMatrix(true, false);
      light.color.copy(secondary ? tint : WHITE_ACCENT);
      light.intensity = ACCENT_LIGHT_INTENSITY * visible * reveal;
      light.position.copy(offsets[secondary ? 1 : 0]).applyMatrix4(model.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      bendViewPosition(light.position).applyMatrix4(camera.matrixWorld);
    }
  }

  addLightCandidate(accent, camera, reveal) {
    const { model } = accent;
    const depth = camera.position.z - model.parent.position.z - model.position.z;
    if (depth <= -2 || depth >= 22) return;
    accent.depth = depth;
    accent.reveal = reveal;
    this.lightCandidates.push(accent);
  }

  destroy() {
    this.root.removeFromParent();
    for (const { model } of this.obstacleGarlands.values()) model.removeFromParent();
    const sources = Object.values(this.models).flat();
    if (this.obstacleGarland) sources.push(this.obstacleGarland);
    disposeAssets(sources);
  }
}
