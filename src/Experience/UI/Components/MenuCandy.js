import { UI_COLORS } from "../colors.js";
import { MENU_OUTLINE_WIDTH, paintMenuLayers } from "./hudStyle.js";

const CANDY_CANE = [
  "..WWrr...", ".WWrrWW..", "WWr...WW.", "rrW...rr.", ".W....Wr.",
  "......WW.", "......rr.", "......rW.", "......WW.", "......rr.",
  "......rW.", "......WW.", "......r..",
];
const PIXEL = 4;
const WIDTH = CANDY_CANE[0].length;
const HEIGHT = CANDY_CANE.length;

const silhouette = new Path2D();
const red = new Path2D();
for (const [row, pixels] of CANDY_CANE.entries()) {
  for (const [column, pixel] of [...pixels].entries()) {
    if (pixel === ".") continue;
    silhouette.rect(column - WIDTH / 2, row - HEIGHT / 2, 1, 1);
    if (pixel === "r") red.rect(column - WIDTH / 2, row - HEIGHT / 2, 1, 1);
  }
}

export function drawCandyCane(ctx, x, y, direction) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(PIXEL * direction, PIXEL);
  ctx.lineJoin = "round";
  paintMenuLayers(ctx, {
    face: UI_COLORS.cream,
    edge: UI_COLORS["action-gold-edge"],
    depth: UI_COLORS["action-gold-depth"],
    width: MENU_OUTLINE_WIDTH / PIXEL,
  }, (dx, dy) => {
    ctx.save();
    ctx.translate(dx * direction, dy);
    ctx.stroke(silhouette);
    ctx.restore();
  }, (dx, dy) => {
    ctx.save();
    ctx.translate(dx * direction, dy);
    ctx.fill(silhouette);
    ctx.restore();
  });
  ctx.fillStyle = "#b94c55";
  ctx.fill(red);
  ctx.restore();
}

export function createCandyCaneImage(direction) {
  const margin = 10;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH * PIXEL + 2 * margin;
  canvas.height = HEIGHT * PIXEL + 2 * margin;
  drawCandyCane(canvas.getContext("2d"), canvas.width / 2, canvas.height / 2, direction);
  return canvas.toDataURL();
}
