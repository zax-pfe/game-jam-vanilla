import { UI_COLORS } from "../colors.js";

// Style commun au texte, à la barre des messages et à la bouteille du HUD.
// Les formes sont des tracés vectoriels, rendus sur une grille de gros pixels aux bords francs.

export const SLANT = 0.2; // décalage horizontal par unité de hauteur (italique)
export const MARGIN = 4; // place du contour et de l’ombre autour d’un dessin, en unités
const OUTLINE_WIDTH = 1.8;
const SHADOW_OFFSET = [1.4, 1.6];

// Réglages modifiables dans le debug du jeu, dossier « Interface ».
export const HUD_STYLE = {
  pixelSize: 0.5, // taille des pixels du HUD : 0,5 plus fin, 2 très gros
  scoreLabelSize: 0.7, // « SCORE: » et combo
  scoreSize: 0.8, // chiffres du score et points gagnés
  timerLabelSize: 0.7, // « TIME: »
  timerSize: 0.7, // chiffres du chrono
  bottleSize: 0.75,
  messageSize: 1.1, // « EXCELLENT! » et sa barre
  messageDuration: 1.7, // secondes
};

// Couleurs lumineuses du HUD arcade : remplissage (haut, bas), contour et ombre portée.
export const PALETTES = {
  cream: { top: "#ffffff", bottom: "#fff4d2", outline: "#12ad68", shadow: "#034a34" },
  candy: { top: "#ff8b72", bottom: "#ed2343", outline: "#fff4d3", shadow: "#820c2a" },
  pine: { top: "#a0ffcd", bottom: "#08a35a", outline: "#ffe471", shadow: "#04452e", metallic: true },
  magenta: { top: "#ffffff", bottom: "#ff9be6", outline: "#e72fc8", shadow: "#4b0b7d" },
  gold: { top: "#ffffe9", bottom: "#ffd21a", outline: "#fa9e05", shadow: "#6c2b02", metallic: true },
  mint: { top: "#ffffff", bottom: "#7df5b8", outline: "#10b478", shadow: "#063f4e" },
  fire: { top: "#ffffdb", bottom: "#ffae00", outline: "#fa3342", shadow: "#860f29" },
  danger: { top: "#ffffff", bottom: "#ffb3a5", outline: "#ff274b", shadow: "#810e2d" },
  bronze: { top: "#ffe9b8", bottom: "#d48636", outline: "#ffc86a", shadow: "#64320f", metallic: true },
  silver: { top: "#ffffff", bottom: "#b4d2ec", outline: "#efffff", shadow: "#3e5e91", metallic: true },
  brightGold: { top: "#fffffb", bottom: "#ffe52a", outline: "#ffbf04", shadow: "#a14102", metallic: true },
};

export function metallicGradient({ top, bottom }) {
  return [[0, top], [0.35, bottom], [0.48, bottom], [0.5, top], [0.64, top], [1, bottom]];
}

export const MENU_GOLD_STOPS = metallicGradient({
  top: UI_COLORS["menu-gold-highlight"],
  bottom: UI_COLORS["menu-gold-base"],
});

export const MENU_OUTLINE_WIDTH = 5.5;

/** Ombre portée, contour et liseré des éléments du menu. */
export function paintMenuLayers(ctx, { face, edge, depth, width }, stroke, fill) {
  const shadowX = width * 0.62;
  const shadowY = width * 0.72;
  ctx.lineWidth = width * 1.5;
  ctx.strokeStyle = ctx.fillStyle = depth;
  stroke(shadowX, shadowY);
  fill(shadowX, shadowY);
  ctx.strokeStyle = UI_COLORS.ink;
  stroke(0, 0);
  ctx.lineWidth = width;
  ctx.strokeStyle = edge;
  stroke(0, 0);
  ctx.fillStyle = face;
  fill(0, 0);
}

/** Côté d’un pixel du HUD en pixels CSS, aligné sur les pixels de l’écran. */
function getPixelSize() {
  const ratio = window.devicePixelRatio || 1;
  const size = Math.min(window.innerWidth * 0.002, window.innerHeight * 0.0036) * HUD_STYLE.pixelSize;
  return Math.max(1, Math.round(size * ratio)) / ratio;
}

const scratch = document.createElement("canvas").getContext("2d", { willReadFrequently: true });

/**
 * Peint une forme sans lissage : chaque pixel est plein ou vide.
 * La forme est un Path2D ou une fonction de dessin de texte.
 * `fill` : couleur, ou liste de [position, couleur] pour un dégradé vertical sur `height`.
 */
