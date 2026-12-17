import { readFile, writeFile } from "node:fs/promises";
import { Group, MathUtils, Vector3 } from "three/webgpu";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { PLAYER_MAX_SCALE, PLAYER_MIN_SCALE } from "../src/Experience/Game/config.js";
import Santa from "../src/Experience/World/Santa.js";

const MODEL = new URL("../static/models/Santa/Santa Animated.glb", import.meta.url);
const OUTPUT = new URL("../src/Experience/Game/obstacle-poses.json", import.meta.url);
const CLEARANCE_OUTPUT = new URL("../src/Experience/Game/pose-clearance.json", import.meta.url);
const ROTATION = [0, 0, 0];
const CLEARANCE = 0.13;
const ANGLE_STEP = 0.5;
const MAX_SCALE_RATIO = PLAYER_MAX_SCALE / PLAYER_MIN_SCALE;
const args = process.argv.slice(2);
const clearanceOnly = args.includes("--clearance") || args.includes("--cheater-only");
const PIXELS_PER_UNIT = clearanceOnly ? 168 : 84;
const SIZE = clearanceOnly ? 768 : 320;
const names = args.filter((arg) => !["--clearance", "--cheater-only"].includes(arg));

if (!clearanceOnly && !names.length) throw Error("Provide pose names or use --clearance.");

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

if (clearanceOnly) {
  const poses = JSON.parse(await readFile(OUTPUT, "utf8"));
  const tables = poses.map((pose) => {
    const table = clearanceTable(pose);
    console.log(pose.clip, table.scaleRanges.length, "angles");
    const rows = [];
    for (let i = 0; i < table.scaleRanges.length; i += 12) {
      rows.push(`        ${table.scaleRanges.slice(i, i + 12).map((range) => JSON.stringify(range)).join(", ")}`);
    }
    return [
      `    "${pose.clip}": {`,
      `      "minZ": ${table.minZ},`,
      `      "maxZ": ${table.maxZ},`,
      '      "scaleRanges": [',
      rows.join(",\n"),
      "      ]",
      "    }",
    ].join("\n");
  });
  await writeFile(CLEARANCE_OUTPUT, `{\n  "angleStepDegrees": ${ANGLE_STEP},\n  "poses": {\n${tables.join(",\n")}\n  }\n}\n`);
} else {
  const poses = names.map((clip) => {
    const { mask } = rasterizePose(clip, ROTATION);
    const contour = trace(expand(mask, Math.ceil(CLEARANCE * PIXELS_PER_UNIT)));
    if (contour.length < 3) throw Error(`Contour trop court pour ${clip}`);
    console.log(clip, contour.length, "points");
    return { clip, rotation: ROTATION, contour };
  });
  await writeFile(OUTPUT, JSON.stringify(poses, null, 2) + "\n");
}

function rasterizePose(clip, rotation) {
  const action = santa.actions.get(clip);
  if (!action) throw Error(`Pose inconnue : ${clip}`);
  santa.mixer.stopAllAction();
  santa.root.rotation.set(...rotation.map(MathUtils.degToRad));
  action.reset().play().paused = true;
  santa.update(0);
  santa.root.updateMatrixWorld(true);
  return rasterize(santa.root);
}

function clearanceTable({ clip, rotation, contour }) {
  const { mask, radius, minZ, maxZ } = rasterizePose(clip, rotation);
  // Cover rotation within each bucket and the uncertainty from rasterizing the silhouette.
  const padding = Math.ceil(radius * PIXELS_PER_UNIT * MathUtils.degToRad(ANGLE_STEP / 2));
  const outlines = traceLoops(expand(mask, padding)).map((loop) => simplifyLoop(loop, 0.008));
  if (!outlines.length) throw Error(`Silhouette vide pour ${clip}`);
  const openingEdges = edgesOf(contour);
  const scaleRanges = Array.from({ length: 360 / ANGLE_STEP }, (_, i) => {
    const angle = MathUtils.degToRad(i * ANGLE_STEP);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const rotated = outlines.map((outline) => outline.map(([x, y]) => [x * cos - y * sin, x * sin + y * cos]));
    return findScaleRanges(rotated, contour, openingEdges);
  });
  return { minZ: Math.floor(minZ * 1000) / 1000, maxZ: Math.ceil(maxZ * 1000) / 1000, scaleRanges };
}

function edgesOf(outline) {
  return outline.map(([x, y], i) => {
    const [nextX, nextY] = outline[(i + 1) % outline.length];
    return [x, y, nextX - x, nextY - y];
  }).filter(([, , dx, dy]) => dx || dy);
}

function findScaleRanges(outlines, contour, openingEdges) {
  const modelEdges = outlines.flatMap(edgesOf);
  const contacts = [MAX_SCALE_RATIO];
  // Containment can only change when a vertex meets an edge of the other polygon.
  for (const [x, y] of outlines.flat()) addContacts(contacts, openingEdges, x, y, false);
  for (const [x, y] of contour) addContacts(contacts, modelEdges, x, y, true);
  contacts.sort((a, b) => a - b);

  const ranges = [];
  let start = 0;
  let clearFrom = null;
  for (const end of contacts) {
    if (end - start < 1e-8) continue;
    if (fitsOpening(outlines, modelEdges, openingEdges, (start + end) / 2)) {
      clearFrom ??= start;
    } else if (clearFrom !== null) {
      addRange(clearFrom, start);
      clearFrom = null;
    }
    start = end;
  }
  if (clearFrom !== null) addRange(clearFrom, start);
  return ranges;

  function addRange(from, to) {
    const min = Math.ceil(from * 1000) / 1000;
    const max = Math.floor(to * 1000) / 1000;
    if (max > min) ranges.push([min, max]);
  }
}

