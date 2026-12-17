import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { UI_COLORS } from "../colors.js";
import { pixelFont } from "../typography.js";

// Dessin commun au classement du menu et au tableau accroché dans la scène finale.
export const SCORES_WIDTH = 1920;
const LEFT = 120;
const RIGHT = 1800;
const TITLE_Y = 150;
const SUBTITLE_Y = 264;
export const HEADER_TOP = 320;
const HEADER_Y = 367;
export const ROWS_TOP = 404;
export const ROW_HEIGHT = 46;
export const ROWS_BOTTOM = ROWS_TOP + ROW_HEIGHT * SCORE_LIMIT;
const RANK_LINE = 282;
const SCORE_LINE = 1490;
const GOLD = "#f2ab35";
const PLAYER_RED = "#b3202c";
const scoreFormat = new Intl.NumberFormat("fr-FR");

/**
 * Dessine le classement : titre, en-tête, puis une ligne par score.
 * `message` remplace une liste vide. `submissionId` met en avant le score que le joueur vient de signer.
 */
export function drawScores(ctx, scores, { message = "Aucun score enregistré.", submissionId } = {}) {
  ctx.save();
  ctx.lineJoin = "round";
  ctx.letterSpacing = "2px";
  ctx.textBaseline = "alphabetic";
  drawTitle(ctx);
  drawText(ctx, `TOP ${SCORE_LIMIT}`, SCORES_WIDTH / 2, SUBTITLE_Y, { align: "center", fill: GOLD });

  drawText(ctx, "RANG", 200, HEADER_Y, { align: "center", fill: GOLD });
  drawText(ctx, "PSEUDO", RANK_LINE + 22, HEADER_Y, { fill: GOLD });
  drawText(ctx, "SCORE", RIGHT - 24, HEADER_Y, { align: "right", fill: GOLD });

  const isPlayer = ({ entryId }) => Boolean(submissionId) && entryId === submissionId;
  for (const [index, score] of scores.entries()) {
    if (index && !isPlayer(score)) continue;
    ctx.fillStyle = isPlayer(score) ? PLAYER_RED : GOLD;
    ctx.fillRect(LEFT, ROWS_TOP + index * ROW_HEIGHT, RIGHT - LEFT, ROW_HEIGHT - 3);
  }
  for (const [x, y, width, height] of [
    [LEFT, ROWS_TOP - 10, RIGHT - LEFT, 5],
    [RANK_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
    [SCORE_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
  ]) {
    ctx.fillStyle = GOLD;
    ctx.fillRect(x, y, width, height);
  }

  for (const [index, score] of scores.entries()) {
    const { username, value } = score;
    const y = ROWS_TOP + (index + 0.5) * ROW_HEIGHT - 1;
    const style = index === 0 && !isPlayer(score) ? { fill: UI_COLORS.ink, outline: false } : { fill: UI_COLORS.cream };
    drawText(ctx, String(index + 1), 200, y, { ...style, align: "center" });
    drawText(ctx, username, RANK_LINE + 22, y, { ...style, maxWidth: SCORE_LINE - RANK_LINE - 60 });
    drawText(ctx, scoreFormat.format(value), RIGHT - 24, y, { ...style, align: "right" });
  }
  if (!scores.length) {
    const y = ROWS_TOP + 4.5 * ROW_HEIGHT;
    drawText(ctx, message.toUpperCase(), (RANK_LINE + SCORE_LINE) / 2, y, { align: "center", fill: UI_COLORS.cream });
  }

  ctx.restore();
}

function drawTitle(ctx) {
  const text = "CLASSEMENT";
  ctx.save();
  ctx.font = pixelFont(150);
  ctx.letterSpacing = "8px";
  ctx.textAlign = "center";
  const { actualBoundingBoxAscent: ascent } = ctx.measureText(text);
  const y = TITLE_Y + ascent / 2;
  // Bandes franches, comme un dégradé de borne d'arcade.
  const face = ctx.createLinearGradient(0, y - ascent, 0, y);
  const bands = [[0, "#f6b03c"], [0.24, "#ffd45e"], [0.42, "#fff3a6"], [0.58, "#ffc13b"], [0.78, "#f59a12"], [1, "#f59a12"]];
  for (const [index, [stop, value]] of bands.entries()) {
    if (index) face.addColorStop(stop, bands[index - 1][1]);
    face.addColorStop(stop, value);
  }
  ctx.lineWidth = 26;
  ctx.strokeStyle = ctx.fillStyle = "#140d14";
  ctx.strokeText(text, SCORES_WIDTH / 2, y + 9);
  ctx.strokeText(text, SCORES_WIDTH / 2, y);
  ctx.lineWidth = 14;
  ctx.strokeStyle = UI_COLORS.cream;
  ctx.strokeText(text, SCORES_WIDTH / 2, y);
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#140d14";
  ctx.strokeText(text, SCORES_WIDTH / 2, y);
  ctx.fillStyle = face;
  ctx.fillText(text, SCORES_WIDTH / 2, y);
  ctx.restore();
}

function drawText(ctx, text, x, centerY, { align = "left", fill, outline = true, maxWidth } = {}) {
  ctx.font = pixelFont(46);
  ctx.textAlign = align;
  const y = centerY + ctx.measureText("H").actualBoundingBoxAscent / 2;
  if (outline) {
    ctx.strokeStyle = "#140d14";
    ctx.lineWidth = 7;
    ctx.strokeText(text, x, y, maxWidth);
  }
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y, maxWidth);
}
