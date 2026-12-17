const STEP = 1 / 24; // secondes entre deux états du feu
const PAD = 7; // pixels libres de chaque côté du texte
const FLAME_ROWS = 24; // pixels libres au-dessus du texte
const COOLING = 0.075; // perte de chaleur maximale par pixel de hauteur
// Couleurs du feu selon la chaleur, de la pointe au cœur. Sous le premier seuil : transparent.
const COLORS = [
  [0.16, [112, 10, 8]], [0.3, [190, 24, 6]], [0.45, [240, 74, 8]], [0.62, [255, 138, 20]], [0.8, [255, 205, 64]],
];

/** Flammes en gros pixels qui montent des chiffres d’un HudText, sur la même grille que lui. */
export default class ScoreFire {
  burning = false;
  columns = 0;
  rows = 0;
  heat = new Float32Array(0);
  time = 0;

  constructor(text) {
    this.text = text;
    this.element = document.createElement("canvas");
    this.element.className = "hud__shape hud__fire";
    this.element.setAttribute("aria-hidden", "true");
    this.element.hidden = true;
    this.context = this.element.getContext("2d");
    this.mask = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  }

  /** Une fois éteint, le feu se consume tout seul : update() continue jusqu’à la dernière flamme. */
  update(delta) {
    if (!this.burning && this.element.hidden) return;
    this.time += Math.min(delta, 0.1);
    if (this.time < STEP) return;
    while (this.time >= STEP) {
      this.time -= STEP;
      this.resize();
      if (this.burning) this.ignite();
      this.spread();
    }
    this.draw();
  }

  /** Suit la taille du texte, en gardant les flammes déjà présentes. */
  resize() {
    const { width, height } = this.text.element;
    const columns = width + PAD * 2;
    const rows = height + FLAME_ROWS;
    if (columns === this.columns && rows === this.rows) return;
    const heat = new Float32Array(columns * rows);
    for (let y = 1; y <= Math.min(rows, this.rows); y++) {
      for (let x = 0; x < Math.min(columns, this.columns); x++) {
        heat[(rows - y) * columns + x] = this.heat[(this.rows - y) * this.columns + x];
      }
    }
    Object.assign(this, { columns, rows, heat, source: null });
    this.element.width = columns;
    this.element.height = rows;
  }

  /** Les pixels du texte sont les braises. */
  ignite() {
    const { element, text } = this.text;
    if (this.source !== text) {
      this.source = text;
      this.mask.canvas.width = element.width;
      this.mask.canvas.height = element.height;
      this.mask.drawImage(element, 0, 0);
      const { data } = this.mask.getImageData(0, 0, element.width, element.height);
      this.embers = [];
      for (let index = 0; index < data.length / 4; index++) {
        if (data[index * 4 + 3] < 128) continue;
        const x = index % element.width;
        const y = Math.floor(index / element.width);
        this.embers.push((y + FLAME_ROWS) * this.columns + x + PAD);
      }
    }
    for (const index of this.embers) this.heat[index] = 0.6 + Math.random() * 0.4;
  }

  /** Chaque pixel reprend la chaleur de celui du dessous, décalée et refroidie au hasard. */
  spread() {
    const { heat, columns, rows } = this;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const from = Math.min(columns - 1, Math.max(0, x + Math.floor(Math.random() * 3) - 1));
        const below = y + 1 < rows ? heat[(y + 1) * columns + from] : 0;
        heat[y * columns + x] = Math.max(0, below - Math.random() * COOLING);
      }
    }
  }

  draw() {
    const image = this.context.createImageData(this.columns, this.rows);
    let alive = false;
    for (const [index, value] of this.heat.entries()) {
      const color = COLORS.findLast(([threshold]) => value >= threshold)?.[1];
      if (!color) continue;
      alive = true;
      image.data.set(color, index * 4);
      image.data[index * 4 + 3] = 255;
    }
    this.context.putImageData(image, 0, 0);
    this.element.hidden = !alive && !this.burning;

    const { pixel } = this.text.metrics;
    const { style } = this.element;
    style.width = this.columns * pixel + "px";
    style.height = this.rows * pixel + "px";
    style.left = -PAD * pixel + "px";
  }

  clear() {
    this.burning = false;
    this.heat.fill(0);
    this.element.hidden = true;
  }
}
