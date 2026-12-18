import { pixelFont } from "../typography.js";
import { HudShape, MARGIN, paint } from "./hudStyle.js";

const HEIGHT = 20;
const GAP = 2.4;
const LEFT_INSET = 1.5;
const RIGHT_INSET = 3;
const FONT = pixelFont(HEIGHT / 0.7);

/** Place à reprendre entre deux lettres dessinées dans des éléments séparés, en unités. */
export const LETTER_OVERLAP = LEFT_INSET + RIGHT_INSET + MARGIN * 2 - GAP;

function setHudFont(context) {
  context.font = FONT;
  context.fontKerning = "none";
  context.textAlign = "left";
  context.textBaseline = "alphabetic";
  context.letterSpacing = `${GAP}px`;
}

/** Texte italique pixelisé du HUD. */
export default class HudText extends HudShape {
  capHeight = HEIGHT;

  constructor(className, text = "", palette = "cream") {
    super(className, HEIGHT);
    this.element.setAttribute("role", "img");
    this.set(text, palette);
  }

  set(text, palette = this.palette) {
    const sameText = text === this.text;
    if (sameText && palette === this.palette) return;
    this.text = text;
    this.palette = palette;
    if (sameText) {
      this.draw();
      return;
    }
    this.element.setAttribute("aria-label", text);
    this.render(this.metrics);
  }

  build() {
    const text = this.text;
    setHudFont(this.context);
    const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = this.context.measureText(text);
    const baseline = Math.max(HEIGHT, actualBoundingBoxAscent);
    this.height = baseline + Math.max(0, actualBoundingBoxDescent);
    return {
      width: Math.max(0, width - GAP) + LEFT_INSET + RIGHT_INSET,
      path: (context, fill, stroke) => {
        setHudFont(context);
        if (fill) context.fillText(text, LEFT_INSET, baseline);
        if (stroke) context.strokeText(text, LEFT_INSET, baseline);
      },
    };
  }

  drawWithThinOutline({ top, bottom, outline, shadow }) {
    const { context, path, capHeight: height, metrics: { scale } } = this;
    const fill = [[0, top], [0.35, top], [1, bottom]];
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    paint(context, path, { scale, fill: shadow, outline: 1.5, offset: [0.8, 1.8] });
    paint(context, path, { scale, fill: shadow, outline: 2.2 });
    paint(context, path, { scale, fill: outline, outline: 0.9 });
    paint(context, path, { scale, height, fill });
  }
}
