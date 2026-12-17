import { CanvasTexture, LinearFilter, SRGBColorSpace, Vector2, Vector3 } from "three/webgpu";
import { If, all, bool, float, max, mix, sin, smoothstep, step, texture, time, uniform, vec2, vec3 } from "three/tsl";
import { UI_COLORS } from "../colors.js";
import { drawMenuGarland } from "../Components/MenuGarland.js";
import { pixelFont } from "../typography.js";

const ATLAS_WIDTH = 1520;
const ATLAS_HEIGHT = 1070;
const TITLE_INSET = 144;
const WHITE_WORD_GAP = 29;
const HOLY_START = 0.08;
const HOLY_LANDING = 0.265;
const PUNCTUATION_START = 0.423;
const PUNCTUATION_LANDING = 0.595;
const LAST_ROW_OFFSET_X = -24;
const LAST_ROW_PAIR_SPACING = { H: -13, I: 18 };
const EXCLAMATION_SPLIT = -22;
const EXCLAMATION_DOT_OFFSET = 28;
const PARTS = {
  white: { origin: [144, 0], size: [700, 245], atlas: [0, 0] },
  holy: { origin: [100, 160], size: [900, 365], atlas: [0, 245] },
  punctuation: { origin: [830, 365], size: [420, 460], atlas: [1100, 0] },
};

const LETTERS = [
  { text: "S", offsetY: 0, angle: -0.085, start: 0.348, landing: 0.51, origin: [88, 365], size: [345, 460], atlas: [0, 610] },
  { text: "H", offsetY: -12, angle: -0.14, start: 0.32, landing: 0.438, origin: [307, 365], size: [355, 460], atlas: [345, 610] },
  { text: "I", offsetY: 3, angle: 0.025, start: 0.36, landing: 0.55, origin: [528, 365], size: [302, 460], atlas: [700, 610] },
  { text: "T", offsetY: -15, angle: -0.21, start: 0.335, landing: 0.472, origin: [650, 365], size: [411, 460], atlas: [1002, 610] },
];
// Sortie, en secondes : les trois lignes partent ensemble, les lettres d'une ligne sont un peu décalées.
const EXIT_DURATION = 0.5;
const EXIT_DELAYS = [0.05, 0, 0.09, 0.03];
const PUNCTUATION_EXIT_DELAY = 0.13;
const EXIT_WINDUP = 1.2; // élan vers le bas avant de remonter (0 : aucun)
export const TITLE_EXIT_SECONDS = EXIT_DURATION + Math.max(...EXIT_DELAYS, PUNCTUATION_EXIT_DELAY);
// Les lettres de la police penchent : les coupes entre elles suivent cette pente, mesurée sur les glyphes.
const CUT_SLANT = 0.18;
const CUT_OFFSET = -4.5;
const WHITE_LINE = { x: 84, y: 156, angle: 0.045 };
const HOLY_LINE = { x: 88, y: 416, angle: -0.065 };
const FIRST_LANDING = Math.min(...LETTERS.map(({ landing }) => landing));

const WHITE = {
  font: pixelFont(93.68),
  letterSpacing: "17px",
  fill: UI_COLORS.cream,
  shadows: [
    [0, -3.2, UI_COLORS.pine],
    [-3.2, 0, UI_COLORS.pine],
    [3.2, 0, UI_COLORS.pine],
    [0, 14.5, "#334b43"],
    [0, 7.5, "#a8bdb0"],
  ],
};

const RED = {
  font: pixelFont(153.65),
  letterSpacing: "14px",
  gradient: [[0, "#e24a3b"], [0.48, "#bd1e24"], [1, "#7d1018"]],
  shadows: [
    [0, 14, "#570e16"],
    [0, 7.2, "#fff0d6"],
    [2.8, 0, "#7d1018"],
    [-2.8, 0, "#7d1018"],
  ],
  glow: "#d92b26",
};

// Les glyphes qui tombent séparément ont des inclinaisons différentes.
const LAST_ROW = { ...RED, letterSpacing: "24px" };

const SNOW_PIXELS = [
  [256, 716, -96, -66, 8], [327, 716, -53, -86, 6], [426, 720, -26, -48, 9],
  [510, 718, -16, -80, 6], [618, 714, 33, -72, 7], [706, 715, 53, -45, 8],
  [824, 709, 69, -83, 6], [896, 713, 112, -57, 8],
];

