import axisA from "axis-api/src/templates/icons/icon-a.html?raw";
import { UI_COLORS } from "../colors.js";
import { MENU_GOLD_STOPS, paintMenuLayers } from "./hudStyle.js";

export const CONFIRM_ICON = '<span class="hud__axis-icon" aria-hidden="true"></span>';

const goldStops = MENU_GOLD_STOPS.map(([offset, color]) => `<stop offset="${offset}" stop-color="${color}"/>`).join("");
const goldIcon = axisA
  .replace("<path ", `<defs><linearGradient id="gold" x2="0%" y2="100%">${goldStops}</linearGradient></defs><path `)
  .replace('fill="white"', 'fill="url(#gold)"');
export const GOLD_CONFIRM_ICON_URL = `url("data:image/svg+xml,${encodeURIComponent(goldIcon)}")`;

const icon = new DOMParser().parseFromString(axisA, "image/svg+xml").documentElement;
const iconPath = new Path2D(icon.querySelector("path").getAttribute("d"));
// Cercler le logo sans épaissir les ouvertures de la lettre.
const iconRim = new Path2D();
iconRim.arc(21, 21, 21, 0, Math.PI * 2);

export function drawConfirmIcon(ctx, x, y, size, outlineWidth) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 42, size / 42);
  const face = ctx.createLinearGradient(0, 0, 0, 42);
  for (const [stop, color] of MENU_GOLD_STOPS) face.addColorStop(stop, color);
  paintMenuLayers(ctx, {
    face,
    edge: UI_COLORS["action-gold-edge"],
    depth: UI_COLORS["action-gold-depth"],
    width: outlineWidth * 42 / size,
  }, (dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.stroke(iconRim);
    ctx.restore();
  }, (dx, dy) => {
    ctx.save();
    ctx.translate(dx, dy);
    ctx.fill(iconPath);
    ctx.restore();
  });
  ctx.restore();
}
