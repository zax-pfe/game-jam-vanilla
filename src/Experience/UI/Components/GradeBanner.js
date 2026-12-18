import { HUD_STYLE, HudShape, PALETTES, paint } from "./hudStyle.js";
import HudText, { LETTER_OVERLAP } from "./HudText.js";

const GRADE_PALETTES = {
  chestnut: { top: "#fff1df", bottom: "#cf9a72", outline: "#bc7956", shadow: "#733e2c" },
  magenta: { ...PALETTES.magenta, shadow: "#8f207c" },
  amber: { top: "#ffffff", bottom: "#ffc94d", outline: "#f0861a", shadow: "#9c420e" },
};

// Message des bonnes actions : une traînée jaillit, puis les lettres arrivent une à une.
// Chaque palier a sa propre mise en scène, de la plus sobre à la plus spectaculaire :
// - Good (« ÇA PASSE! », châtain) : les lettres montent simplement, petites étincelles ;
// - Excellent (magenta) : elles s’écrasent, avec une onde de choc et une vague de lumière ;
// - Perfect (« HOLY SHIT! », ambre) : elles arrivent en tournoyant, avec halo et double salve d’étincelles.
const GRADES = {
  Good: {
    text: "ÇA PASSE!", palette: "chestnut",
    entrance: "rise", scale: 0.64, sparks: 8, glow: 0.3, waves: 0,
  },
  Excellent: {
    text: "EXCELLENT!", palette: "magenta",
    entrance: "slam", scale: 0.89, sparks: 22, glow: 0.7, waves: 1, shock: 1.35,
  },
  Perfect: {
    text: "HOLY SHIT!", palette: "amber",
    entrance: "spin", scale: 1.03, sparks: 40, glow: 1, waves: 2, shock: 1.45,
    spectacular: true,
  },
};

// Arrivée de chaque lettre : position de départ, puis écrasement et rebond.
const ENTRANCES = {
  rise: () => ["translateY(70%) scale(0.6)", "translateY(-14%) scale(1.06)", "translateY(4%)"],
  slam: () => ["translateY(-60%) scale(2.35)", "scale(0.8, 0.7)", "translateY(-10%) scale(1.12)"],
  spin: (index) => {
    const side = index % 2 === 0 ? -1 : 1;
    return [`translateY(${side * 115}%) rotate(${side * 165}deg) scale(2.2)`, "scale(0.75, 0.65)", "translateY(-12%) scale(1.14)"];
  },
};

// Durées en millisecondes.
const BAR_IN = 240;
const LETTERS_START = 145;
const LETTER_STAGGER = 32;
const LETTER_IN = 210;
const EXIT = 260;
const TWINKLE = 420;

const TWINKLE_COUNT = 26;
const BAR_OVERHANG = 40; // longueur visible de chaque côté du texte
const BAR_HEIGHT = 20;
const LETTER_SPACING = 3.2;
// Chaque point donne l’abscisse, le bord haut et le bord bas de la traînée.
const TRAIL_PROFILE = [[4, 4, 7], [14, 4, 7], [19, 7, 10], [27, 7, 10], [34, 8.5, 11.5], [46, 7, 13], [59, 6, 14]];
const TRAIL_STREAKS = [
  [[1, 11], [9, 11], [14, 14], [6, 14]],
  [[17, 15], [24, 15], [27, 17], [20, 17]],
];

const random = (min, max) => min + Math.random() * (max - min);

function barPath(length) {
  // Les deux extrémités se répondent par une rotation autour du centre.
  const opposite = ([x, y]) => [length - x, BAR_HEIGHT - y];
  const topEdge = TRAIL_PROFILE.map(([x, top]) => [x, top]);
  const bottomEdge = TRAIL_PROFILE.map(([x, , bottom]) => [x, bottom]);
  const ribbon = [...topEdge, ...bottomEdge.map(opposite).reverse(), ...topEdge.map(opposite), ...bottomEdge.reverse()];
  const polygons = [ribbon, ...TRAIL_STREAKS, ...TRAIL_STREAKS.map((streak) => streak.map(opposite))];
  return new Path2D(polygons.map((points) => "M" + points.map((point) => point.join(" ")).join("L") + "Z").join(" "));
}

class GradeBar extends HudShape {
  constructor() {
    super("hud__banner-bar", BAR_HEIGHT);
  }

  draw() {
    const { context, path, metrics: { scale } } = this;
    const { top, bottom, outline, shadow } = GRADE_PALETTES[this.palette];
    const options = { scale, height: BAR_HEIGHT };
    const fill = [[0, shadow], [0.18, outline], [0.31, bottom], [0.45, top], [0.47, "#fff"], [0.51, "#fff"],
      [0.62, bottom], [0.75, outline], [1, shadow]];
    context.clearRect(0, 0, context.canvas.width, context.canvas.height);
    paint(context, path, { ...options, fill: shadow, outline: 0.9, offset: [0, 0.8] });
    paint(context, path, { ...options, fill: outline, outline: 0.8 });
    paint(context, path, { ...options, fill });
  }
}

