import {
  MeshStandardNodeMaterial,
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
  positionLocal,
  positionView,
  positionViewDirection,
  smoothstep,
  tangentGeometry,
  tangentView,
  texture,
  vec2,
} from "three/tsl";

const TILE_WIDTH = 3.8;
const TILE_HEIGHT = 3.72;
const PARALLAX_DEPTH = 0.052;
const PARALLAX_STEPS = 20;

export default async function createTexturedChimneyBrickMaterial(scroll) {
  const loader = new TextureLoader().setPath(import.meta.env.BASE_URL + "textures/chimney/");
  const maps = await Promise.allSettled([
    loader.loadAsync("brick-base-color.png"),
    loader.loadAsync("brick-normal-opengl.png"),
    loader.loadAsync("brick-height.png"),
  ]);

  const failed = maps.find((map) => map.status === "rejected");
  if (failed) {
    for (const map of maps) {
      if (map.status === "fulfilled") map.value.dispose();
    }
    throw failed.reason;
  }

  const [baseColor, normals, height] = maps.map((map) => map.value);
  for (const map of [baseColor, normals, height]) {
    map.wrapS = map.wrapT = RepeatWrapping;
    map.colorSpace = NoColorSpace;
    map.anisotropy = map === height ? 1 : 8;
  }
  baseColor.colorSpace = SRGBColorSpace;

  // La tuile contient cinq briques par rangée et douze rangées.
  const tileSize = vec2(TILE_WIDTH, TILE_HEIGHT);
  const point = positionLocal.xy.add(vec2(0, scroll));
  const baseUv = point.div(tileSize).add(vec2(0.25, 0.125));
  const dx = baseUv.dFdx();
  const dy = baseUv.dFdy();
  const displacedUv = parallaxOcclusion(height, baseUv, tileSize, dx, dy);

  const material = new MeshStandardNodeMaterial({ roughness: 0.88 });
  material.name = "Chimney | Textured Brick POM";
  // Les grandes taches de suie varient d’une paroi à l’autre.
  const wallOffset = normalWorldGeometry.x.mul(4.7).add(normalWorldGeometry.y.mul(2.8));
  const sootPosition = point.add(vec2(wallOffset, 0)).mul(vec2(0.62, 0.88));
  const soot = smoothstep(-0.15, 0.24, mx_noise_float(sootPosition));
  material.colorNode = texture(baseColor, displacedUv).grad(dx, dy).rgb.mul(soot.mul(0.38).oneMinus());
  material.normalNode = normalMap(texture(normals, displacedUv).grad(dx, dy).rgb, vec2(0.8));
  material.addEventListener("dispose", () => {
    baseColor.dispose();
    normals.dispose();
    height.dispose();
  });
  return material;
}

function parallaxOcclusion(heightMap, baseUv, tileSize, dx, dy) {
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

    If(strength.greaterThan(0.001), () => {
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
