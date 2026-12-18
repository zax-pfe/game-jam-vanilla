import { UI_COLORS } from "../colors.js";
import { drawCandyCane } from "./MenuCandy.js";
import { drawConfirmIcon } from "./AxisIcon.js";
import { MENU_GOLD_STOPS, MENU_OUTLINE_WIDTH, paintMenuLayers } from "./hudStyle.js";

// Arrivée et sortie d'une ligne de texte du menu, communes à tous ses écrans.
export const ROW_FADE_SECONDS = 0.3465;
export const ROW_EXIT_SECONDS = 0.32;
export const ROW_SLIDE = 22; // glissement horizontal, en pixels du dessin
const CANDY_CANE_OFFSET = 60;

export function menuGoldFill(ctx, top, bottom) {
  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  for (const [stop, color] of MENU_GOLD_STOPS) fill.addColorStop(stop, color);
  return fill;
}

/** Ombre décalée, contour sombre, liseré et face, comme le texte du HUD. */
export function paintMenuText(ctx, text, x, y, { face, edge, depth, width, maxWidth }) {
  paintMenuLayers(ctx, { face, edge, depth, width },
    (dx, dy) => ctx.strokeText(text, x + dx, y + dy, maxWidth),
    (dx, dy) => ctx.fillText(text, x + dx, y + dy, maxWidth),
  );
}

export function drawMenuLabel(ctx, label, x, centerY, active, align = "left") {
  // Centré sans compter les accents, pour garder le même écart entre les lignes.
  const base = label.normalize("NFD").replace(/\p{M}/gu, "");
  const { actualBoundingBoxLeft, actualBoundingBoxRight, actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(base);
  const baseline = centerY + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  const top = baseline - actualBoundingBoxAscent;
  const bottom = baseline + actualBoundingBoxDescent;
  const iconSize = bottom - top;
  const iconGap = 11;
  const iconWidth = active ? iconSize + iconGap : 0;
  const left = align === "center" ? x + (actualBoundingBoxLeft + iconWidth - actualBoundingBoxRight) / 2 : x;
  const face = active ? menuGoldFill(ctx, top, bottom) : ctx.createLinearGradient(0, top, 0, bottom);
  ctx.save();
  if (active) {
    ctx.fillStyle = face;
    ctx.shadowColor = UI_COLORS["action-gold-glow"];
    ctx.shadowBlur = 10;
    ctx.fillText(label, left, baseline);
    ctx.shadowBlur = 0;
  } else {
    face.addColorStop(0, UI_COLORS.cream);
    face.addColorStop(1, UI_COLORS.paper);
  }

  paintMenuText(ctx, label, left, baseline, {
    face,
    edge: active ? UI_COLORS["action-gold-edge"] : UI_COLORS["menu-label-edge"],
    depth: active ? UI_COLORS["action-gold-depth"] : UI_COLORS.ink,
    width: MENU_OUTLINE_WIDTH,
  });
  ctx.restore();

  if (active) {
    const iconRight = left - actualBoundingBoxLeft - iconGap;
    drawCandyCane(ctx, iconRight - iconSize - CANDY_CANE_OFFSET, centerY, 1);
    drawConfirmIcon(ctx, iconRight - iconSize / 2, centerY, iconSize, MENU_OUTLINE_WIDTH);
    drawCandyCane(ctx, left + actualBoundingBoxRight + CANDY_CANE_OFFSET, centerY, -1);
  }
}
