import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { If, all, floor, mix, select, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { SCORE_LIMIT } from "../../../axis/leaderboard.js";
import { ROW_FADE_SECONDS, ROW_EXIT_SECONDS, ROW_SLIDE } from "../Components/MenuLabel.js";
import { BACK_IN_SECONDS } from "../Components/MenuBack.js";
import { applyMenuVeil } from "../Components/MenuVeil.js";
import { drawScores, HEADER_TOP, ROW_HEIGHT, ROWS_TOP, SCORES_WIDTH } from "../Components/ScoresDrawing.js";

// Le tableau est dessiné dans un cadre 16/9, puis ajusté à l'écran.
const WIDTH = SCORES_WIDTH;
const HEIGHT = 1080;

const ROW_STAGGER = 0.05; // secondes entre deux lignes, de haut en bas
const ROW_EXIT_STAGGER = 0.02;
const ROWS_START = 0.1; // les scores suivent le titre et l'en-tête
const LAST_ORDER = SCORE_LIMIT + 1; // titre, en-tête, puis scores
const PAGE_IN_SECONDS = Math.max(ROW_FADE_SECONDS + ROW_STAGGER, BACK_IN_SECONDS);
const ROWS_IN_SECONDS = ROW_FADE_SECONDS + ROW_STAGGER * (SCORE_LIMIT - 1);
export const SCORES_EXIT_SECONDS = ROW_EXIT_SECONDS + ROW_EXIT_STAGGER * LAST_ORDER;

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
    this.context.clearRect(0, 0, WIDTH, HEIGHT);
    drawScores(this.context, scores, { message });
    this.map.needsUpdate = true;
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
