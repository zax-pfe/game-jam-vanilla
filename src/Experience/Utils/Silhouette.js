import * as THREE from "three/webgpu";

/**
 * Calcule le contour 2D (plan XY) d'un objet 3D vu de face, dans l'espace monde.
 * Sert a decouper le trou des obstacles a la forme exacte du personnage dans sa pose.
 *
 * Etapes : projection des triangles sur XY -> rasterisation dans une grille
 * -> dilatation (marge) -> trace du contour exterieur -> simplification.
 *
 * @param {THREE.Object3D} object
 * @param {{ resolution?: number, margin?: number }} options
 *   resolution : nombre de cellules sur la plus grande dimension
 *   margin     : marge ajoutee autour de la silhouette (unites monde)
 * @returns {THREE.Vector2[]} polygone ferme (sans repetition du 1er point)
 */
export function computeSilhouette(object, { resolution = 128, margin = 0.06 } = {}) {
  object.updateMatrixWorld(true);

  // 1. Triangles projetes sur XY
  const triangles = [];
  const v = new THREE.Vector3();
  const min = new THREE.Vector2(Infinity, Infinity);
  const max = new THREE.Vector2(-Infinity, -Infinity);

  object.traverse((child) => {
    if (!child.isMesh || !child.visible) return;
    const geometry = child.geometry;
    const count = geometry.attributes.position.count;
    const points = new Float32Array(count * 2);

    for (let i = 0; i < count; i++) {
      // getVertexPosition applique le skinning (pose courante) pour les SkinnedMesh
      child.getVertexPosition(i, v);
      v.applyMatrix4(child.matrixWorld);
      points[i * 2] = v.x;
      points[i * 2 + 1] = v.y;
      min.x = Math.min(min.x, v.x);
      min.y = Math.min(min.y, v.y);
      max.x = Math.max(max.x, v.x);
      max.y = Math.max(max.y, v.y);
    }

    const index = geometry.index;
    const triangleCount = index ? index.count / 3 : count / 3;
    for (let t = 0; t < triangleCount; t++) {
      const a = index ? index.getX(t * 3) : t * 3;
      const b = index ? index.getX(t * 3 + 1) : t * 3 + 1;
      const c = index ? index.getX(t * 3 + 2) : t * 3 + 2;
      triangles.push(points, a, b, c);
    }
  });

  // 2. Grille couvrant la silhouette + marge
  const padding = margin * 2;
  const originX = min.x - padding;
  const originY = min.y - padding;
  const extent = Math.max(max.x - min.x, max.y - min.y) + padding * 2;
  const cell = extent / resolution;
  const width = Math.ceil((max.x - min.x + padding * 2) / cell) + 2;
  const height = Math.ceil((max.y - min.y + padding * 2) / cell) + 2;
  let grid = new Uint8Array(width * height);

  const toI = (x) => Math.floor((x - originX) / cell);
  const toJ = (y) => Math.floor((y - originY) / cell);
  const mark = (i, j) => {
    if (i >= 0 && j >= 0 && i < width && j < height) grid[j * width + i] = 1;
  };

  for (let t = 0; t < triangles.length; t += 4) {
    const p = triangles[t];
    const ax = p[triangles[t + 1] * 2], ay = p[triangles[t + 1] * 2 + 1];
    const bx = p[triangles[t + 2] * 2], by = p[triangles[t + 2] * 2 + 1];
    const cx = p[triangles[t + 3] * 2], cy = p[triangles[t + 3] * 2 + 1];

    // Les sommets eux-memes (petits triangles plus fins qu'une cellule)
    mark(toI(ax), toJ(ay));
    mark(toI(bx), toJ(by));
    mark(toI(cx), toJ(cy));

    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (Math.abs(area) < 1e-12) continue;

    const i0 = toI(Math.min(ax, bx, cx)), i1 = toI(Math.max(ax, bx, cx));
    const j0 = toJ(Math.min(ay, by, cy)), j1 = toJ(Math.max(ay, by, cy));
    for (let j = j0; j <= j1; j++) {
      const y = originY + (j + 0.5) * cell;
      for (let i = i0; i <= i1; i++) {
        const x = originX + (i + 0.5) * cell;
        const w0 = (bx - x) * (cy - y) - (by - y) * (cx - x);
        const w1 = (cx - x) * (ay - y) - (cy - y) * (ax - x);
        const w2 = (ax - x) * (by - y) - (ay - y) * (bx - x);
        const inside = area > 0 ? w0 >= 0 && w1 >= 0 && w2 >= 0 : w0 <= 0 && w1 <= 0 && w2 <= 0;
        if (inside) mark(i, j);
      }
    }
  }

  // 3. Dilatation circulaire de `margin`
  const radius = Math.max(1, Math.round(margin / cell));
  const dilated = new Uint8Array(width * height);
  for (let j = 0; j < height; j++) {
    for (let i = 0; i < width; i++) {
      if (!grid[j * width + i]) continue;
      for (let dj = -radius; dj <= radius; dj++) {
        for (let di = -radius; di <= radius; di++) {
          if (di * di + dj * dj > radius * radius) continue;
          const ni = i + di, nj = j + dj;
          if (ni >= 0 && nj >= 0 && ni < width && nj < height) dilated[nj * width + ni] = 1;
        }
      }
    }
  }
  grid = dilated;

  // 4. Contour exterieur (Moore neighbor tracing)
  const filled = (i, j) => i >= 0 && j >= 0 && i < width && j < height && grid[j * width + i] === 1;
  // Sens horaire avec y vers le haut : W, NW, N, NE, E, SE, S, SW
  const dirs = [[-1, 0], [-1, 1], [0, 1], [1, 1], [1, 0], [1, -1], [0, -1], [-1, -1]];
  const dirIndex = (di, dj) => dirs.findIndex(([x, y]) => x === di && y === dj);

  let start = null;
  for (let j = 0; j < height && !start; j++)
    for (let i = 0; i < width && !start; i++) if (filled(i, j)) start = [i, j];
  if (!start) return [];

  const contour = [start];
  let [pi, pj] = start;
  let back = 0; // direction de p vers la cellule vide precedente (W au depart)
  for (let guard = 0; guard < width * height * 4; guard++) {
    let found = false;
    for (let k = 1; k <= 8; k++) {
      const d = (back + k) % 8;
      const ci = pi + dirs[d][0], cj = pj + dirs[d][1];
      if (!filled(ci, cj)) continue;
      const prev = dirs[(d + 7) % 8];
      const prevI = pi + prev[0], prevJ = pj + prev[1];
      pi = ci;
      pj = cj;
      back = dirIndex(prevI - pi, prevJ - pj);
      found = true;
      break;
    }
    if (!found || (pi === start[0] && pj === start[1])) break;
    contour.push([pi, pj]);
  }

  // 5. Cellules -> coordonnees monde, puis simplification
  const points = contour.map(
    ([i, j]) => new THREE.Vector2(originX + (i + 0.5) * cell, originY + (j + 0.5) * cell),
  );
  return simplifyClosed(points, cell * 0.75);
}

/** Douglas-Peucker sur un polygone ferme. */
function simplifyClosed(points, epsilon) {
  if (points.length < 4) return points;

  // Coupe le polygone en deux au point le plus eloigne du premier
  let far = 0;
  let farDistance = -1;
  for (let i = 1; i < points.length; i++) {
    const d = points[i].distanceToSquared(points[0]);
    if (d > farDistance) {
      farDistance = d;
      far = i;
    }
  }
  const first = simplifyOpen(points.slice(0, far + 1), epsilon);
  const second = simplifyOpen([...points.slice(far), points[0]], epsilon);
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

function simplifyOpen(points, epsilon) {
  if (points.length < 3) return points;
  const a = points[0];
  const b = points[points.length - 1];
  let index = 0;
  let maxDistance = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i], a, b);
    if (d > maxDistance) {
      maxDistance = d;
      index = i;
    }
  }
  if (maxDistance <= epsilon) return [a, b];
  const left = simplifyOpen(points.slice(0, index + 1), epsilon);
  const right = simplifyOpen(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  let t = lengthSq === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}