function setFont(ctx, style) {
  ctx.font = style.font;
  ctx.letterSpacing = style.letterSpacing;
}

function paintHatShape(ctx, points, fill) {
  const path = new Path2D();
  path.moveTo(...points[0]);
  for (const point of points.slice(1)) path.lineTo(...point);
  path.closePath();

  ctx.save();
  ctx.translate(0, 1.15);
  ctx.fillStyle = "#581F2C";
  ctx.fill(path);
  ctx.restore();
  ctx.strokeStyle = "#632631";
  ctx.lineWidth = 0.95;
  ctx.stroke(path);
  ctx.fillStyle = fill;
  ctx.fill(path);
}

function paintHat(ctx, x, y) {
  ctx.save();
  ctx.translate(TITLE_INSET + x - 34, y - 296);
  ctx.scale(7.05, 7.05);
  const gradient = ctx.createLinearGradient(0, 1, 0, 20);
  gradient.addColorStop(0, "#D6321B");
  gradient.addColorStop(0.5, "#AC2217");
  gradient.addColorStop(1, "#71170E");

  paintHatShape(ctx, [
    [2, 18], [2, 9], [3, 9], [3, 6], [5, 6], [5, 4], [8, 4], [8, 2],
    [12, 2], [12, 1], [18, 1], [18, 2], [21, 2], [21, 4], [23, 4], [23, 8],
    [19, 8], [19, 10], [14, 10], [14, 12], [10, 12], [10, 14], [7, 14],
    [7, 17], [6, 17], [6, 20], [3, 20], [3, 18],
  ], gradient);
  ctx.fillStyle = "#EF5530";
  ctx.fillRect(9, 3, 5, 1);
  ctx.fillRect(14, 2, 4, 1);
  ctx.fillRect(6, 5, 3, 1);

  const cream = ctx.createLinearGradient(0, 7, 0, 16);
  cream.addColorStop(0.35, WHITE.fill);
  cream.addColorStop(1, "#D1C4A9");
  paintHatShape(ctx, [
    [6, 14], [6, 12], [9, 12], [9, 10], [12, 10], [12, 9], [15, 9],
    [15, 8], [19, 8], [19, 7], [23, 7], [23, 8], [24, 8], [24, 11],
    [20, 11], [20, 12], [16, 12], [16, 13], [13, 13], [13, 14],
    [10, 14], [10, 16], [7, 16], [7, 14],
  ], cream);
  paintHatShape(ctx, [
    [2, 20], [3, 20], [3, 19], [6, 19], [6, 20], [7, 20], [7, 23],
    [6, 23], [6, 24], [3, 24], [3, 23], [2, 23],
  ], WHITE.fill);
  ctx.restore();
}

function paintGarland(ctx) {
  const letter = ctx.measureText("Y");
  const letterX = ctx.measureText("HOLY").width - letter.width;
  const left = 12 - letter.actualBoundingBoxLeft;
  const right = letter.actualBoundingBoxRight - 12;
  const top = 6 - letter.actualBoundingBoxAscent;
  drawMenuGarland(ctx, [letterX + left, top], [letterX + (left + right) / 2, top + 19],
    [letterX + right, top], [0.2, 0.4, 0.6, 0.8]);
}

function paintCigaretteTip(ctx) {
  const top = -ctx.measureText("!").actualBoundingBoxAscent;
  const tip = ctx.createLinearGradient(0, top, 0, top + 24);
  for (const [stop, color] of [
    [0, "#FFBA58"], [0.12, "#F36D3C"], [0.16, "#4D242B"], [0.32, "#51434A"],
    [0.37, "#A89A91"], [0.47, "#D5C7B4"], [0.51, "#FFF1D8"],
    [0.86, "#E4C8AB"], [0.93, "#A43F32"], [1, "#A43F3200"],
  ]) tip.addColorStop(stop, color);
  ctx.fillStyle = tip;
  ctx.fillText("!", 0, 0);
}

function fillTitleGlyph(ctx, { text, clip }, x, y) {
  if (!clip) {
    ctx.fillText(text, x, y);
    return;
  }
  const [top, bottom] = clip;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x - 16, y + top, 88, bottom - top);
  ctx.clip();
  ctx.fillText(text, x, y);
  ctx.restore();
}

