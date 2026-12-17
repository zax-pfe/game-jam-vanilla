import { drawScores, ROWS_BOTTOM, SCORES_WIDTH } from "./ScoresDrawing.js";

const WIDTH = SCORES_WIDTH;
const HEIGHT = 1005; // proportions de la toile accrochée dans la scène finale
const OFFSET_Y = (HEIGHT - ROWS_BOTTOM) / 2 - 45; // centre le dessin, dont le titre commence sous le bord

/** Le classement du menu, peint sur un fond de nuit pour le tableau de la scène finale. */
export default class LeaderboardBoard {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.context = this.canvas.getContext("2d");
    // Même neige à chaque dessin, pour qu'elle ne saute pas quand les scores arrivent.
    this.flakes = Array.from({ length: 90 }, () => ({
      x: Math.random() * WIDTH, y: Math.random() * HEIGHT, size: Math.random() < 0.2 ? 8 : 4, opacity: 0.15 + Math.random() * 0.4,
    }));
  }

  paint(scores, options) {
    const ctx = this.context;
    const night = ctx.createLinearGradient(0, 0, 0, HEIGHT);
    night.addColorStop(0, "#050b33");
    night.addColorStop(1, "#102a66");
    ctx.fillStyle = night;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = "#dcebff";
    for (const { x, y, size, opacity } of this.flakes) {
      ctx.globalAlpha = opacity;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.translate(0, OFFSET_Y);
    drawScores(ctx, scores, options);
    ctx.restore();
  }
}
