import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { If, all, mix, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { pixelFont } from "../typography.js";
import { drawMenuLabel, ROW_EXIT_SECONDS, ROW_FADE_SECONDS, ROW_SLIDE } from "./MenuLabel.js";

// Place du bouton dans un cadre 16/9 ajusté à l'écran, commune à tous les écrans du menu.
const FRAME_WIDTH = 1920;
const FRAME_HEIGHT = 1080;
const AREA = { x: 1570, y: 930, width: 290, height: 90 };
const BLEED = 40; // marge du dessin pour la lueur et le glissement
const WIDTH = AREA.width + 2 * BLEED;
const HEIGHT = AREA.height + 2 * BLEED;
const ENTRANCE_DELAY = 0.1;
export const BACK_IN_SECONDS = ENTRANCE_DELAY + ROW_FADE_SECONDS;

/** Bouton « Retour » du classement et des contrôles, en bas à droite. */
export default class MenuBack {
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.flipY = false;
    this.map.minFilter = LinearFilter;
    this.map.generateMipmaps = false;
    this.bounds = uniform(new Vector4(0, 0, 1, 1));
  }

  draw() {
    const ctx = this.map.image.getContext("2d");
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    ctx.save();
    ctx.lineJoin = "round";
    ctx.letterSpacing = "2px";
    ctx.font = pixelFont(56);
    drawMenuLabel(ctx, "RETOUR", BLEED + 60, HEIGHT / 2, true);
    ctx.restore();
    this.map.needsUpdate = true;
  }

  resize(viewWidth, viewHeight) {
    const scale = Math.min(viewWidth / FRAME_WIDTH, viewHeight / FRAME_HEIGHT);
    const left = (viewWidth - FRAME_WIDTH * scale) / 2 + AREA.x * scale;
    const top = (viewHeight - FRAME_HEIGHT * scale) / 2 + AREA.y * scale;
    const bleed = BLEED * scale;
    this.bounds.value.set(
      (left - bleed) / viewWidth, (top - bleed) / viewHeight, WIDTH * scale / viewWidth, HEIGHT * scale / viewHeight,
    );
    /** Zone cliquable, en pixels de la fenêtre. */
    this.area = { left, centerY: top + AREA.height * scale / 2, width: AREA.width * scale, height: AREA.height * scale };
  }

  /** `time` : secondes écoulées depuis l'arrivée de l'écran. `exit` : depuis le début de sa sortie. */
  composite(result, screenUv, time, exit) {
    const uv = screenUv.sub(this.bounds.xy).div(this.bounds.zw).toVar();
    If(all(uv.greaterThanEqual(0)).and(all(uv.lessThanEqual(1))), () => {
      const opacity = smoothstep(0, ROW_FADE_SECONDS, time.sub(ENTRANCE_DELAY))
        .mul(smoothstep(0, ROW_EXIT_SECONDS, exit).oneMinus()).toVar();
      const x = uv.x.sub(opacity.oneMinus().mul(ROW_SLIDE / WIDTH));
      const art = texture(this.map).sample(vec2(x, uv.y)).level(0).toVar();
      result.rgb.assign(mix(result.rgb, art.rgb, art.a.mul(opacity)));
    });
  }

  destroy() {
    this.map.dispose();
  }
}
