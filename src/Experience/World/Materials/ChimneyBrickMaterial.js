import { MeshStandardNodeMaterial } from "three/webgpu";
import {
  color,
  hash,
  mix,
  mx_noise_float,
  normalWorldGeometry,
  normalViewGeometry,
  positionGeometry,
  positionView,
  smoothstep,
  vec2,
} from "three/tsl";

const BRICK_WIDTH = 0.76;
const BRICK_HEIGHT = 0.31;
const JOINT = 0.019;
const RELIEF = 0.028;

export default function createChimneyBrickMaterial(scroll) {
  const material = new MeshStandardNodeMaterial();
  material.name = "Chimney | Sooty Brick";

  // Le plan local conserve la même taille de brique sur les quatre faces.
  const wallOffset = normalWorldGeometry.x.mul(4.7).add(normalWorldGeometry.y.mul(2.8));
  // positionGeometry (sommets non courbés) : le motif reste collé au mur malgré la courbure.
  const point = positionGeometry.xy.add(vec2(wallOffset, scroll));
  const brickSize = vec2(BRICK_WIDTH, BRICK_HEIGHT);
  const wear = mx_noise_float(point.mul(8));
  const course = point.y.add(wear.mul(0.026)).div(BRICK_HEIGHT);
  const halfBond = course.floor().mod(2).mul(0.5);
  const cells = vec2(point.x.add(wear.mul(0.029)).div(BRICK_WIDTH).add(halfBond), course);
  const brickId = cells.floor();
  const brickVariation = hash(brickId.dot(vec2(31, 173)).add(10000));

  // Distance aux coins arrondis pour le joint et le chanfrein.
  const corner = brickVariation.mul(0.026).add(0.012);
  const local = cells.fract().sub(0.5).abs().mul(brickSize);
  const edge = local.sub(brickSize.mul(0.5).sub(JOINT * 0.5)).add(corner);
  const inside = edge.max(0).length().add(edge.x.max(edge.y).min(0)).sub(corner).negate();
  const antialias = inside.fwidth().mul(0.7).max(0.001);
  const brick = smoothstep(antialias.negate(), antialias, inside);
  const bevel = smoothstep(0, 0.039, inside);

  const grainWidth = point.dFdx().length().max(point.dFdy().length());
  const grain = mx_noise_float(point.mul(43)).mul(smoothstep(0.014, 0.055, grainWidth).oneMinus());
  const soot = smoothstep(-0.15, 0.24, mx_noise_float(point.mul(vec2(0.62, 0.88))));
  const clay = mix(color("#613529"), color("#ab5b3e"), brickVariation);
  const wornClay = clay.mul(wear.mul(0.24).add(grain.mul(0.15)).add(0.97));
  const darkClay = mix(wornClay, color("#302931"), soot.mul(0.75));
  const mortar = color("#332626").mul(wear.mul(0.22).add(0.93));
  material.colorNode = mix(mortar, darkClay, brick);
  material.roughnessNode = mix(0.96, 0.81, brick).add(grain.mul(0.06));

  const visibleRelief = smoothstep(0.014, 0.075, grainWidth).oneMinus();
  const height = bevel.mul(brickVariation.mul(0.46).add(0.77)).mul(RELIEF)
    .add(grain.mul(0.0012)).add(wear.mul(0.0025)).mul(visibleRelief);
  material.normalNode = normalFromHeight(height);
  return material;
}

function normalFromHeight(height) {
  // Dérivées du relief procédural dans l’espace de la caméra.
  const normal = normalViewGeometry;
  const dx = positionView.dFdx();
  const dy = positionView.dFdy();
  const r1 = dy.cross(normal);
  const r2 = normal.cross(dx);
  const determinant = dx.dot(r1);
  const gradient = r1.mul(height.dFdx()).add(r2.mul(height.dFdy()));

  return normal.mul(determinant.abs().max(1e-8)).sub(gradient.mul(determinant.sign())).normalize();
}
