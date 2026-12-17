import { UI_COLORS } from "../colors.js";
import { pixelFont } from "../typography.js";
import { HudShape, paint, paintSilhouette, PALETTES, SLANT } from "./hudStyle.js";

// Bouteille de whisky couchée dont le niveau représente les vies restantes.
// Le liquide est simulé par deux ressorts (inclinaison et creux de la surface),
// excités par la rotation du Père Noël et par la perte d’une vie.
const LENGTH = 112;
const HEIGHT = 30;
const CENTER = HEIGHT / 2;
const LIQUID_START = 5; // laisse voir le culot en verre épais
const LIQUID_FULL = 80;
const SURFACE_STEP = 2; // espacement des points de la surface

const BODY = "M2 0H73C80 0 82 4 84 9.5H95V20.5H84C82 26 80 30 73 30H2L0 28V2Z";
const COLLAR = "M94 7.5H98V22.5H94Z";
const CORK = "M98 6.5H111L112 7.5V22.5L111 23.5H98Z";
const LABEL = { x: 23, y: 6, width: 32, height: 18 };

const body = new Path2D(BODY);
const silhouette = new Path2D(BODY + COLLAR + CORK);

const MAX_STEP = 1 / 60;
const MAX_TILT = 11;
const MAX_DENT = 6;
const FLASH_DURATION = 0.35;

const clamp = (value, limit) => Math.max(-limit, Math.min(limit, value));
/** Arrêts d’un dégradé en bandes nettes, d’après une liste de [fin, couleur]. */
const bands = (list) => list.flatMap(([end, color], index) => [[index ? list[index - 1][0] : 0, color], [end, color]]);

const WHISKY = bands([[0.45, "#ffc632"], [0.76, "#f29410"], [1, "#bb5905"]]);
const CORK_COLORS = bands([[0.4, "#ecb87c"], [0.66, "#c58449"], [1, "#8a4f2c"]]);

export default class LifeBottle extends HudShape {
  constructor(className) {
    super(className, HEIGHT);
    this.width = LENGTH + HEIGHT * SLANT;
    this.element.setAttribute("role", "img");
    this.reset();
  }

  render(metrics) {
    super.render(metrics);
    this.refreshColors();
  }

  /** Prépare les décors fixes : derrière le liquide (un par palette) et devant. */
  refreshColors() {
    if (!this.metrics) return;
    const options = { scale: this.metrics.scale, height: HEIGHT, slant: SLANT };
    const createLayer = (drawLayer) => {
      const canvas = document.createElement("canvas");
      canvas.width = this.element.width;
      canvas.height = this.element.height;
      const context = canvas.getContext("2d");
      drawLayer(context, (path, style) => {
        const shape = typeof path === "string" ? new Path2D(path) : path;
        paint(context, shape, { ...options, ...style });
      });
      return canvas;
    };
    const createBack = (palette) => createLayer((context, add) => {
      paintSilhouette(context, silhouette, palette, options);
      add(BODY, { fill: "#56301b" });
      add(`M0 0H${LIQUID_START}V${HEIGHT}H0Z`, { fill: "#bc8042", clip: body });
    });
    this.backLayers = { gold: createBack("gold"), danger: createBack("danger") };

    const { x, y, width, height } = LABEL;
    const { shadow, top, bottom } = PALETTES.gold;
    const label = `M${x} ${y}h${width}v${height}h${-width}Z`;
    this.frontLayer = createLayer((context, add) => {
      add("M4 4H76L80 7H4Z", { fill: "#fff", alpha: 0.5, clip: body });
      add(BODY, { fill: top, stroke: 3, clip: body });
      add(label, { fill: shadow, outline: 0.9 });
      add(label, { fill: UI_COLORS.cream });
      add(`M${x} ${y + 1.6}h${width}v1.2h${-width}ZM${x} ${y + height - 2.8}h${width}v1.2h${-width}Z`, { fill: bottom });
      add((context) => {
        context.font = pixelFont(13);
        context.textBaseline = "alphabetic";
        context.fillText("XXX", x + 4, y + 13, width - 8);
      }, { fill: shadow });
      add(CORK, { fill: CORK_COLORS });
      add(COLLAR, { fill: top });
    });
    this.draw();
  }

