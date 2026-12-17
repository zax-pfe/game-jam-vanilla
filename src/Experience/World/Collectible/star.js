import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Sprite,
  SpriteNodeMaterial,
} from "three/webgpu";
import { texture, uniform, vec4 } from "three/tsl";
import { markSharedAsset } from "../../Assets/disposeAssets.js";

/**
 * L'étoile discrète derrière les objets rares (shot, bouteille) : façon Subway Surfers, en beaucoup plus doux.
 * 4 grandes branches fines, 4 petites entre elles, un cœur flou. Elle prend la couleur du rôle de l'objet.
 */
export const STAR = {
  size: 1.25,
  strength: 0.55,
  spin: 0.6,
  breathe: 0.08,
};

let starMap = null;

/** Dessinée une seule fois, partagée par toutes les étoiles. */
function getStarMap() {
  if (starMap) return starMap;
  const canvas = document.createElement("canvas");
  const s = (canvas.width = canvas.height = 256);
  const ctx = canvas.getContext("2d");
  const c = s / 2;
  const core = ctx.createRadialGradient(c, c, 0, c, c, s * 0.22);
  core.addColorStop(0, "rgba(255,255,255,0.7)");
  core.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, s, s);
  const ray = (angle, length, width, alpha) => {
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(angle);
    const gradient = ctx.createLinearGradient(0, 0, length, 0);
    gradient.addColorStop(0, `rgba(255,255,255,${alpha})`);
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(0, -width);
    ctx.lineTo(length, 0);
    ctx.lineTo(0, width);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  for (let i = 0; i < 4; i++) ray((i * Math.PI) / 2, s * 0.48, s * 0.05, 0.55); // grandes branches
  for (let i = 0; i < 4; i++)
    ray((i * Math.PI) / 2 + Math.PI / 4, s * 0.26, s * 0.035, 0.35); // petites
  starMap = new CanvasTexture(canvas);
  starMap.colorSpace = "srgb";
  return starMap;
}

/** Une étoile de cette couleur (celle du rôle : cyan = temps, vert = vie). */
export function createStar(color) {
  const material = new SpriteNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });
  const map = texture(getStarMap());
  const tint = new Color(color)
    .lerp(new Color("#ffffff"), 0.35)
    .multiplyScalar(STAR.strength);
  material.colorNode = vec4(map.rgb.mul(uniform(tint)), map.a);
  const star = new Sprite(material);
  // Three.js partage cette géométrie entre tous les sprites : une partie détruite ne doit pas la libérer.
  markSharedAsset(star.geometry);
  return star;
}
