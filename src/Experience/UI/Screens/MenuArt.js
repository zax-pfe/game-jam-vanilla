import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { Fn, If, all, floor, mix, smoothstep, texture, uniform, vec2 } from "three/tsl";
import { UI_COLORS } from "../colors.js";
import MenuTitle from "./MenuTitle.js";

export const MENU_ITEMS = ["Jouer", "Classement", "Quitter"];
export const TITLE_SCALE = { min: 75, max: 112, initial: 106 };
const WIDTH = 1240;
const SIDE_BLEED = 144;
const ART_WIDTH = WIDTH + 2 * SIDE_BLEED;
const HEIGHT = 1320;
const FIRST_ROW = 920;
const ROW_GAP = 86;
const MENU_TOP = FIRST_ROW - 76;
const MENU_HEIGHT = HEIGHT - MENU_TOP;
const BUTTON_WIDTH = 560;
const LABEL_INSET = 58;
const MENU_FONT = "700 60px Arial, sans-serif";
const PLAY_FONT = "700 66px Arial, sans-serif";
const TITLE_SIZE = 0.94;
const ENTRANCE_SECONDS = 1.65;
// Whoosh quand le titre tombe : avancée de l'entrée (0 → 1) où le son part.
// Le whoosh est le plus fort 0,17 s après son début : il part juste avant que le morceau touche le sol.
//   HOLY touche à 0,265 (0,44 s), les lettres de SHIT entre 0,44 et 0,55, le « ! » à 0,595.
export const TITLE_FALL_SOUNDS = [
  { at: 0.16, part: "holy" },
  { at: 0.38, part: "shit" },
  { at: 0.49, part: "punctuation" },
];

const CANDY_CANE = [
  "..WWrr...", ".WWrrWW..", "WWr...WW.", "rrW...rr.", ".W....Wr.",
  "......WW.", "......rr.", "......rW.", "......WW.", "......rr.",
  "......rW.", "......WW.", "......r..",
];

