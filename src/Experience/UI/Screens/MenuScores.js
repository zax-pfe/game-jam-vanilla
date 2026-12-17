import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { If, all, floor, mix, select, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { UI_COLORS } from "../colors.js";
import { ROW_FADE_SECONDS, ROW_EXIT_SECONDS, ROW_SLIDE } from "../Components/MenuLabel.js";
import { BACK_IN_SECONDS } from "../Components/MenuBack.js";
import { applyMenuVeil } from "../Components/MenuVeil.js";
import { pixelFont } from "../typography.js";

// Le tableau est dessiné dans un cadre 16/9, puis ajusté à l'écran.
const WIDTH = 1920;
const HEIGHT = 1080;
const LEFT = 120;
const RIGHT = 1800;
const TITLE_Y = 150;
const SUBTITLE_Y = 264;
const HEADER_TOP = 320;
const HEADER_Y = 367;
const ROWS_TOP = 404;
const ROW_HEIGHT = 46;
const ROWS_BOTTOM = ROWS_TOP + ROW_HEIGHT * SCORE_LIMIT;
const RANK_LINE = 282;
const SCORE_LINE = 1490;
const GOLD = "#f2ab35";

const ROW_STAGGER = 0.05; // secondes entre deux lignes, de haut en bas
const ROW_EXIT_STAGGER = 0.02;
const ROWS_START = 0.1; // les scores suivent le titre et l'en-tête
const LAST_ORDER = SCORE_LIMIT + 1; // titre, en-tête, puis scores
const PAGE_IN_SECONDS = Math.max(ROW_FADE_SECONDS + ROW_STAGGER, BACK_IN_SECONDS);
const ROWS_IN_SECONDS = ROW_FADE_SECONDS + ROW_STAGGER * (SCORE_LIMIT - 1);
export const SCORES_EXIT_SECONDS = ROW_EXIT_SECONDS + ROW_EXIT_STAGGER * LAST_ORDER;

const scoreFormat = new Intl.NumberFormat("fr-FR");

/** Classement plein écran du menu, posé sur la scène assombrie. */
export default class MenuScores {
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.context = canvas.getContext("2d");
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.flipY = false;
    this.map.minFilter = LinearFilter;
    this.map.generateMipmaps = false;
    this.bounds = uniform(new Vector4(0, 0, 1, 1));
    this.pageTime = uniform(0); // secondes écoulées depuis l'arrivée de l'écran
    this.rowsTime = uniform(0); // secondes écoulées depuis l'arrivée des scores
  }

  enter(animate) {
    this.pageTime.value = animate ? 0 : PAGE_IN_SECONDS;
    this.rowsTime.value = animate ? -ROWS_START : ROWS_IN_SECONDS;
  }

  /** Dessine les scores et relance leur arrivée. `message` s'affiche à la place d'une liste vide. */
  setScores(scores, { message = "Aucun score enregistré.", animate = true } = {}) {
    this.draw(scores, message);
    this.rowsTime.value = animate ? Math.min(0, this.rowsTime.value) : ROWS_IN_SECONDS;
  }

  update(delta) {
    this.pageTime.value = Math.min(PAGE_IN_SECONDS, this.pageTime.value + delta);
    this.rowsTime.value = Math.min(ROWS_IN_SECONDS, this.rowsTime.value + delta);
  }

  resize(viewWidth, viewHeight) {
    const scale = Math.min(viewWidth / WIDTH, viewHeight / HEIGHT);
    const left = (viewWidth - WIDTH * scale) / 2;
    const top = (viewHeight - HEIGHT * scale) / 2;
    this.bounds.value.set(left / viewWidth, top / viewHeight, WIDTH * scale / viewWidth, HEIGHT * scale / viewHeight);
  }

  draw(scores, message) {
    const ctx = this.context;
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.letterSpacing = "2px";
    ctx.textBaseline = "alphabetic";
    this.drawTitle(ctx);
    this.drawText(ctx, `TOP ${SCORE_LIMIT}`, WIDTH / 2, SUBTITLE_Y, { align: "center", fill: GOLD });

    this.drawText(ctx, "RANG", 200, HEADER_Y, { align: "center", fill: GOLD });
    this.drawText(ctx, "PSEUDO", RANK_LINE + 22, HEADER_Y, { fill: GOLD });
    this.drawText(ctx, "SCORE", RIGHT - 24, HEADER_Y, { align: "right", fill: GOLD });

    const [first] = scores;
    if (first) {
      ctx.fillStyle = GOLD;
      ctx.fillRect(LEFT, ROWS_TOP, RIGHT - LEFT, ROW_HEIGHT - 3);
    }
    for (const [x, y, width, height] of [
      [LEFT, ROWS_TOP - 10, RIGHT - LEFT, 5],
      [RANK_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
      [SCORE_LINE - 2, HEADER_TOP + 12, 5, ROWS_BOTTOM - HEADER_TOP - 12],
    ]) {
      ctx.fillStyle = GOLD;
      ctx.fillRect(x, y, width, height);
    }

    for (const [index, { username, value }] of scores.entries()) {
      const y = ROWS_TOP + (index + 0.5) * ROW_HEIGHT - 1;
      const style = index === 0 ? { fill: UI_COLORS.ink, outline: false } : { fill: UI_COLORS.cream };
      this.drawText(ctx, String(index + 1), 200, y, { ...style, align: "center" });
      this.drawText(ctx, username, RANK_LINE + 22, y, { ...style, maxWidth: SCORE_LINE - RANK_LINE - 60 });
      this.drawText(ctx, scoreFormat.format(value), RIGHT - 24, y, { ...style, align: "right" });
    }
    if (!first) {
      const y = ROWS_TOP + 4.5 * ROW_HEIGHT;
      this.drawText(ctx, message.toUpperCase(), (RANK_LINE + SCORE_LINE) / 2, y, { align: "center", fill: UI_COLORS.cream });
    }

    ctx.restore();
    this.map.needsUpdate = true;
  }

  drawTitle(ctx) {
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
    ctx.strokeText(text, WIDTH / 2, y + 9);
    ctx.strokeText(text, WIDTH / 2, y);
    ctx.lineWidth = 14;
    ctx.strokeStyle = UI_COLORS.cream;
    ctx.strokeText(text, WIDTH / 2, y);
    ctx.lineWidth = 5;
    ctx.strokeStyle = "#140d14";
    ctx.strokeText(text, WIDTH / 2, y);
    ctx.fillStyle = face;
    ctx.fillText(text, WIDTH / 2, y);
    ctx.restore();
  }

  drawText(ctx, text, x, centerY, { align = "left", fill, outline = true, maxWidth } = {}) {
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

  composite(result, screenUv, exit) {
    const { bounds, pageTime, rowsTime } = this;
    const artwork = texture(this.map);
    applyMenuVeil(result, pageTime, exit, SCORES_EXIT_SECONDS);

    const uv = screenUv.sub(bounds.xy).div(bounds.zw).toVar();
    If(all(uv.greaterThanEqual(0)).and(all(uv.lessThanEqual(1))), () => {
      const y = uv.y.mul(HEIGHT).toVar();
      const row = floor(y.sub(ROWS_TOP).div(ROW_HEIGHT)).toVar();
      const isScore = row.greaterThanEqual(0).and(row.lessThan(SCORE_LIMIT));
      const pageRow = select(y.greaterThanEqual(HEADER_TOP), 1, 0).toFloat();
      const age = select(isScore, rowsTime.sub(row.mul(ROW_STAGGER)), pageTime.sub(pageRow.mul(ROW_STAGGER)));
      const order = select(isScore, row.add(2), pageRow);
      const out = smoothstep(0, ROW_EXIT_SECONDS, exit.sub(order.oneMinus().add(LAST_ORDER - 1).mul(ROW_EXIT_STAGGER)));
      const opacity = smoothstep(0, ROW_FADE_SECONDS, age).mul(out.oneMinus()).toVar();
      const x = uv.x.sub(opacity.oneMinus().mul(ROW_SLIDE / WIDTH));
      const art = artwork.sample(vec2(x, uv.y)).level(0).toVar();
      result.rgb.assign(mix(result.rgb, art.rgb, art.a.mul(opacity)));
    });
  }

  destroy() {
    this.map.dispose();
  }
}