function paintText(ctx, label, flatColor) {
  const { x, y, scale, angle, style } = label;
  ctx.save();
  setFont(ctx, style);
  ctx.translate(TITLE_INSET + x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);

  if (flatColor) {
    ctx.fillStyle = flatColor;
  } else {
    for (const [dx, dy, color] of style.shadows) {
      ctx.fillStyle = color;
      fillTitleGlyph(ctx, label, dx, dy);
    }
    if (style.gradient) {
      const gradient = ctx.createLinearGradient(0, -118, 0, 0);
      for (const [stop, color] of style.gradient) gradient.addColorStop(stop, color);
      ctx.fillStyle = gradient;
    } else {
      ctx.fillStyle = style.fill;
    }
  }
  fillTitleGlyph(ctx, label, 0, 0);
  if (label.garland && !flatColor) paintGarland(ctx);
  if (label.cigaretteTip && !flatColor) paintCigaretteTip(ctx);
  ctx.restore();

  if (label.hat && !flatColor) paintHat(ctx, x, y);
}

function paintPart(ctx, part, labels, glowBlur = 0) {
  const [x, y] = part.origin;
  const [width, height] = part.size;
  const [atlasX, atlasY] = part.atlas;
  ctx.save();
  ctx.beginPath();
  ctx.rect(atlasX, atlasY, width, height);
  ctx.clip();
  ctx.translate(atlasX - x, atlasY - y);

  if (glowBlur) {
    const mask = document.createElement("canvas");
    mask.width = width;
    mask.height = height;
    const maskCtx = mask.getContext("2d");
    maskCtx.translate(-x, -y);
    for (const label of labels) paintText(maskCtx, label, RED.glow);
    ctx.save();
    ctx.globalAlpha = 0.30;
    ctx.filter = "blur(" + glowBlur + "px)";
    ctx.drawImage(mask, x, y);
    ctx.restore();
  }
  for (const label of labels) paintText(ctx, label);
  ctx.restore();
}

function fall(progress, start, landing, top, impactDistance) {
  const drop = progress.sub(start).div(landing - start).clamp(0, 1);
  const contact = progress.sub(landing);
  const travel = drop.mul(drop).mul(drop);
  const compression = smoothstep(0, 0.012, contact).sub(smoothstep(0.025, 0.047, contact));
  const rebound = smoothstep(0.031, 0.075, contact).sub(smoothstep(0.08, 0.14, contact));
  return travel.oneMinus().mul(top)
    .add(compression.mul(impactDistance))
    .sub(rebound.mul(impactDistance * 0.85));
}

/** Décalage vertical de sortie : une lettre prend son élan vers le bas, puis file au-dessus de l'écran. */
function rise(exit, delay, top) {
  const t = exit.sub(delay).div(EXIT_DURATION).clamp(0, 1);
  return t.mul(EXIT_WINDUP + 1).sub(EXIT_WINDUP).mul(t).mul(t).mul(top);
}

export default class MenuTitle {
  constructor() {
    const canvas = document.createElement("canvas");
    canvas.width = ATLAS_WIDTH;
    canvas.height = ATLAS_HEIGHT;
    this.context = canvas.getContext("2d");
    this.map = new CanvasTexture(canvas);
    this.map.colorSpace = SRGBColorSpace;
    this.map.flipY = false;
    this.map.minFilter = LinearFilter;
    this.map.generateMipmaps = false;
    this.artwork = texture(this.map);
    this.ember = uniform(new Vector2());
    // Limites entre les quatre lettres de « HO HO » et de « HOLY », le long de leur ligne de base.
    this.whiteCuts = uniform(new Vector3());
    this.holyCuts = uniform(new Vector3());
  }

