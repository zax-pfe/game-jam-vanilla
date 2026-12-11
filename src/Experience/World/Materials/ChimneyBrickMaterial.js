import {
  MirroredRepeatWrapping,
  NoColorSpace,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
} from "three/webgpu";
import {
  Break,
  Fn,
  If,
  Loop,
  float,
  mix,
  mx_noise_float,
  normalMap,
  normalViewGeometry,
  normalWorldGeometry,
  positionGeometry,
  positionView,
  positionViewDirection,
  smoothstep,
  tangentGeometry,
  tangentView,
  texture,
  vec2,
  vec3,
} from "three/tsl";

const BRICK_SCALE = 1.8;
const TILE_WIDTH = 3.8;
const TILE_HEIGHT = 3.72;
const PARALLAX_DEPTH = 0.052;
const PARALLAX_STEPS = 20;

export default async function loadChimneyBrickTextures(material, { scroll = 0, parallax, brickScale = BRICK_SCALE } = {}) {
  const loader = new TextureLoader().setPath(import.meta.env.BASE_URL + "textures/chimney/");
  const maps = await Promise.allSettled([
    loader.loadAsync("brick-base-color-dark.webp"),
    loader.loadAsync("brick-normal-opengl.webp"),
    ...(parallax ? [loader.loadAsync("brick-height.webp")] : []),
  ]);

  const failed = maps.find((map) => map.status === "rejected");
  if (failed) {
    for (const map of maps) {
      if (map.status === "fulfilled") map.value.dispose();
    }
    throw failed.reason;
  }

  const [baseColor, normals, height] = maps.map((map) => map.value);
  for (const map of [baseColor, normals, height].filter(Boolean)) {
    map.wrapS = RepeatWrapping;
    map.wrapT = MirroredRepeatWrapping;
    map.colorSpace = NoColorSpace;
    map.anisotropy = map === height ? 1 : 8;
  }
  baseColor.colorSpace = SRGBColorSpace;

  // La tuile contient cinq briques par rangée et douze rangées.
  const tileSize = vec2(TILE_WIDTH * brickScale, TILE_HEIGHT * brickScale);
  // positionGeometry (sommets non courbés) : le motif reste collé au mur malgré la courbure.
  const point = positionGeometry.xy.add(vec2(0, scroll));
  const baseUv = point.div(tileSize).add(vec2(0.25, 0.125));
  const dx = baseUv.dFdx();
  const dy = baseUv.dFdy();
  const displacedUv = height ? parallaxOcclusion(height, baseUv, tileSize, dx, dy, parallax) : baseUv;

  // Les grandes taches de suie varient d’une paroi à l’autre.
  const wallOffset = normalWorldGeometry.x.mul(4.7).add(normalWorldGeometry.y.mul(2.8));
  const sootPosition = point.add(vec2(wallOffset, 0)).mul(vec2(0.62, 0.88));
  const soot = smoothstep(-0.15, 0.24, mx_noise_float(sootPosition));
  material.colorNode = texture(baseColor, displacedUv).grad(dx, dy).rgb.mul(soot.mul(0.38).oneMinus());
  // Le miroir garde la hauteur continue. Inverser le canal vert sur les tuiles retournées.
  const mappedNormal = texture(normals, displacedUv).grad(dx, dy).rgb;
  const tileV = displacedUv.y.fract();
  const direction = displacedUv.y.floor().mod(2).mul(-2).add(1);
  const seamFade = smoothstep(0, 0.008, tileV.min(tileV.oneMinus()));
  const normalY = mappedNormal.g.sub(0.5).mul(direction).mul(seamFade).add(0.5);
  material.normalNode = normalMap(vec3(mappedNormal.r, normalY, mappedNormal.b), vec2(0.8));
  material.addEventListener("dispose", () => {
    baseColor.dispose();
    normals.dispose();
    height?.dispose();
  });
  material.needsUpdate = true;
}

function parallaxOcclusion(heightMap, baseUv, tileSize, dx, dy, enabled) {
  return Fn(() => {
    const uv = baseUv.toVar();
    const normal = normalViewGeometry;
    const tangent = tangentView;
    const bitangent = normal.cross(tangent).mul(tangentGeometry.w).normalize();
    const viewCos = positionViewDirection.dot(normal);
    const faceFade = smoothstep(0.08, 0.24, viewCos);
    const distanceFade = smoothstep(5, 12, positionView.length()).oneMinus();
    const strength = faceFade.mul(distanceFade).toVar();

    // Calculer les gradients avant le branchement pour conserver les bons mipmaps.
    const gradX = dx.toVar();
    const gradY = dy.toVar();
    const depthAt = (coords) => {
      const relief = texture(heightMap, coords).grad(gradX, gradY).r;
      return smoothstep(0.10, 0.84, relief).oneMinus();
    };

    If(enabled.and(strength.greaterThan(0.001)), () => {
      const view = vec2(positionViewDirection.dot(tangent), positionViewDirection.dot(bitangent));
      const layerStep = 1 / PARALLAX_STEPS;
      const uvStep = view.mul(PARALLAX_DEPTH * layerStep).mul(strength)
        .div(tileSize.mul(viewCos.max(0.24))).toVar();

      const previousUv = uv.toVar();
      const depth = float(0).toVar();
      const previousDifference = float(0).toVar();
      const difference = depthAt(uv).toVar();

      // Chercher l’intersection entre le rayon et le relief de la brique.
      Loop(PARALLAX_STEPS, () => {
        If(difference.lessThanEqual(0), () => Break());
        previousUv.assign(uv);
        previousDifference.assign(difference);
        uv.subAssign(uvStep);
        depth.addAssign(layerStep);
        difference.assign(depthAt(uv).sub(depth));
      });

      const weight = previousDifference.div(previousDifference.sub(difference).max(0.0001)).clamp(0, 1);
      uv.assign(mix(previousUv, uv, weight));
    });

    return uv;
  })();
}
