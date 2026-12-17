import {
  BoxGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  MeshStandardNodeMaterial,
  PlaneGeometry,
  PointLight,
  Vector2,
} from "three/webgpu";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";
import { bumpMap, color, mx_noise_float, positionWorld, smoothstep, uniform } from "three/tsl";
import applyChimneyBrickTextures from "./Materials/ChimneyBrickMaterial.js";

// Dimensions en mètres.
export const CHIMNEY_X = -0.14;
const OPENING = [0.63, 0.5];
const BODY = [0.98, 0.83];
const CAP = [1.12, 0.96];
const ROOF = [34, 18];
const ROOF_PITCH = 0.085;
const WALL_TOP = 0.65;
const CAP_HEIGHT = 0.1;

/**
 * `items` fournit les textures préchargées et `decor` contient les modèles du GLB.
 * Renvoie le groupe du toit ; `roof.userData.santaShadow` contient les uniforms de l'ombre
 * du Père Noël peinte sur la neige (réglables dans le debug de l'intro).
 */
export default function addChimneyRoof(scene, santaX, santaZ, items, decor) {
  const roof = new Group();
  roof.name = "Snowy Chimney Roof";
  roof.position.x = CHIMNEY_X;
  scene.add(roof);

  const brick = new MeshStandardNodeMaterial({ color: 0x51332e, roughness: 0.88 });
  const stone = new MeshStandardMaterial({ color: 0x4e5662, roughness: 0.92 });
  const interior = new MeshBasicMaterial({ color: 0x000000, toneMapped: false });
  const snow = new MeshStandardNodeMaterial({ color: 0xe7eff8, roughness: 0.92 });
  snow.normalNode = bumpMap(mx_noise_float(positionWorld.mul(46)), 0.012);
  const frontShade = smoothstep(0, 8, positionWorld.z).mul(0.38);
  const underCap = smoothstep(0.18, 0.65, positionWorld.y).oneMinus();
  const nearChimney = smoothstep(0.42, 1.16, positionWorld.x.sub(CHIMNEY_X).abs())
    .oneMinus()
    .mul(smoothstep(0.29, 1.14, positionWorld.z.abs()).oneMinus());
  // Ombre du Père Noël : tache sombre peinte dans la neige (pas une vraie ombre portée).
  const shadow = {
    center: uniform(new Vector2(santaX - 0.13, santaZ + 0.11)), // position X / Z dans le monde
    stretch: uniform(new Vector2(0.34, 0.71)), // > 1 : ombre plus courte sur cet axe
    inner: uniform(0.36), // rayon où l'ombre est la plus foncée
    outer: uniform(1.11), // rayon où elle a disparu
    strength: uniform(0.56), // opacité au centre (0 : pas d'ombre)
  };
  roof.userData.santaShadow = shadow;
  const santaDistance = positionWorld.xz.sub(shadow.center).mul(shadow.stretch).length();
  const santaShadow = smoothstep(shadow.inner, shadow.outer, santaDistance).oneMinus().mul(shadow.strength);
  snow.colorNode = color(0xc5d8ef).mul(
    frontShade
      .add(nearChimney.mul(0.52))
      .mul(underCap)
      .oneMinus()
      .mul(santaShadow.mul(underCap).oneMinus()),
  );

  const addWalls = ([width, depth], bottom, inside) => {
    const height = WALL_TOP + (inside ? CAP_HEIGHT : 0) - bottom;
    const sides = [
      [width, 0, depth / 2, 0],
      [width, 0, -depth / 2, Math.PI],
      [depth, width / 2, 0, Math.PI / 2],
      [depth, -width / 2, 0, -Math.PI / 2],
    ];
    for (const [span, x, z, angle] of sides) {
      const wall = new Mesh(new PlaneGeometry(span, height), inside ? interior : brick);
      wall.position.set(x, bottom + height / 2, z);
      wall.rotation.y = angle + (inside ? Math.PI : 0);
      roof.add(wall);
    }
  };

  addWalls(BODY, -0.16, false);
  // Léger retrait vers l'intérieur pour couvrir le chant du couronnement sans chevaucher ses faces.
  addWalls(OPENING.map((span) => span - 0.002), -2.2, true);
  addBox(roof, interior, ...OPENING, 0, -2.24, 0, 0.08);

  const noise = new ImprovedNoise();
  const addSnowRing = (outer, hole, y, thickness, pitch = 0) => {
    const strips = ringStrips(outer, hole);
    const [[, end, , firstZ], [, , , lastZ], [side, , firstX], [, , lastX]] = strips;
    const patches = [
      ...strips.slice(2),
      ...[firstZ, lastZ].flatMap((z) => [
        [side, end, lastX, z],
        [hole[0], end, 0, z],
        [side, end, firstX, z],
      ]),
    ];
    const heightAt = (x, z) => {
      const edge = Math.min(outer[0] / 2 - Math.abs(x), outer[1] / 2 - Math.abs(z));
      const lip = Math.max(Math.abs(x) - hole[0] / 2, Math.abs(z) - hole[1] / 2);
      const coverage = Math.min(1, Math.max(0, Math.min(edge, lip)) * 14);
      const drift = noise.noise(x * 0.9, z * 0.9, 0.7);
      const detail = noise.noise(x * 3.4, z * 3.4, 2.1);
      return (
        y -
        Math.abs(z) * pitch +
        0.001 +
        coverage * thickness * (0.65 + drift * 0.7 + detail * 0.18)
      );
    };

    for (const [width, depth, x, z] of patches) {
      const segmentsX = Math.ceil(width * 6);
      const segmentsZ = 2 * Math.ceil(depth * 3);
      const geometry = new PlaneGeometry(width, depth, segmentsX, segmentsZ);
      geometry.rotateX(-Math.PI / 2);
      geometry.translate(x, y, z);
      const { position, normal } = geometry.attributes;
      const step = 0.015;
      for (let i = 0; i < position.count; i++) {
        const px = position.getX(i);
        const pz = position.getZ(i);
        position.setY(i, heightAt(px, pz));

        const nx = heightAt(px - step, pz) - heightAt(px + step, pz);
        const nz = heightAt(px, pz - step) - heightAt(px, pz + step);
        const length = Math.hypot(nx, 2 * step, nz);
        normal.setXYZ(i, nx / length, (2 * step) / length, nz / length);
      }
      roof.add(new Mesh(geometry, snow));
    }
  };

  for (const [width, depth, x, z] of ringStrips(ROOF, OPENING)) {
    addBox(roof, stone, width, depth, x, -0.12, z, 0.24, ROOF_PITCH);
  }
  for (const [width, depth, x, z] of ringStrips(CAP, OPENING)) {
    addBox(roof, stone, width, depth, x, WALL_TOP + CAP_HEIGHT / 2, z, CAP_HEIGHT);
  }

  addSnowRing(ROOF, BODY, 0, 0.12, ROOF_PITCH);
  addSnowRing(CAP, OPENING, WALL_TOP + CAP_HEIGHT, 0.055);

  const garland = decor?.getObjectByName("hooks_01_lit");
  if (garland) {
    // Le GLB a sa normale de fixation en +X. La façade de la cheminée regarde +Z.
    garland.rotation.y = -Math.PI / 2;
    garland.scale.setScalar(0.43);
    garland.position.set(0.015, WALL_TOP - 0.085, BODY[1] / 2 + 0.008);
    roof.add(garland);

    const glow = new PointLight(0xffa45a, 0.28, 0.8);
    glow.position.set(0, WALL_TOP - 0.14, BODY[1] / 2 + 0.19);
    roof.add(glow);
  }

  if (applyChimneyBrickTextures(brick, items, { brickScale: 0.33 })) {
    brick.colorNode = brick.colorNode.mul(2.8);
  } else {
    console.warn("Textures de la cheminée d’intro indisponibles : couleur unie.");
  }
  return roof;
}

function ringStrips([width, depth], [holeWidth, holeDepth]) {
  const side = (width - holeWidth) / 2;
  const end = (depth - holeDepth) / 2;
  return [
    [width, end, 0, (depth + holeDepth) / 4],
    [width, end, 0, -(depth + holeDepth) / 4],
    [side, holeDepth, (width + holeWidth) / 4, 0],
    [side, holeDepth, -(width + holeWidth) / 4, 0],
  ];
}

function addBox(parent, material, width, depth, x, y, z, height, pitch = 0) {
  const geometry = new BoxGeometry(width, height, depth, 1, 1, pitch ? 2 : 1);
  if (pitch) {
    const points = geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      points.setY(i, points.getY(i) - Math.abs(z + points.getZ(i)) * pitch);
    }
    geometry.computeVertexNormals();
  }
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
}