  prepare() {
    const ctx = this.context;
    setFont(ctx, WHITE);
    const word = ctx.measureText("HO");
    const wordWidth = word.actualBoundingBoxLeft + word.actualBoundingBoxRight;
    const whiteScale = 517 / (2 * wordWidth + WHITE_WORD_GAP);
    const { angle } = WHITE_LINE;
    const spacing = (wordWidth + WHITE_WORD_GAP) * whiteScale;
    const firstHo = { ...WHITE_LINE, text: "HO", scale: whiteScale, style: WHITE };
    const secondHo = { ...firstHo, x: firstHo.x + spacing * Math.cos(angle), y: firstHo.y + spacing * Math.sin(angle) };
    paintPart(ctx, PARTS.white, [firstHo, secondHo]);
    const cutAfter = (text, style, scale) => (ctx.measureText(text).width - parseFloat(style.letterSpacing) / 2 + CUT_OFFSET) * scale;
    const whiteCut = cutAfter("H", WHITE, whiteScale);
    this.whiteCuts.value.set(whiteCut, spacing + (CUT_OFFSET - WHITE_WORD_GAP / 2) * whiteScale, spacing + whiteCut);

    setFont(ctx, RED);
    const holyScale = 555 / ctx.measureText("HOLY").width;
    this.holyCuts.value.set(...["H", "HO", "HOL"].map((text) => cutAfter(text, RED, holyScale)));
    const holy = { ...HOLY_LINE, text: "HOLY", scale: holyScale, style: RED, garland: true };
    paintPart(ctx, PARTS.holy, [holy], 34);

    setFont(ctx, LAST_ROW);
    const lastRowScale = 870 / ctx.measureText("SHIT!").width;
    let nextX = 39;
    for (const part of LETTERS) {
      const { text, offsetY, angle } = part;
      const label = {
        text, x: nextX, y: 708 + offsetY, scale: lastRowScale, angle, style: LAST_ROW,
        hat: text === "S",
      };
      paintPart(ctx, part, [label], 38);
      nextX += ctx.measureText(text).width * lastRowScale + (LAST_ROW_PAIR_SPACING[text] ?? 0);
    }
    const punctuation = {
      text: "!", x: nextX - 43, y: 708, scale: lastRowScale, angle: 0.13, style: LAST_ROW,
      clip: [-160, EXCLAMATION_SPLIT], cigaretteTip: true,
    };
    const sine = Math.sin(punctuation.angle);
    const cosine = Math.cos(punctuation.angle);
    const dot = {
      ...punctuation,
      x: punctuation.x - sine * EXCLAMATION_DOT_OFFSET,
      y: punctuation.y + cosine * EXCLAMATION_DOT_OFFSET,
      clip: [EXCLAMATION_SPLIT, 12],
      cigaretteTip: false,
    };
    paintPart(ctx, PARTS.punctuation, [punctuation, dot], 29);
    const bounds = ctx.measureText("!");
    const tipX = (bounds.actualBoundingBoxRight - bounds.actualBoundingBoxLeft) / 2;
    const tipY = -bounds.actualBoundingBoxAscent + 1;
    this.ember.value.set(
      TITLE_INSET + punctuation.x + lastRowScale * (tipX * cosine - tipY * sine),
      punctuation.y + lastRowScale * (tipX * sine + tipY * cosine),
    );
    this.map.needsUpdate = true;
  }

  /** Dessine une ligne lettre par lettre, pour que chacune sorte à son rythme. */
  drawLine(result, point, part, line, cuts, opacity, shift, exit, top) {
    const limits = [float(-10000), cuts.x, cuts.y, cuts.z, float(10000)];
    const origin = vec2(TITLE_INSET + line.x, line.y);
    const cos = Math.cos(line.angle);
    const sin = Math.sin(line.angle);
    // Position le long de la ligne de base, corrigée de la pente des lettres selon la hauteur.
    const across = vec2(cos - CUT_SLANT * sin, sin + CUT_SLANT * cos);
    for (const [index, delay] of EXIT_DELAYS.entries()) {
      const offset = vec2(0, shift.add(rise(exit, delay, top))).toVar();
      const along = point.sub(offset).sub(origin).dot(across);
      const inside = along.greaterThanEqual(limits[index]).and(along.lessThan(limits[index + 1]));
      this.drawPart(result, point, part, opacity, offset, inside);
    }
  }

  drawPart(result, point, part, opacity, shift, inside = bool(true)) {
    const local = point.sub(vec2(...part.origin)).sub(shift).toVar();
    const size = vec2(...part.size);
    If(inside.and(opacity.greaterThan(0)).and(all(local.greaterThanEqual(0))).and(all(local.lessThan(size))), () => {
      const atlasPixel = local.clamp(vec2(0.5), size.sub(0.5)).add(vec2(...part.atlas));
      const sample = this.artwork.sample(atlasPixel.div(vec2(ATLAS_WIDTH, ATLAS_HEIGHT))).level(0).toVar();
      result.rgb.assign(mix(result.rgb, sample.rgb, sample.a.mul(opacity)));
    });
  }