function addContacts(contacts, edges, x, y, inverse) {
  for (const [edgeX, edgeY, dx, dy] of edges) {
    const determinant = x * dy - y * dx;
    if (Math.abs(determinant) < 1e-10) continue;
    const alongEdge = (edgeX * y - edgeY * x) / determinant;
    if (alongEdge < -1e-8 || alongEdge > 1 + 1e-8) continue;
    const alongRay = (edgeX * dy - edgeY * dx) / determinant;
    if (alongRay <= 0) continue;
    const scale = inverse ? 1 / alongRay : alongRay;
    if (scale < MAX_SCALE_RATIO) contacts.push(scale);
  }
}

function fitsOpening(outlines, modelEdges, openingEdges, scale) {
  for (const [[x, y]] of outlines) {
    if (!isInsideOpening(openingEdges, x * scale, y * scale)) return false;
  }
  for (const [x, y, dx, dy] of modelEdges) {
    const ax = x * scale;
    const ay = y * scale;
    const bx = (x + dx) * scale;
    const by = (y + dy) * scale;
    for (const [cx, cy, ex, ey] of openingEdges) {
      if (Math.max(ax, bx) < Math.min(cx, cx + ex) || Math.min(ax, bx) > Math.max(cx, cx + ex)
        || Math.max(ay, by) < Math.min(cy, cy + ey) || Math.min(ay, by) > Math.max(cy, cy + ey)) continue;
      const mx = bx - ax;
      const my = by - ay;
      const offsetX = cx - ax;
      const offsetY = cy - ay;
      const determinant = mx * ey - my * ex;
      const alongOpening = offsetX * my - offsetY * mx;
      if (Math.abs(determinant) < 1e-10) {
        if (Math.abs(alongOpening) < 1e-10) return false;
        continue;
      }
      const t = (offsetX * ey - offsetY * ex) / determinant;
      const u = alongOpening / determinant;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) return false;
    }
  }
  return true;
}

function isInsideOpening(edges, x, y) {
  let inside = false;
  for (const [ax, ay, dx, dy] of edges) {
    if ((ay > y) !== (ay + dy > y) && x < ax + dx * (y - ay) / dy) inside = !inside;
  }
  return inside;
}

function rasterize(root) {
  const pixels = new Uint8Array(SIZE * SIZE);
  const vertex = new Vector3();
  let radius = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;
  root.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const { index, attributes } = mesh.geometry;
    const projected = [];
    for (let i = 0; i < attributes.position.count; i++) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      radius = Math.max(radius, Math.hypot(vertex.x, vertex.y));
      minZ = Math.min(minZ, vertex.z);
      maxZ = Math.max(maxZ, vertex.z);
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
  return { mask: pixels, radius, minZ, maxZ };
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
  const outer = traceLoops(pixels).reduce((largest, loop) => loop.length > largest.length ? loop : largest, []);
  return outer.length ? simplifyLoop(outer, 0.035) : [];
}

function traceLoops(pixels) {
  const stride = SIZE + 1;
  const edges = new Map();
  function addEdge(from, to) {
    if (!edges.has(from)) edges.set(from, []);
    edges.get(from).push(to);
  }

  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const i = y * SIZE + x;
      if (!pixels[i]) continue;
      const a = y * stride + x;
      const b = a + 1;
      const c = b + stride;
      const d = a + stride;
      if (y === 0 || !pixels[i - SIZE]) addEdge(a, b);
      if (x === SIZE - 1 || !pixels[i + 1]) addEdge(b, c);
      if (y === SIZE - 1 || !pixels[i + SIZE]) addEdge(c, d);
      if (x === 0 || !pixels[i - 1]) addEdge(d, a);
    }
  }
  const loops = [];
  while (edges.size) {
    const start = edges.keys().next().value;
    const loop = [];
    let vertex = start;
    let direction = 0;
    do {
      const x = (vertex % stride - SIZE / 2) / PIXELS_PER_UNIT;
      const y = (Math.floor(vertex / stride) - SIZE / 2) / PIXELS_PER_UNIT;
      loop.push([x, y]);
      const exits = edges.get(vertex);
      const left = direction === 1 ? stride : direction === stride ? -1 : direction === -1 ? -stride : 1;
      const index = Math.max(0, exits.indexOf(vertex + left));
      const [next] = exits.splice(index, 1);
      if (!exits.length) edges.delete(vertex);
      direction = next - vertex;
      vertex = next;
    } while (vertex !== start);
    loops.push(loop);
  }
  return loops;
}

function simplifyLoop(loop, tolerance) {
  const midpoint = Math.floor(loop.length / 2);
  return [
    ...simplify(loop.slice(0, midpoint + 1), tolerance).slice(0, -1),
    ...simplify([...loop.slice(midpoint), loop[0]], tolerance).slice(0, -1),
  ].map(point => point.map(value => Number(value.toFixed(3))));
}

function simplify(polyline, tolerance) {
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
  if (farthest < tolerance) return [a, b];
  return [...simplify(polyline.slice(0, split + 1), tolerance).slice(0, -1), ...simplify(polyline.slice(split), tolerance)];
}
