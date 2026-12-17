import { UI_COLORS } from "../colors.js";

const CANDY_CANE = [
  "..WWrr...", ".WWrrWW..", "WWr...WW.", "rrW...rr.", ".W....Wr.",
  "......WW.", "......rr.", "......rW.", "......WW.", "......rr.",
  "......rW.", "......WW.", "......r..",
];

export function drawCandyCane(ctx, x, y, direction) {
  const white = new Path2D();
  const red = new Path2D();
  for (const [row, pixels] of CANDY_CANE.entries()) {
    for (const [column, pixel] of [...pixels].entries()) {
      if (pixel === ".") continue;
      const path = pixel === "W" ? white : red;
      path.rect(column - pixels.length / 2, row - CANDY_CANE.length / 2, 1, 1);
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(4 * direction, 4);
  ctx.strokeStyle = UI_COLORS.ink;
  ctx.lineWidth = 0.9;
  ctx.stroke(white);
  ctx.stroke(red);
  ctx.fillStyle = UI_COLORS.cream;
  ctx.fill(white);
  ctx.fillStyle = "#b94c55";
  ctx.fill(red);
  ctx.restore();
}

export function createCandyCaneImage() {
  const canvas = document.createElement("canvas");
  canvas.width = (CANDY_CANE[0].length + 2) * 4;
  canvas.height = (CANDY_CANE.length + 2) * 4;
  drawCandyCane(canvas.getContext("2d"), canvas.width / 2, canvas.height / 2, 1);
  return canvas.toDataURL();
}