  /**
   * `returning` : 1 au retour d'un autre écran, où « HO HO » retombe aussi (à l'ouverture, il est déjà en place).
   * `progress` : arrivée, de 0 à 1.
   * `exit` : secondes écoulées depuis le début de la sortie.
   */
  composite(result, titlePoint, screenTop, progress, motion, exit, returning) {
    const drift = vec2(sin(time.mul(0.84)).mul(4), sin(time.mul(1.28)).mul(9));
    const point = titlePoint.sub(drift.mul(smoothstep(0.76, 0.9, progress)).mul(motion)).toVar();
    const lastRowPoint = point.sub(vec2(LAST_ROW_OFFSET_X, 0)).toVar();
    const holy = fall(progress, HOLY_START, HOLY_LANDING, screenTop.sub(455), 42);
    const punctuation = fall(progress, PUNCTUATION_START, PUNCTUATION_LANDING, screenTop.sub(775), 37)
      .add(rise(exit, PUNCTUATION_EXIT_DELAY, screenTop.sub(775))).toVar();

    const white = fall(progress, 0, HOLY_LANDING - HOLY_START, screenTop.sub(250), 42).mul(returning);
    this.drawLine(result, titlePoint, PARTS.white, WHITE_LINE, this.whiteCuts,
      float(1), white, exit, screenTop.sub(250));
    this.drawLine(result, point, PARTS.holy, HOLY_LINE, this.holyCuts,
      step(HOLY_START, progress), holy, exit, screenTop.sub(485));
    for (const [index, part] of LETTERS.entries()) {
      const shift = fall(progress, part.start, part.landing, screenTop.sub(755), 47)
        .add(rise(exit, EXIT_DELAYS[index], screenTop.sub(755)));
      this.drawPart(result, lastRowPoint, part, step(part.start, progress), vec2(0, shift));
    }
    this.drawPart(result, lastRowPoint, PARTS.punctuation, step(PUNCTUATION_START, progress), vec2(0, punctuation));
    this.drawSmoke(result, lastRowPoint, progress, motion, punctuation, exit);

    If(progress.greaterThan(FIRST_LANDING).and(progress.lessThan(1)).and(point.y.greaterThan(675)).and(point.y.lessThan(817)), () => {
      const coverage = float(0).toVar();
      for (const [index, [x, y, vx, vy, size]] of SNOW_PIXELS.entries()) {
        const { landing } = LETTERS[Math.floor(index / 2)];
        const age = progress.sub(landing).div(0.125).clamp(0, 1).toVar();
        const center = vec2(age.mul(vx).add(x), age.mul(vy).add(age.mul(age).mul(117)).add(y));
        const distance = lastRowPoint.sub(center).abs();
        const fade = smoothstep(0, 0.08, age).mul(smoothstep(0.35, 1, age).oneMinus());
        const flake = smoothstep(size / 2 - 0.8, size / 2 + 0.8, max(distance.x, distance.y)).oneMinus();
        coverage.assign(max(coverage, flake.mul(fade)));
      }
      result.rgb.assign(mix(result.rgb, vec3(0.86, 0.94, 1), coverage));
    });
  }

  drawSmoke(result, point, progress, motion, verticalShift, exit) {
    const smokeStart = PUNCTUATION_LANDING + 0.075;
    const fromEmber = point.sub(this.ember).sub(vec2(0, verticalShift)).toVar();
    If(progress.greaterThan(smokeStart)
      .and(all(fromEmber.greaterThan(vec2(-34, -190))))
      .and(all(fromEmber.lessThan(vec2(145, 12)))), () => {
      const rise = fromEmber.y.negate().div(178).clamp(0, 1).toVar();
      const phase = mix(0.8, time.mul(2.3), motion).toVar();
      const curl = sin(rise.mul(13).sub(phase)).mul(rise).mul(32);
      const trail = rise.mul(63).add(curl);
      const width = mix(4.5, 25, rise);
      const distance = fromEmber.x.sub(trail).abs().div(width);
      const plume = smoothstep(0.07, 1, distance).oneMinus();
      const variation = sin(rise.mul(23).sub(phase.mul(1.3))).mul(0.19).add(0.81);
      const fade = smoothstep(0, 0.07, rise).mul(smoothstep(0.38, 1, rise).oneMinus());
      const opacity = plume.mul(variation).mul(fade).mul(0.46).mul(smoothstep(smokeStart, 0.81, progress))
        .mul(smoothstep(0, 0.25, exit).oneMinus());
      result.rgb.assign(mix(result.rgb, vec3(0.62, 0.70, 0.77), opacity));
    });
  }

  destroy() {
    this.map.dispose();
  }
}
