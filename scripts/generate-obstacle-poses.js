import { readFile, writeFile } from "node:fs/promises";
import { Group, MathUtils, Vector3 } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import Santa from "../src/Experience/World/Santa.js";

const MODEL = new URL("../static/models/chimney/Santa Animated.glb", import.meta.url);
const OUTPUT = new URL("../src/Experience/Game/obstacle-poses.json", import.meta.url);
const ROTATION = [0, 180, 0];
const SIZE = 320;
const PIXELS_PER_UNIT = 84;
const CLEARANCE = 0.13;
const names = process.argv.slice(2);

if (!names.length) throw Error("Provide the pose names, for example +1 +2.");

// Les textures ne sont pas nécessaires pour extraire le contour dans Node.
const file = await readFile(MODEL);
const jsonEnd = 20 + file.readUInt32LE(12);
const gltf = JSON.parse(file.toString("utf8", 20, jsonEnd));
for (const mesh of gltf.meshes) {
  for (const primitive of mesh.primitives) delete primitive.material;
}
delete gltf.materials;
delete gltf.textures;
delete gltf.images;
const json = Buffer.from(JSON.stringify(gltf));
const bytes = Buffer.concat([json, Buffer.alloc((4 - json.length % 4) % 4, 0x20)]);
const header = Buffer.from(file.subarray(0, 20));
header.writeUInt32LE(header.length + bytes.length + file.length - jsonEnd, 8);
header.writeUInt32LE(bytes.length, 12);
const model = Buffer.concat([header, bytes, file.subarray(jsonEnd)]);
const asset = await new GLTFLoader().parseAsync(Uint8Array.from(model).buffer, "");
const santa = new Santa(new Group(), asset);
santa.root.rotation.set(...ROTATION.map(MathUtils.degToRad));

const poses = names.map((clip) => {
  const action = santa.actions.get(clip);
  if (!action) throw Error(`Pose inconnue : ${clip}`);
  santa.mixer.stopAllAction();
  action.reset().play().paused = true;
  santa.update(0);
  santa.root.updateMatrixWorld(true);
  const mask = rasterize(santa.root);
  const contour = trace(expand(mask, Math.ceil(CLEARANCE * PIXELS_PER_UNIT)));
  if (contour.length < 3) throw Error(`Contour trop court pour ${clip}`);
  console.log(clip, contour.length, "points");
  return { clip, rotation: ROTATION, contour };
});

await writeFile(OUTPUT, JSON.stringify(poses, null, 2) + "\n");

function rasterize(root) {
  const pixels = new Uint8Array(SIZE * SIZE);
  const vertex = new Vector3();
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { index, attributes } = mesh.geometry;
    const projected = [];
    for (let i = 0; i < attributes.position.count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      projected.push([vertex.x * PIXELS_PER_UNIT + SIZE / 2, vertex.y * PIXELS_PER_UNIT + SIZE / 2]);
    }
    const count = index?.count ?? projected.length;
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [i, i + 1, i + 2].map(j => projected[index ? index.getX(j) : j]);
      const signedArea = side(a, b, ...c);
      if (Math.abs(signedArea) < 1e-6) continue;
      const sign = Math.sign(signedArea);
      const minX = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
      const maxX = Math.min(SIZE - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
      const minY = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
      const maxY = Math.min(SIZE - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
      for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
          const px = x + 0.5;
          const py = y + 0.5;
          if (sign * side(a, b, px, py) >= 0 && sign * side(b, c, px, py) >= 0 && sign * side(c, a, px, py) >= 0) {
            pixels[y * SIZE + x] = 1;
          }
        }
      }
    }
  });
  return pixels;
}

function side(a, b, x, y) {
  return (b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0]);
}

function expand(pixels, radius) {
  const expanded = pixels.slice();
  for (let y = radius; y < SIZE - radius; y++) {
    for (let x = radius; x < SIZE - radius; x++) {
      const i = y * SIZE + x;
      if (!pixels[i] || (pixels[i - 1] && pixels[i + 1] && pixels[i - SIZE] && pixels[i + SIZE])) continue;
      for (let dy = -radius; dy <= radius; dy++) {
        const extent = Math.floor(Math.sqrt(radius * radius - dy * dy));
        expanded.fill(1, i + dy * SIZE - extent, i + dy * SIZE + extent + 1);
      }
    }
  }
  return expanded;
}

function trace(pixels) {
  const stride = SIZE + 1;
  const edges = new Map();
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      if (!pixels[i]) continue;
      const a = y * stride + x;
      const b = a + 1;
      const c = b + stride;
      const d = a + stride;
      if (y === 0 || !pixels[i - SIZE]) edges.set(a, b);
      if (x === SIZE - 1 || !pixels[i + 1]) edges.set(b, c);
      if (y === SIZE - 1 || !pixels[i + SIZE]) edges.set(c, d);
      if (x === 0 || !pixels[i - 1]) edges.set(d, a);
    }
  }
  let outer = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    const loop = [];
    let vertex = start;
    while (edges.has(vertex)) {
      const x = (vertex % stride - SIZE / 2) / PIXELS_PER_UNIT;
      const y = (Math.floor(vertex / stride) - SIZE / 2) / PIXELS_PER_UNIT;
      loop.push([x, y]);
      const next = edges.get(vertex);
      edges.delete(vertex);
      vertex = next;
    }
    if (vertex === start && loop.length > outer.length) outer = loop;
  }
  if (!outer.length) return [];
  const midpoint = Math.floor(outer.length / 2);
  return [
    ...simplify(outer.slice(0, midpoint + 1)).slice(0, -1),
    ...simplify([...outer.slice(midpoint), outer[0]]).slice(0, -1),
  ].map(point => point.map(value => Number(value.toFixed(3))));
}

function simplify(polyline) {
  const a = polyline[0], b = polyline.at(-1);
  const dx = b[0] - a[0], dy = b[1] - a[1];
  let farthest = 0, split = 0;
  for (let i = 1; i < polyline.length - 1; i++) {
    const [x, y] = polyline[i];
    const t = MathUtils.clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    const distance = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    if (distance > farthest) {
      farthest = distance;
      split = i;
    }
  }
  if (farthest < 0.035) return [a, b];
  return [...simplify(polyline.slice(0, split + 1)).slice(0, -1), ...simplify(polyline.slice(split))];
}
