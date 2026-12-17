import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { Fn, If, all, float, floor, mix, smoothstep, step, texture, uniform, vec2 } from "three/tsl";
import { UI_COLORS } from "../colors.js";
import { drawCandyCane } from "../Components/MenuCandy.js";
import { pixelFont } from "../typography.js";
import MenuTitle, { TITLE_EXIT_SECONDS } from "./MenuTitle.js";

export const MENU_ITEMS = ["Jouer", "Classement", "Contrôles", "Quitter"];
// Écran des contrôles : `y` est le centre de la ligne. L'espace à droite des noms attend les illustrations.
const CONTROLS_ROWS = [
  { label: "Babytool", y: 383 },
  { label: "Axis", y: 785 },
  { label: "Retour", y: 1092, active: true },
];
const CONTROLS_X = 8;
const CONTROLS_LIMITS = CONTROLS_ROWS.slice(1).map(({ y }, index) => (y + CONTROLS_ROWS[index].y) / 2);
const PAGES = { menu: 0, controls: 1 };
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
const MENU_FONT = pixelFont(66);
const PLAY_FONT = pixelFont(72);
const TITLE_SIZE = 0.94;
const ENTRANCE_SECONDS = 1.65;
// Apparition des lignes de texte, en part de ENTRANCE_SECONDS.
const ROW_FADE_START = 0.73;
const ROW_FADE = 0.21;
const ROW_STAGGER = (1 - ROW_FADE_START - ROW_FADE) / (MENU_ITEMS.length - 1);
const ROW_SLIDE = 22;
const CONTROLS_IN_SECONDS = (ROW_FADE + ROW_STAGGER * (CONTROLS_ROWS.length - 1)) * ENTRANCE_SECONDS;
const ROW_EXIT_SECONDS = 0.32;
const ROW_EXIT_DELAY = 0.05; // entre deux boutons, du bas vers le haut
const CONTROLS_EXIT_SECONDS = ROW_EXIT_SECONDS + ROW_EXIT_DELAY * (CONTROLS_ROWS.length - 1);

// Repères sonores du titre, légèrement avant l'impact des lettres.
const TITLE_FALL_SOUNDS = [
  { at: 0.16, part: "holy" },
  { at: 0.38, part: "shit" },
  { at: 0.49, part: "punctuation" },
];

function createMap(height) {
  const canvas = document.createElement("canvas");
  canvas.width = ART_WIDTH;
  canvas.height = height;
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.flipY = false;
  map.minFilter = LinearFilter;
  map.generateMipmaps = false;
  return map;
}

function setLabelStyle(ctx) {
  ctx.letterSpacing = "2px";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";
}

/** Opacité d'une ligne qui sort, la dernière en premier. */
function rowVisibility(exit, row, count) {
  return smoothstep(0, ROW_EXIT_SECONDS, exit.sub(row.oneMinus().add(count - 2).mul(ROW_EXIT_DELAY))).oneMinus();
}

