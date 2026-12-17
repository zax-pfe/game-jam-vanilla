import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector4 } from "three/webgpu";
import { Fn, If, all, float, floor, mix, smoothstep, step, texture, uniform, vec2 } from "three/tsl";
import { drawMenuLabel, ROW_FADE_SECONDS, ROW_EXIT_SECONDS, ROW_SLIDE } from "../Components/MenuLabel.js";
import { pixelFont } from "../typography.js";
import MenuDiagrams, { DIAGRAM_ASPECT } from "../Components/MenuDiagrams.js";
import { applyMenuVeil } from "../Components/MenuVeil.js";
import MenuScores, { SCORES_EXIT_SECONDS } from "./MenuScores.js";
import MenuTitle, { TITLE_EXIT_SECONDS } from "./MenuTitle.js";

export const MENU_ITEMS = ["Jouer", "Classement", "Contrôles", "Quitter"];
// Écran des contrôles : `y` est le centre de la ligne.
const CONTROLS_ROWS = [
  { label: "Contrôleur", y: 383 },
  { label: "Axis", y: 785 },
];
const CONTROLS_X = 8;
// Schémas 3D à droite des noms. Réduire la largeur les rapetisse.
const DIAGRAMS_AREA = { x: 360, width: 1400 };
const CONTROLS_LIMITS = CONTROLS_ROWS.slice(1).map(({ y }, index) => (y + CONTROLS_ROWS[index].y) / 2);
const PAGES = { menu: 0, controls: 1, scores: 2 };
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
const ROW_FADE = ROW_FADE_SECONDS / ENTRANCE_SECONDS;
const ROW_STAGGER = (1 - ROW_FADE_START - ROW_FADE) / (MENU_ITEMS.length - 1);
const CONTROLS_IN_SECONDS = (ROW_FADE + ROW_STAGGER * (CONTROLS_ROWS.length - 1)) * ENTRANCE_SECONDS;
const ROW_EXIT_DELAY = 0.05; // entre deux boutons, du bas vers le haut
const CONTROLS_EXIT_SECONDS = ROW_EXIT_SECONDS + ROW_EXIT_DELAY * (CONTROLS_ROWS.length - 1);
const EXIT_SECONDS = {
  [PAGES.menu]: TITLE_EXIT_SECONDS,
  [PAGES.controls]: CONTROLS_EXIT_SECONDS,
  [PAGES.scores]: SCORES_EXIT_SECONDS,
};
// Whoosh quand le titre tombe : avancée de l'entrée (0 → 1) où le son part.
// Le whoosh est le plus fort 0,17 s après son début : il part juste avant que le morceau touche le sol.
//   HOLY touche à 0,265 (0,44 s), les lettres de SHIT entre 0,44 et 0,55, le « ! » à 0,595.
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
    this.scores = new MenuScores();
    this.diagrams = new MenuDiagrams();
    this.diagramBounds = CONTROLS_ROWS.map(() => uniform(new Vector4(0, 0, 1, 1))); // une ligne chacun
    this.menuX = 78;
    this.rowGap = ROW_GAP;
    const artwork = texture(this.map);
    const controlsArt = texture(this.controlsMap);

    this.composite = Fn(([base, screenUv]) => {
      const { visible, bounds, motion, entrance, exit, menuRowGap, titleZoom, page, returning, controlsTime } = this;
      const result = base.toVar();
      If(visible.greaterThan(0).and(page.equal(PAGES.scores)), () => {
        this.scores.composite(result, screenUv, exit);
      }).ElseIf(visible.greaterThan(0), () => {
        If(page.equal(PAGES.controls), () => {
          applyMenuVeil(result, controlsTime, exit, CONTROLS_EXIT_SECONDS);
          for (const [row, area] of this.diagramBounds.entries()) {
            const diagramUv = screenUv.sub(area.xy).div(area.zw).toVar();
            this.diagrams.composite(result, diagramUv, row, (column) => (
              smoothstep(0, ROW_FADE_SECONDS, controlsTime.sub(column.add(row).min(1).mul(ROW_STAGGER * ENTRANCE_SECONDS)))
                .mul(rowVisibility(exit, float(row), CONTROLS_ROWS.length))
            ));
          }
        });
        const uv = screenUv.sub(bounds.xy).div(bounds.zw).toVar();
        If(uv.x.greaterThanEqual(0).and(all(uv.lessThanEqual(1))), () => {
          const progress = mix(1, entrance, motion).toVar();
          const y = uv.y.mul(HEIGHT);
          If(page.equal(PAGES.controls), () => {
            const row = CONTROLS_LIMITS.reduce((sum, limit) => sum.add(step(limit, y)), float(0)).toVar();
            const start = row.mul(ROW_STAGGER * ENTRANCE_SECONDS);
            const rowIn = smoothstep(0, ROW_FADE_SECONDS, controlsTime.sub(start))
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

  /** page : "menu", "controls" ou "scores". returning : le menu revient après un autre écran. */
  enter(page = "menu", { returning = false } = {}) {
    this.leaving = false;
    this.onLeft = null;
    this.page.value = PAGES[page];
    this.returning.value = Number(returning);
    this.controlsTime.value = this.motion.value ? 0 : CONTROLS_IN_SECONDS;
    if (page === "controls") this.diagrams.enter();
    if (page === "scores") this.scores.enter(Boolean(this.motion.value));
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

  /** Rendus 3D du menu, à faire avant de composer l'image. `force` : préchauffage au lancement. */
  render(renderer, force = false) {
    if (force || (this.visible.value && this.page.value === PAGES.controls)) this.diagrams.render(renderer);
  }

  updateEntrance(delta) {
    const before = this.entrance.value;
    this.entrance.value = Math.min(1, before + delta / ENTRANCE_SECONDS);
    for (const { at, part } of TITLE_FALL_SOUNDS) {
      if (before < at && this.entrance.value >= at) this.onTitleFall?.(part);
    }
  }

  update(delta) {
    if (!this.visible.value) return;
    const page = this.page.value;
    if (page === PAGES.controls) this.diagrams.update(delta, Boolean(this.motion.value));
    if (!this.leaving) {
      if (page === PAGES.scores) this.scores.update(delta);
      else if (page === PAGES.controls) this.controlsTime.value = Math.min(CONTROLS_IN_SECONDS, this.controlsTime.value + delta);
      else this.updateEntrance(delta);
      return;
    }
    this.exit.value += delta;
    if (this.exit.value >= EXIT_SECONDS[page]) this.finishLeaving();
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
    const diagramsLeft = left + DIAGRAMS_AREA.x * scale;
    const diagramsWidth = Math.min(DIAGRAMS_AREA.width * scale, viewWidth - diagramsLeft);
    const diagramsHeight = diagramsWidth / DIAGRAM_ASPECT;
    for (const [row, area] of this.diagramBounds.entries()) {
      area.value.set(
        diagramsLeft / viewWidth, (top + CONTROLS_ROWS[row].y * scale - diagramsHeight / 2) / viewHeight,
        diagramsWidth / viewWidth, diagramsHeight / viewHeight,
      );
    }
    this.scores.resize(viewWidth, viewHeight);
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
    for (const { label, y } of CONTROLS_ROWS) drawMenuLabel(ctx, label.toUpperCase(), CONTROLS_X, y, false);
    ctx.restore();
    this.controlsMap.needsUpdate = true;
  }

  rowPosition(index) {
    return (FIRST_ROW + index * this.rowGap) / HEIGHT;
  }

  destroy() {
    this.map.dispose();
    this.controlsMap.dispose();
    this.title.destroy();
    this.scores.destroy();
    this.diagrams.destroy();
  }
}