  reset() {
    this.lives = null;
    this.roll = null;
    this.level = 1;
    this.time = 0;
    this.flash = 0;
    this.tilt = 0;
    this.tiltSpeed = 0;
    this.dent = 0;
    this.dentSpeed = 0;
    this.shake?.cancel();
  }

  /** Contour rouge quand une vie part, puis en clignotant sur la dernière. */
  get currentPalette() {
    return this.flash > 0 || (this.lives === 1 && Math.sin(this.time * 7) > 0) ? "danger" : "gold";
  }

  update(lives, maxLives, roll, delta) {
    if (lives !== this.lives) {
      if (this.lives === null) this.level = lives / maxLives;
      else if (lives < this.lives) this.hit();
      this.lives = lives;
      this.element.setAttribute("aria-label", "Vies : " + lives + " sur " + maxLives);
    }

    // La rotation du joueur fait tanguer le whisky.
    if (this.roll !== null) this.tiltSpeed += clamp(roll - this.roll, 0.6) * 100;
    this.roll = roll;

    this.time += delta;
    this.flash = Math.max(0, this.flash - delta);
    this.level += (lives / maxLives - this.level) * (1 - Math.exp(-4 * delta));
    for (let rest = Math.min(delta, 0.1); rest > 0; rest -= MAX_STEP) this.slosh(Math.min(rest, MAX_STEP));
    this.draw();
  }

  slosh(step) {
    this.tiltSpeed += (-90 * this.tilt - 2.6 * this.tiltSpeed) * step;
    this.dentSpeed += (-190 * this.dent - 4 * this.dentSpeed) * step;
    this.tilt = clamp(this.tilt + this.tiltSpeed * step, MAX_TILT);
    this.dent = clamp(this.dent + this.dentSpeed * step, MAX_DENT);
  }

  hit() {
    this.flash = FLASH_DURATION;
    this.tiltSpeed += 95;
    this.dentSpeed -= 95;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.shake?.cancel();
    this.shake = this.element.animate([
      { transform: "none" },
      { transform: "translate(-3%, 8%) rotate(-3deg)" },
      { transform: "translate(3%, -8%) rotate(2.5deg)" },
      { transform: "translate(-2%, 4%) rotate(-1.5deg)" },
      { transform: "none" },
    ], { duration: 420, easing: "ease-out" });
  }

  draw() {
    if (!this.frontLayer) return;
    // Le mouvement s’éteint avec le niveau : une bouteille vide reste vide.
    const agitation = Math.min(1, this.level * 6);
    const front = [];
    const back = [];
    for (let y = 0; y <= HEIGHT; y += SURFACE_STEP) {
      const v = (y - CENTER) / CENTER;
      const swell = Math.sin(this.time * 1.8) * 1.8 * v;
      const ripple = Math.sin(this.time * 5.2 + y * 0.55) * 0.8;
      const motion = this.tilt * v + this.dent * (1 - 2 * v * v) + swell + ripple;
      const x = LIQUID_START + this.level * (LIQUID_FULL - LIQUID_START) + motion * agitation;
      front.push(`${x.toFixed(2)} ${y}`);
      // Arrière de la surface, vu à travers le verre : donne du volume au liquide.
      back.push(`${(x + 5 * Math.sqrt(1 - v * v) * agitation).toFixed(2)} ${y}`);
    }
    const close = (points) => `M${LIQUID_START} 0L${points.join("L")}L${LIQUID_START} ${HEIGHT}Z`;
    const { context, metrics: { scale } } = this;
    const options = { scale, height: HEIGHT, slant: SLANT, clip: body };
    context.clearRect(0, 0, this.element.width, this.element.height);
    context.drawImage(this.backLayers[this.currentPalette], 0, 0);
    paint(context, new Path2D(close(back)), { ...options, fill: "#6b2708" });
    paint(context, new Path2D(close(front)), { ...options, fill: WHISKY });
    paint(context, new Path2D("M" + front.join("L")), { ...options, fill: "#fff0b8", stroke: 1.8 });
    context.drawImage(this.frontLayer, 0, 0);
  }
}
