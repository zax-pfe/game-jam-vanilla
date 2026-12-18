import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { UI_COLORS } from "../colors.js";
import { pixelFont } from "../typography.js";
import { menuGoldFill, paintMenuText } from "./MenuLabel.js";

// Dessin commun au classement du menu et au tableau accroché dans la scène finale.
export const SCORES_WIDTH = 1920;
const LEFT = 120;
const RIGHT = 1800;
const TITLE_Y = 150;
const SUBTITLE_Y = 224;
const TOP_TEN_Y = 264;
export const HEADER_TOP = 320;
const HEADER_Y = 367;
export const ROWS_TOP = 404;
export const ROW_HEIGHT = 46;
export const ROWS_BOTTOM = ROWS_TOP + ROW_HEIGHT * SCORE_LIMIT;
export const ROW_REVEAL_DURATION = 0.34;
export const ROW_REVEAL_STAGGER = 0.068;
export const SCORE_SUBTITLE = "Les moins pires";
const RANK_LINE = 282;
const SCORE_LINE = 1490;
const GOLD = "#f2ab35";
const PLAYER_RED = "#b3202c";
const scoreFormat = new Intl.NumberFormat("fr-FR");

/**
 * Dessine le classement : titre, en-tête, puis une ligne par score.
 * `message` remplace une liste vide. `submissionId` met en avant le score que le joueur vient de signer.
 */
export function drawScores(ctx, scores, {
  message = "Aucun score enregistré.", submissionId, showSubtitle = false, revealElapsed = Infinity,
} = {}) {
  const drawLabel = (text, x, y, options) => drawText(ctx, text, x, y, options);
  ctx.save();
  ctx.lineJoin = "round";
  ctx.letterSpacing = "2px";
  ctx.textBaseline = "alphabetic";
  drawTitle(ctx, showSubtitle ? TITLE_Y - 24 : TITLE_Y);
  if (showSubtitle) drawLabel(SCORE_SUBTITLE, SCORES_WIDTH / 2, SUBTITLE_Y, { align: "center", fill: UI_COLORS.cream, size: 50 });
  drawLabel(`TOP ${SCORE_LIMIT}`, SCORES_WIDTH / 2, showSubtitle ? TOP_TEN_Y + 11 : TOP_TEN_Y, { align: "center", fill: GOLD, size: 58 });

  drawLabel("RANG", 200, HEADER_Y, { align: "center", fill: GOLD });
  drawLabel("PSEUDO", RANK_LINE + 22, HEADER_Y, { fill: GOLD });
  drawLabel("SCORE", RIGHT - 24, HEADER_Y, { align: "right", fill: GOLD });

  const isPlayer = ({ entryId }) => Boolean(submissionId) && entryId === submissionId;
  for (const [index, score] of scores.entries()) {
    const progress = Math.min(1, (revealElapsed - ROW_REVEAL_STAGGER * index) / ROW_REVEAL_DURATION);
    if (progress <= 0) break;
    if (progress < 1) {
      ctx.save();
      ctx.globalAlpha = progress;
      ctx.translate(-Math.round(52 * (1 - progress) ** 3), 0);
    }
    const player = isPlayer(score);
    if (index === 0 || player) {
      ctx.fillStyle = player ? PLAYER_RED : GOLD;
      ctx.fillRect(LEFT, ROWS_TOP + index * ROW_HEIGHT, RIGHT - LEFT, ROW_HEIGHT - 3);
    }
    const { username, value } = score;
    const y = ROWS_TOP + (index + 0.5) * ROW_HEIGHT - 1;
    const style = index === 0 && !player ? { fill: UI_COLORS.ink, outline: false } : { fill: UI_COLORS.cream };
    drawLabel(String(index + 1), 200, y, { ...style, align: "center" });
    drawLabel(username, RANK_LINE + 22, y, { ...style, maxWidth: SCORE_LINE - RANK_LINE - 60 });
    drawLabel(scoreFormat.format(value), RIGHT - 24, y, { ...style, align: "right" });
    if (progress < 1) ctx.restore();
  }
  for (const [x, y, width, height] of [
    [LEFT, ROWS_TOP - 10, RIGHT - LEFT, 5],
    [RANK_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
    [SCORE_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
  ]) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(x, y, width, height);
  }

  if (!scores.length) {
    const y = ROWS_TOP + 4.5 * ROW_HEIGHT;
    drawLabel(message.toUpperCase(), (RANK_LINE + SCORE_LINE) / 2, y, { align: "center", fill: UI_COLORS.cream });
  }

  ctx.restore();
}

function drawTitle(ctx, centerY) {
  const text = "CLASSEMENT";
  ctx.save();
  ctx.font = pixelFont(134);
  ctx.letterSpacing = "7px";
  ctx.textAlign = "center";
  const { actualBoundingBoxAscent: ascent } = ctx.measureText(text);
  const y = centerY + ascent / 2;
  paintMenuText(ctx, text, SCORES_WIDTH / 2, y, {
    face: menuGoldFill(ctx, y - ascent, y),
    edge: UI_COLORS.cream,
    depth: UI_COLORS["action-gold-depth"],
    width: 8,
  });
  ctx.restore();
}

function drawText(ctx, text, x, centerY, { align = "left", fill, outline = true, maxWidth, size = 46 }) {
  ctx.font = pixelFont(size);
  ctx.textAlign = align;
  const ascent = ctx.measureText("H").actualBoundingBoxAscent;
  const y = centerY + ascent / 2;
  if (outline) {
    paintMenuText(ctx, text, x, y, {
      face: fill === GOLD ? menuGoldFill(ctx, y - ascent, y) : fill,
      edge: UI_COLORS["menu-label-edge"],
      depth: UI_COLORS.ink,
      width: 5,
      maxWidth,
    });
    return;
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, maxWidth);
}