class GradeLetter extends HudText {
  draw() {
    this.drawWithThinOutline(GRADE_PALETTES[this.palette]);
  }
}

export default class GradeBanner {
  animations = [];

  constructor() {
    this.element = document.createElement("div");
    this.element.className = "hud__banner";
    this.element.setAttribute("aria-hidden", "true");
    this.element.hidden = true;
    this.element.innerHTML = `
      <div class="hud__banner-glow"></div>
      <div class="hud__banner-sparks"></div>
      <div class="hud__banner-letters"></div>
      <div class="hud__banner-letters"></div>`;
    [this.glow, this.sparks, this.shock, this.letters] = this.element.children;
    this.barShape = new GradeBar();
    this.bar = this.barShape.element;
    this.glow.after(this.bar);
  }

  static supports(grade) {
    return grade in GRADES;
  }

  show(grade) {
    this.clear();
    const { text, palette, entrance, scale, sparks, glow, waves, shock, spectacular } = GRADES[grade];
    const duration = HUD_STYLE.messageDuration * 1000;
    const texts = [...text].map((character) => new GradeLetter("", character, palette));
    const letters = texts.map(({ element }) => element);
    this.letters.replaceChildren(...letters);
    this.element.style.setProperty("--glow", GRADE_PALETTES[palette].outline);
    this.element.style.setProperty("--grade-scale", scale);
    this.element.hidden = false;

    // Lettres et barre partagent la même grille de pixels.
    const metrics = this.barShape.measure();
    const overlap = Math.round((LETTER_OVERLAP - LETTER_SPACING) * metrics.scale);
    this.element.style.setProperty("--overlap", overlap * metrics.pixel + "px");
    for (const letter of texts) letter.render(metrics);
    const columns = letters.reduce((sum, letter) => sum + letter.width - overlap, overlap);
    this.barShape.width = columns / metrics.scale + BAR_OVERHANG * 2;
    this.barShape.path = barPath(this.barShape.width);
    this.barShape.palette = palette;
    this.barShape.render(metrics);

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.play(this.element, [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.85 }, { opacity: 0 }], { duration });
    } else {
      const impact = LETTERS_START + (letters.length - 1) * LETTER_STAGGER + LETTER_IN * 0.6;
      this.animateBar(duration);
      this.animateLetters(letters, { entrance, waves, impact, duration });
      this.animateImpact(impact, glow);
      const salvos = [this.createSparks(sparks, palette, impact)];
      if (shock) {
        this.shock.replaceChildren(...[...text].map((character) => {
          const letter = new GradeLetter("", character, palette);
          letter.render(metrics);
          return letter.element;
        }));
        this.animateShock(impact, shock);
      }
      if (spectacular) {
        salvos.push(this.createSparks(Math.round(sparks * 0.6), palette, impact + 330), this.createTwinkles(palette, impact, duration - EXIT));
      }
      this.sparks.replaceChildren(...salvos.flat());
    }
    // Minuteur lié aux animations : il s’annule avec elles.
    this.play(this.element, [{ visibility: "visible" }, { visibility: "visible" }], { duration }).onfinish = () => this.clear();
  }

  play(element, keyframes, options) {
    const animation = element.animate(keyframes, { fill: "both", ...options });
    this.animations.push(animation);
    return animation;
  }

  /** La barre jaillit du centre puis se referme en un trait à la fin. */
  animateBar(duration) {
    this.play(this.bar, [
      { transform: "scale(0, 0.3)", filter: "brightness(3)", easing: "cubic-bezier(0.1, 0.9, 0.3, 1)" },
      { transform: "scale(1.1, 0.6)", filter: "brightness(3)", offset: 0.55, easing: "ease-out" },
      { transform: "scale(0.97, 1.2)", filter: "brightness(1.6)", offset: 0.8 },
      { transform: "none", filter: "brightness(1)" },
    ], { duration: BAR_IN });
    this.play(this.bar, [
      { transform: "none", filter: "brightness(1)" },
      { transform: "scale(1.08, 0.35)", filter: "brightness(2.2)", offset: 0.45 },
      { transform: "scale(0, 0.2)", filter: "brightness(3)" },
    ], { duration: EXIT, delay: duration - EXIT, easing: "ease-in", fill: "forwards" });
  }

  animateLetters(letters, { entrance, waves, impact, duration }) {
    for (const [index, letter] of letters.entries()) {
      const [from, squash, bounce] = ENTRANCES[entrance](index);
      this.play(letter, [
        { transform: from, opacity: 0, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)" },
        { transform: squash, opacity: 1, offset: 0.6, easing: "ease-out" },
        { transform: bounce, opacity: 1, offset: 0.8 },
        { transform: "none", opacity: 1 },
      ], { duration: LETTER_IN, delay: LETTERS_START + index * LETTER_STAGGER });

      // Une vague de lumière parcourt le mot sans surexposer les lettres.
      const exit = duration - EXIT - 60;
      const waveDuration = 300;
      for (let count = 0; count < waves; count++) {
        const wave = impact + 160 + count * 330 + index * 35;
        if (wave + waveDuration > exit) break;
        this.play(letter, [
          { transform: "none", filter: "brightness(1)" },
          { transform: "translateY(-12%)", filter: "brightness(1.3)" },
          { transform: "none", filter: "brightness(1)" },
        ], { duration: waveDuration, delay: wave, easing: "ease-in-out", fill: "none" });
      }
      this.play(letter, [
        { transform: "none", opacity: 1 },
        { transform: "scale(1.18, 0)", opacity: 1 },
      ], { duration: EXIT * 0.6, delay: exit, easing: "ease-in", fill: "forwards" });
    }
  }

  /** Onde de choc : une copie du mot grossit et s’efface. */
  animateShock(impact, size) {
    this.play(this.shock, [
      { transform: "none", opacity: 0.27, filter: "brightness(1.55)" },
      { transform: `scale(${size}, ${size * 1.25})`, opacity: 0, filter: "brightness(1.55)" },
    ], { duration: 420, delay: impact, easing: "cubic-bezier(0.1, 0.7, 0.4, 1)" });
    this.play(this.shock, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: impact, fill: "none" });
  }

  animateImpact(impact, strength) {
    this.play(this.glow, [
      { transform: "scale(0.3, 0.2)", opacity: 0 },
      { transform: "scale(1, 1)", opacity: strength, offset: 0.12 },
      { transform: "scale(1.25, 0.6)", opacity: 0 },
    ], { duration: 520, delay: impact - 40, easing: "ease-out" });
    const shake = 1.6 * strength;
    this.play(this.letters, [
      { transform: "none" },
      { transform: `translate(${-shake}%, ${shake * 5}%) scale(${1 + 0.12 * strength})` },
      { transform: `translate(${shake}%, ${-shake * 3}%) scale(1.03)` },
      { transform: `translate(${-shake / 2}%, 0)` },
      { transform: "none" },
    ], { duration: 260, delay: impact, easing: "ease-out" });
  }

  /** Étincelles en pixels, éjectées de toute la longueur du mot puis rattrapées par la gravité. */
  createSparks(count, palette, impact) {
    const { top, bottom, outline } = GRADE_PALETTES[palette];
    const colors = [top, bottom, outline];
    const sparks = Array.from({ length: count }, (_, index) => {
      const spark = document.createElement("i");
      spark.className = index % 3 === 0 ? "hud__spark hud__spark--star" : "hud__spark";
      spark.style.color = colors[index % colors.length];
      return spark;
    });
    for (const [index, spark] of sparks.entries()) {
      const side = (index + 0.5) / count - 0.5; // de -0,5 à 0,5 le long du mot
      const x = side * 130;
      const flightX = x + side * random(60, 140) + random(-12, 12);
      const flightY = random(14, 46) * (index % 2 === 0 ? -1 : 0.7);
      const at = (left, up, scale) => `translate(calc(var(--px) * ${left}), calc(var(--px) * ${up})) scale(${scale})`;
      this.play(spark, [
        { transform: at(x, 0, 1.6), opacity: 1, easing: "cubic-bezier(0.1, 0.8, 0.4, 1)" },
        { transform: at(flightX, flightY, 1.2), opacity: 1, offset: 0.55, easing: "ease-in" },
        { transform: at(flightX * 1.08, flightY + 16, 0), opacity: 1 },
      ], { duration: random(420, 850), delay: impact + random(-30, 50) });
      this.play(spark, [{ visibility: "hidden" }, { visibility: "hidden" }], { duration: impact - 30, fill: "none" });
    }
    return sparks;
  }

  /** Petites étoiles qui scintillent autour du mot jusqu’à sa sortie. */
  createTwinkles(palette, start, end) {
    const { top, bottom } = GRADE_PALETTES[palette];
    return Array.from({ length: TWINKLE_COUNT }, (_, index) => {
      const star = document.createElement("i");
      star.className = "hud__spark hud__spark--twinkle";
      star.style.color = index % 2 === 0 ? top : bottom;
      const x = ((index * 7) % TWINKLE_COUNT + 0.5) / TWINKLE_COUNT * 240 - 120; // réparties sur la largeur, dans le désordre
      const y = random(9, 30) * (index % 2 === 0 ? -1 : 1);
      const at = (size) => `translate(calc(var(--px) * ${x}), calc(var(--px) * ${y})) scale(${size})`;
      const delay = start + (index / TWINKLE_COUNT) * Math.max(0, end - TWINKLE - start);
      this.play(star, [
        { transform: at(0) }, { transform: at(random(0.8, 1.5)), offset: 0.4 }, { transform: at(0) },
      ], { duration: TWINKLE, delay, easing: "ease-in-out" });
      return star;
    });
  }

  clear() {
    for (const animation of this.animations) {
      animation.onfinish = null;
      animation.cancel();
    }
    this.animations = [];
    this.element.hidden = true;
    this.sparks.replaceChildren();
    this.letters.replaceChildren();
    this.shock.replaceChildren();
  }
}