export function paint(context, path, { scale, fill, height = 1, outline = 0, stroke = 0, offset = [0, 0], slant = 0, clip, alpha = 1 }) {
  const { width, height: rows } = context.canvas;
  if (scratch.canvas.width !== width || scratch.canvas.height !== rows) {
    scratch.canvas.width = width;
    scratch.canvas.height = rows;
  }
  scratch.setTransform(1, 0, 0, 1, 0, 0);
  scratch.clearRect(0, 0, width, rows);
  scratch.save();
  const left = MARGIN + offset[0] + slant * height;
  scratch.setTransform(scale, 0, -slant * scale, scale, left * scale, (MARGIN + offset[1]) * scale);
  if (clip) scratch.clip(clip);
  let color = fill;
  if (Array.isArray(fill)) {
    color = scratch.createLinearGradient(0, 0, 0, height);
    for (const [position, value] of fill) color.addColorStop(position, value);
  }
  scratch.fillStyle = scratch.strokeStyle = color;
  scratch.lineJoin = "round";
  scratch.lineWidth = stroke || outline * 2;
  if (typeof path === "function") {
    path(scratch, !stroke, Boolean(stroke || outline));
  } else {
    if (!stroke) scratch.fill(path);
    if (stroke || outline) scratch.stroke(path);
  }
  scratch.restore();

  const image = scratch.getImageData(0, 0, width, rows);
  const { data } = image;
  for (let index = 3; index < data.length; index += 4) data[index] = data[index] > 127 ? 255 : 0;
  scratch.putImageData(image, 0, 0);
  context.globalAlpha = alpha;
  context.drawImage(scratch.canvas, 0, 0);
  context.globalAlpha = 1;
}

/** Forme pixelisée à trois couches : ombre portée, contour, puis remplissage en dégradé. */
export class HudShape {
  palette = "cream";

  constructor(className, height) {
    this.height = height;
    this.element = document.createElement("canvas");
    this.element.className = ("hud__shape " + className).trim();
    this.context = this.element.getContext("2d");
  }

  /** Tracé et largeur du dessin, en unités. `scale` : pixels par unité, pour s’aligner sur la grille. */
  build(scale) {
    return { path: this.path, width: this.width };
  }

  /** Taille des pixels et échelle du dessin, d’après la taille demandée en CSS (--px). */
  measure() {
    const unit = parseFloat(getComputedStyle(this.element).getPropertyValue("--px"));
    const pixel = getPixelSize();
    // Les traits font 4 unités : un multiple de 0,25 pixel par unité leur donne une épaisseur régulière.
    const scale = Math.max(2, Math.round((unit / pixel) * 4)) / 4;
    return { pixel, scale };
  }

  /** Redimensionne puis redessine. Sans effet tant que l’élément n’est pas dans la page. */
  render(metrics = this.element.isConnected ? this.measure() : this.metrics) {
    if (!metrics) return;
    this.metrics = metrics;
    const { pixel, scale } = metrics;
    const { path, width } = this.build(scale);
    this.path = path;
    const { element } = this;
    element.width = Math.ceil((width + MARGIN * 2) * scale);
    element.height = Math.ceil((this.height + MARGIN * 2) * scale);
    element.style.width = element.width * pixel + "px";
    element.style.height = element.height * pixel + "px";
    this.draw();
  }

  draw() {
    if (!this.metrics) return;
    const { context, path, height, metrics: { scale } } = this;
    const palette = PALETTES[this.palette];
    const { top, bottom, outline, shadow, metallic } = palette;
    const fill = metallic ? metallicGradient(palette) : [[0.2, top], [1, bottom]];
    context.clearRect(0, 0, this.element.width, this.element.height);
    paint(context, path, { scale, fill: shadow, outline: OUTLINE_WIDTH, offset: SHADOW_OFFSET });
    paint(context, path, { scale, fill: "#160d1e", outline: OUTLINE_WIDTH + 0.35 });
    paint(context, path, { scale, fill: outline, outline: OUTLINE_WIDTH });
    paint(context, path, { scale, fill, height: this.capHeight ?? height });
  }
}

/** Ombre et contour d’une silhouette inclinée (bouteille). */
export function paintSilhouette(context, path, palette, options) {
  const { outline, shadow } = PALETTES[palette];
  paint(context, path, { ...options, fill: shadow, outline: OUTLINE_WIDTH, offset: SHADOW_OFFSET });
  paint(context, path, { ...options, fill: "#160d1e", outline: OUTLINE_WIDTH + 0.35 });
  paint(context, path, { ...options, fill: outline, outline: OUTLINE_WIDTH });
}