function drawMenuLabel(ctx, label, left, centerY, active) {
  // Centré sans compter les accents, pour garder le même écart entre les lignes.
  const base = label.normalize("NFD").replace(/\p{M}/gu, "");
  const { width, actualBoundingBoxAscent, actualBoundingBoxDescent } = ctx.measureText(base);
  const baseline = centerY + (actualBoundingBoxAscent - actualBoundingBoxDescent) / 2;
  const face = ctx.createLinearGradient(0, baseline - actualBoundingBoxAscent, 0, baseline + actualBoundingBoxDescent);
  ctx.save();
  if (active) {
    face.addColorStop(0, "#fff2bd");
    face.addColorStop(0.46, "#ffdc78");
    face.addColorStop(1, "#efa733");
    ctx.fillStyle = face;
    ctx.shadowColor = "#ffab35a8";
    ctx.shadowBlur = 16;
    ctx.fillText(label, left, baseline);
    ctx.shadowBlur = 0;
  } else {
    face.addColorStop(0, UI_COLORS.cream);
    face.addColorStop(1, UI_COLORS.paper);
  }

  ctx.fillStyle = UI_COLORS.ink;
  ctx.fillText(label, left, baseline + 7);
  ctx.strokeStyle = "#603c3a";
  ctx.lineWidth = 5.5;
  ctx.strokeText(label, left, baseline);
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
    this.map = createMap(MENU_HEIGHT);
    this.context = this.map.image.getContext("2d");
    this.controlsMap = createMap(HEIGHT);
    this.page = uniform(PAGES.menu);
    this.returning = uniform(0);
    this.controlsTime = uniform(0); // secondes écoulées depuis l'arrivée de l'écran des contrôles
    this.visible = uniform(0);
    this.bounds = uniform(new Vector4(0, 0, 1, 1));
    this.motion = uniform(1);
    this.entrance = uniform(1);
    this.exit = uniform(0); // secondes écoulées depuis le début de la sortie
    this.leaving = false;
    this.menuRowGap = uniform(ROW_GAP);
    this.titleScale = TITLE_SCALE.initial;
    this.titleZoom = uniform(TITLE_SCALE.initial * TITLE_SIZE / 100);
    this.title = new MenuTitle();
    this.menuX = 78;
    this.rowGap = ROW_GAP;
    const artwork = texture(this.map);
    const controlsArt = texture(this.controlsMap);

    this.composite = Fn(([base, screenUv]) => {
      const { visible, bounds, motion, entrance, exit, menuRowGap, titleZoom, page, returning, controlsTime } = this;
      const result = base.toVar();
      If(visible.greaterThan(0), () => {
        const uv = screenUv.sub(bounds.xy).div(bounds.zw).toVar();
        If(uv.x.greaterThanEqual(0).and(all(uv.lessThanEqual(1))), () => {
          const progress = mix(1, entrance, motion).toVar();
          const y = uv.y.mul(HEIGHT);
          If(page.equal(PAGES.controls), () => {
            const row = CONTROLS_LIMITS.reduce((sum, limit) => sum.add(step(limit, y)), float(0)).toVar();
            const start = row.mul(ROW_STAGGER * ENTRANCE_SECONDS);
            const rowIn = smoothstep(0, ROW_FADE * ENTRANCE_SECONDS, controlsTime.sub(start))
              .mul(rowVisibility(exit, row, CONTROLS_ROWS.length)).toVar();
            const x = uv.x.sub(rowIn.oneMinus().mul(ROW_SLIDE / ART_WIDTH));
            const art = controlsArt.sample(vec2(x, uv.y)).level(0).toVar();
            result.rgb.assign(mix(result.rgb, art.rgb, art.a.mul(rowIn)));
          }).ElseIf(y.lessThan(MENU_TOP), () => {
            const pivot = vec2(ART_WIDTH / 2, 200);
            const point = uv.mul(vec2(ART_WIDTH, HEIGHT)).sub(pivot).div(titleZoom).add(pivot).toVar();
            const screenTop = pivot.y.sub(bounds.y.mul(HEIGHT).div(bounds.w).add(pivot.y).div(titleZoom));
            this.title.composite(result, point, screenTop, progress, motion, exit, returning);
          }).Else(() => {
            const row = floor(y.sub(FIRST_ROW).div(menuRowGap).add(0.5)).clamp(0, MENU_ITEMS.length - 1);
            const menuIn = smoothstep(ROW_FADE_START, ROW_FADE_START + ROW_FADE, progress.sub(row.mul(ROW_STAGGER)))
              .mul(rowVisibility(exit, row, MENU_ITEMS.length));
            const x = uv.x.sub(menuIn.oneMinus().mul(ROW_SLIDE / ART_WIDTH));
            const art = artwork.sample(vec2(x, y.sub(MENU_TOP).div(MENU_HEIGHT))).level(0).toVar();
            result.rgb.assign(mix(result.rgb, art.rgb, art.a.mul(menuIn)));
          });
        });
      });
      return result;
    });
  }

  prepare() {
    this.drawControls();
    return this.title.prepare();
  }

  /** page : "menu" ou "controls". returning : le menu revient après un autre écran. */
  enter(page = "menu", { returning = false } = {}) {
    this.leaving = false;
    this.onLeft = null;
    this.page.value = PAGES[page];
    this.returning.value = Number(returning);
    this.controlsTime.value = this.motion.value ? 0 : CONTROLS_IN_SECONDS;
    this.visible.value = 1;
    this.exit.value = 0;
    this.entrance.value = 1 - this.motion.value;
  }

  /**
   * Fait sortir le titre par le haut et les textes en fondu, ou masque tout de suite
   * (sans `animate` ou en mouvement réduit). onLeft : appelé une fois l'écran vide.
   */
  leave(animate, onLeft = null) {
    this.leaving = Boolean(animate && this.visible.value && this.motion.value);
    this.onLeft = onLeft;
    if (!this.leaving) this.finishLeaving();
  }

  finishLeaving() {
    this.leaving = false;
    this.visible.value = 0;
    this.onLeft?.();
  }

  update(delta) {
    if (!this.visible.value) return;
    const onControls = this.page.value === PAGES.controls;
    if (!this.leaving) {
      if (onControls) this.controlsTime.value = Math.min(CONTROLS_IN_SECONDS, this.controlsTime.value + delta);
      else if (this.entrance.value < 1) {
        const before = this.entrance.value;
        this.entrance.value = Math.min(1, this.entrance.value + delta / ENTRANCE_SECONDS);
        for (const { at, part } of TITLE_FALL_SOUNDS) {
          if (before < at && this.entrance.value >= at) this.onTitleFall?.(part);
        }
      }
      return;
    }
    this.exit.value += delta;
    if (this.exit.value >= (onControls ? CONTROLS_EXIT_SECONDS : TITLE_EXIT_SECONDS)) this.finishLeaving();
  }

  resize(viewWidth, viewHeight) {
    const compact = viewWidth / viewHeight < 1.15;
    const scale = Math.min(viewWidth * (compact ? 0.96 : 0.55) / WIDTH, viewHeight * 0.89 / HEIGHT, 0.68);
    const width = WIDTH * scale;
    const height = HEIGHT * scale;
    const left = viewWidth * (compact ? 0.5 : 0.30) - width / 2;
    const top = viewHeight * (compact ? 0.095 : 0.065);
    this.menuX = compact ? (WIDTH - BUTTON_WIDTH) / 2 : 78;
    this.rowGap = compact ? Math.min((HEIGHT - FIRST_ROW) / (MENU_ITEMS.length - 0.5), Math.max(ROW_GAP, 44 / scale)) : ROW_GAP;
    this.menuRowGap.value = this.rowGap;
    this.bounds.value.set((left - SIDE_BLEED * scale) / viewWidth, top / viewHeight, ART_WIDTH * scale / viewWidth, height / viewHeight);
    return {
      left, top, width, height,
      buttonLeft: this.menuX * scale,
      backLeft: (CONTROLS_X - LABEL_INSET) * scale,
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
    setLabelStyle(ctx);

    const left = this.menuX + LABEL_INSET;
    for (const [index, item] of MENU_ITEMS.entries()) {
      const y = FIRST_ROW + index * this.rowGap;
      ctx.font = index === 0 ? PLAY_FONT : MENU_FONT;
      drawMenuLabel(ctx, item.toUpperCase(), left, y, selected === index);
    }
    ctx.restore();
    this.map.needsUpdate = true;
  }

  drawControls() {
    const ctx = this.controlsMap.image.getContext("2d");
    ctx.clearRect(0, 0, ART_WIDTH, HEIGHT);
    ctx.save();
    ctx.translate(SIDE_BLEED, 0);
    setLabelStyle(ctx);
    ctx.font = MENU_FONT;
    for (const { label, y, active } of CONTROLS_ROWS) drawMenuLabel(ctx, label.toUpperCase(), CONTROLS_X, y, active);
    ctx.restore();
    this.controlsMap.needsUpdate = true;
  }

  get backPosition() {
    return CONTROLS_ROWS.at(-1).y / HEIGHT;
  }

  rowPosition(index) {
    return (FIRST_ROW + index * this.rowGap) / HEIGHT;
  }

  destroy() {
    this.map.dispose();
    this.controlsMap.dispose();
    this.title.destroy();
  }
}
