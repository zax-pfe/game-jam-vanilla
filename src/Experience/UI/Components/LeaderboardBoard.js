import { UI_COLORS } from "../colors.js";
import { drawScores, ROW_REVEAL_DURATION, ROW_REVEAL_STAGGER, ROWS_BOTTOM, SCORES_WIDTH } from "./ScoresDrawing.js";

const WIDTH = SCORES_WIDTH;
const HEIGHT = 1005; // proportions de la toile accrochée dans la scène finale
const OFFSET_Y = (HEIGHT - ROWS_BOTTOM) / 2 - 45; // centre le dessin, dont le titre commence sous le bord
const FRAME_INSET = 26;
const FRAME_COLOR = "#17231e";
const REVEAL_FPS = 30;

/** Le classement du menu, peint sur le tableau de la scène finale. */
export default class LeaderboardBoard {
  constructor() {
    this.canvas = document.createElement("canvas");
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.context = this.canvas.getContext("2d");
    this.background = this.context.createLinearGradient(0, 0, WIDTH, HEIGHT);
    this.background.addColorStop(0, "#2a3d34");
    this.background.addColorStop(1, "#192722");
    this.scores = [];
    this.options = {};
    this.revealElapsed = Infinity;
    this.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  }

  paint(scores, options = {}) {
    this.scores = scores;
    this.options = options;
    this.draw();
  }

  prepareReveal() {
    this.revealElapsed = this.reducedMotion.matches ? Infinity : 0;
    this.draw();
  }

  finishReveal() {
    if (this.revealElapsed === Infinity) return false;
    this.revealElapsed = Infinity;
    this.draw();
    return true;
  }

  updateReveal(delta) {
    if (this.revealElapsed === Infinity || !this.scores.length) return false;
    const previousFrame = Math.floor(this.revealElapsed * REVEAL_FPS);
    this.revealElapsed += delta;
    const end = ROW_REVEAL_DURATION + (this.scores.length - 1) * ROW_REVEAL_STAGGER;
    if (this.revealElapsed >= end || this.reducedMotion.matches) return this.finishReveal();
    if (Math.floor(this.revealElapsed * REVEAL_FPS) === previousFrame) return false;
    this.draw();
    return true;
  }

  draw() {
    const ctx = this.context;
    ctx.fillStyle = FRAME_COLOR;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = this.background;
    ctx.fillRect(FRAME_INSET, FRAME_INSET, WIDTH - 2 * FRAME_INSET, HEIGHT - 2 * FRAME_INSET);
    ctx.strokeStyle = `${UI_COLORS.brass}28`;
    ctx.lineWidth = 2;
    ctx.strokeRect(FRAME_INSET, FRAME_INSET, WIDTH - 2 * FRAME_INSET, HEIGHT - 2 * FRAME_INSET);
    ctx.save();
    ctx.translate(0, OFFSET_Y);
    drawScores(ctx, this.scores, { ...this.options, revealElapsed: this.revealElapsed });
    ctx.restore();
  }
}