function drawCandyCane(ctx, x, y, direction) {
  const white = new Path2D();
  const red = new Path2D();
  for (const [row, pixels] of CANDY_CANE.entries()) {
    for (const [column, pixel] of [...pixels].entries()) {
      if (pixel === ".") continue;
      const path = pixel === "W" ? white : red;
      path.rect(column - pixels.length / 2, row - CANDY_CANE.length / 2, 1, 1);
    }
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(4 * direction, 4);
  ctx.strokeStyle = UI_COLORS.ink;
  ctx.lineWidth = 0.9;
  ctx.stroke(white);
  ctx.stroke(red);
  ctx.fillStyle = UI_COLORS.cream;
  ctx.fill(white);
  ctx.fillStyle = "#b94c55";
  ctx.fill(red);
  ctx.restore();
}

function drawMenuLabel(ctx, label, left, centerY, active) {
  const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(label);
  const baseline = centerY + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  const face = ctx.createLinearGradient(0, baseline - actualBoundingBoxAscent, 0, baseline + actualBoundingBoxDescent);
  ctx.save();
  ctx.fillStyle = active ? "#8c5a29" : UI_COLORS.ink;
  ctx.fillText(label, left, baseline + 6);
  if (active) {
    face.addColorStop(0, "#fff2bd");
    face.addColorStop(0.46, "#ffdc78");
    face.addColorStop(1, "#efa733");
    ctx.shadowColor = "#ffab35a8";
    ctx.shadowBlur = 16;
  } else {
    face.addColorStop(0, UI_COLORS.cream);
    face.addColorStop(1, UI_COLORS.paper);
  }
  ctx.strokeStyle = active ? "#855622" : UI_COLORS.forest;
  ctx.lineWidth = active ? 5 : 6;
  ctx.strokeText(label, left, baseline);
  ctx.shadowBlur = 0;
  ctx.fillStyle = face;
  ctx.fillText(label, left, baseline);
  ctx.restore();

  if (active) {
    drawCandyCane(ctx, left - 32, centerY, 1);
    drawCandyCane(ctx, left + width + 32, centerY, -1);
  }
}

export default class MenuArt {
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = ART_WIDTH;
    canvas.height = MENU_HEIGHT;
    this.context = canvas.getContext("2d");
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.flipY = false;
    this.map.minFilter = LinearFilter;
    this.map.generateMipmaps = false;
    this.visible = uniform(0);
    this.bounds = uniform(new Vector4(0, 0, 1, 1));
    this.motion = uniform(1);
    this.entrance = uniform(1);
    this.menuRowGap = uniform(ROW_GAP);
    this.titleScale = TITLE_SCALE.initial;
    this.titleZoom = uniform(TITLE_SCALE.initial * TITLE_SIZE / 100);
    this.title = new MenuTitle();
    this.menuX = 78;
    this.rowGap = ROW_GAP;
    const artwork = texture(this.map);

    this.composite = Fn(([base, screenUv]) => {
      const { visible, bounds, motion, entrance, menuRowGap, titleZoom } = this;
      const result = base.toVar();
      If(visible.greaterThan(0), () => {
        const uv = screenUv.sub(bounds.xy).div(bounds.zw).toVar();
        If(uv.x.greaterThanEqual(0).and(all(uv.lessThanEqual(1))), () => {
          const progress = mix(1, entrance, motion).toVar();
          const y = uv.y.mul(HEIGHT);
          If(y.lessThan(MENU_TOP), () => {
            const pivot = vec2(ART_WIDTH / 2, 200);
            const point = uv.mul(vec2(ART_WIDTH, HEIGHT)).sub(pivot).div(titleZoom).add(pivot).toVar();
            const screenTop = pivot.y.sub(bounds.y.mul(HEIGHT).div(bounds.w).add(pivot.y).div(titleZoom));
            this.title.composite(result, point, screenTop, progress, motion);
          }).Else(() => {
            const row = floor(y.sub(FIRST_ROW).div(menuRowGap).add(0.5)).clamp(0, MENU_ITEMS.length - 1);
            const menuIn = smoothstep(0.73, 0.94, progress.sub(row.mul(0.03)));
            const x = uv.x.sub(menuIn.oneMinus().mul(22 / ART_WIDTH));
            const art = artwork.sample(vec2(x, y.sub(MENU_TOP).div(MENU_HEIGHT))).level(0).toVar();
            result.rgb.assign(mix(result.rgb, art.rgb, art.a.mul(menuIn)));
          });
        });
      });
      return result;
    });
  }

  prepare() {
    return this.title.prepare();
  }

  update(delta) {
    if (this.visible.value && this.entrance.value < 1) {
      const before = this.entrance.value;
      this.entrance.value = Math.min(1, this.entrance.value + delta / ENTRANCE_SECONDS);
      for (const { at, part } of TITLE_FALL_SOUNDS) {
        if (before < at && this.entrance.value >= at) this.onTitleFall?.(part);
      }
    }
  }

  resize(viewWidth, viewHeight) {
    const compact = viewWidth / viewHeight < 1.15;
    const scale = Math.min(viewWidth * (compact ? 0.96 : 0.55) / WIDTH, viewHeight * 0.89 / HEIGHT, 0.68);
    const width = WIDTH * scale;
    const height = HEIGHT * scale;
    const left = viewWidth * (compact ? 0.5 : 0.30) - width / 2;
    const top = viewHeight * (compact ? 0.095 : 0.065);
    this.menuX = compact ? (WIDTH - BUTTON_WIDTH) / 2 : 78;
    this.rowGap = compact ? Math.min(155, Math.max(ROW_GAP, 44 / scale)) : ROW_GAP;
    this.menuRowGap.value = this.rowGap;
    this.bounds.value.set((left - SIDE_BLEED * scale) / viewWidth, top / viewHeight, ART_WIDTH * scale / viewWidth, height / viewHeight);
    return {
      left, top, width, height,
      buttonLeft: this.menuX * scale,
      buttonWidth: BUTTON_WIDTH * scale,
      buttonHeight: this.rowGap * scale,
    };
  }

  draw(selected = 0) {
    const ctx = this.context;
    this.titleZoom.value = this.titleScale * TITLE_SIZE / 100;
    ctx.clearRect(0, 0, ART_WIDTH, MENU_HEIGHT);
    ctx.save();
    ctx.translate(SIDE_BLEED, -MENU_TOP);
    ctx.letterSpacing = "2px";
    ctx.textAlign = "left";
    ctx.lineJoin = "round";

    const left = this.menuX + LABEL_INSET;
    for (const [index, item] of MENU_ITEMS.entries()) {
      const y = FIRST_ROW + index * this.rowGap;
      ctx.font = index === 0 ? PLAY_FONT : MENU_FONT;
      drawMenuLabel(ctx, item.toUpperCase(), left, y, selected === index);
    }
    ctx.restore();
    this.map.needsUpdate = true;
  }

  rowPosition(index) {
    return (FIRST_ROW + index * this.rowGap) / HEIGHT;
  }

  destroy() {
    this.map.dispose();
    this.title.destroy();
  }
}
