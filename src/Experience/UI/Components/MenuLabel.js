import { UI_COLORS } from "../colors.js";
import { drawCandyCane } from "./MenuCandy.js";

// Arrivée et sortie d'une ligne de texte du menu, communes à tous ses écrans.
export const ROW_FADE_SECONDS = 0.3465;
export const ROW_EXIT_SECONDS = 0.32;
export const ROW_SLIDE = 22; // glissement horizontal, en pixels du dessin

export function drawMenuLabel(ctx, label, left, centerY, active) {
  // Centré sans compter les accents, pour garder le même écart entre les lignes.
  const base = label.normalize("NFD").replace(/\p{M}/gu, "");
  const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(base);
  const baseline = centerY + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  const face = ctx.createLinearGradient(0, baseline - actualBoundingBoxAscent, 0, baseline + actualBoundingBoxDescent);
  ctx.save();
  if (active) {
    face.addColorStop(0, "#fff2bd");
    face.addColorStop(0.46, "#ffdc78");
    face.addColorStop(1, "#efa733");
    ctx.fillStyle = face;
    ctx.shadowColor = "#ffab35a8";
    ctx.shadowBlur = 16;
    ctx.fillText(label, left, baseline);
    ctx.shadowBlur = 0;
  } else {
    face.addColorStop(0, UI_COLORS.cream);
    face.addColorStop(1, UI_COLORS.paper);
  }

  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(label, left, baseline + 7);
  ctx.strokeStyle = "#603c3a";
  ctx.lineWidth = 5.5;
  ctx.strokeText(label, left, baseline);
  ctx.fillStyle = face;
  ctx.fillText(label, left, baseline);
  ctx.restore();

  if (active) {
    drawCandyCane(ctx, left - 32, centerY, 1);
    drawCandyCane(ctx, left + width + 32, centerY, -1);
  }
}
