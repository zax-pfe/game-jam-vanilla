import {
  BoxGeometry,
  BufferGeometry,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardNodeMaterial,
  Vector3,
} from "three/webgpu";
import { isShared } from "../Assets/Resources.js";

export function createDecorationModels(assetScene) {
  const models = { ledge: [], web: [], wall: [] };

  function collect(node) {
    const [type, variant] = node.name.toLowerCase().split("_");
    const category = ["damper", "hatch", "hooks", "strap"].includes(type) ? "wall" : type;
    if (variant && Object.hasOwn(models, category)) {
      models[category].push(node);
      return;
    }
    for (const child of node.children) collect(child);
  }

  if (assetScene) collect(assetScene);
  if (!models.ledge.length) models.ledge = createLedges();
  if (!models.web.length) models.web = [createWeb()];

  return models;
}

function createLedges() {
  const geometry = new BoxGeometry();
  const materials = [0x86412d, 0x6a3128].map((color) => new MeshStandardNodeMaterial({ color, roughness: 0.95 }));

  const coalPiles = createCoal();
  return [2, 3].map((count, variantIndex) => {
    const group = new Group();
    group.name = "Fallback ledge";

    for (let index = 0; index < count; index++) {
      const brick = new Mesh(geometry, materials[index % materials.length]);
      const height = index % 2 === 0 ? 0.27 : 0.23;
      brick.position.set(0.35, height / 2, (index - (count - 1) / 2) * 0.33 - 0.55);
      brick.scale.set(0.7, height, 0.31);
      brick.rotation.y = index % 2 === 0 ? 0 : 0.09;
      group.add(brick);
    }

    const coal = coalPiles[variantIndex];
    coal.position.set(0.36, 0.27, -0.71);
    coal.rotation.z = Math.PI / 2;
    group.add(coal);
    return group;
  });
}

function createCoal() {
  const geometry = new IcosahedronGeometry(1, 0);
  const material = new MeshStandardNodeMaterial({ color: 0x3c393c, roughness: 0.92 });
  const pieces = [[0.10, -0.10, -0.18, 0.15], [0.14, 0.11, 0.02, 0.19], [0.12, -0.08, 0.17, 0.14], [0.23, -0.03, 0.01, 0.13]];

  return [3, 4].map((count) => {
    const group = new Group();
    group.name = "Fallback coal";
    for (const [x, y, z, size] of pieces.slice(0, count)) {
      const rock = new Mesh(geometry, material);
      rock.position.set(x, y, z);
      rock.scale.set(size, size * 0.8, size * 1.15);
      rock.rotation.z = z * 4;
      group.add(rock);
    }
    return group;
  });
}

function createWeb() {
  const center = new Vector3(0.03, 0.03, 0);
  const strands = [];
  let previous;
  for (let index = 0; index < 6; index++) {
    const angle = index * Math.PI / 10;
    const end = center.clone().add(new Vector3(0.84 * Math.cos(angle), 0.72 * Math.sin(angle), 0.18));
    strands.push(center, end);
    if (previous) {
      for (const radius of [0.32, 0.58, 0.82]) {
        strands.push(center.clone().lerp(previous, radius), center.clone().lerp(end, radius));
      }
    }
    previous = end;
  }

  const web = new LineSegments(
    new BufferGeometry().setFromPoints(strands),
    new LineBasicMaterial({ color: 0xac9998, transparent: true, opacity: 0.62 }),
  );
  web.name = "Fallback cobweb";
  return web;
}

export function disposeDecorationModels(models) {
  const geometries = new Set();
  const materials = new Set();
  const textures = new Set();

  for (const model of Object.values(models).flat()) {
    model.traverse(({ geometry, material }) => {
      if (geometry) geometries.add(geometry);
      if (material) {
        for (const entry of Array.isArray(material) ? material : [material]) materials.add(entry);
      }
    });
  }

  for (const geometry of geometries) if (!isShared(geometry)) geometry.dispose();
  for (const material of materials) {
    for (const value of Object.values(material)) {
      if (value?.isTexture && !isShared(value)) textures.add(value);
    }
    material.dispose();
  }
  for (const texture of textures) texture.dispose();
}
