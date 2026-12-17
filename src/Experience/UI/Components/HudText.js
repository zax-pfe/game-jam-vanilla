import { glyphPath, glyphWidth, glyphDescent } from "./glyphs.js";
import { HudShape, MARGIN, SLANT } from "./hudStyle.js";

const HEIGHT = 20;
const CELL = HEIGHT / 10;
const GAP = 2.4;

/** Place à reprendre entre deux lettres dessinées dans des éléments séparés, en unités. */
export const LETTER_OVERLAP = HEIGHT * SLANT + MARGIN * 2 - GAP;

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

  build(scale) {
    this.height = HEIGHT + Math.max(0, ...[...this.text].map(glyphDescent)) * CELL;
    // Chaque lettre commence sur un pixel entier : ses traits gardent la même épaisseur.
    const snap = (value) => Math.round(value * scale) / scale;
    let left = 0;
    let path = "";
    for (const character of this.text) {
      const start = left;
      path += glyphPath(character, (x, y) => [start + x * CELL + (HEIGHT - y * CELL) * SLANT, y * CELL]);
      left = snap(left + glyphWidth(character) * CELL + GAP);
    }
    return { path: new Path2D(path), width: Math.max(0, left - GAP) + HEIGHT * SLANT };
  }
}
