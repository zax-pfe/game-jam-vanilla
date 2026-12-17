// Alphabet du HUD : lettres anguleuses et épaisses sur une grille de 10 lignes, converties en tracés.
const ROWS = 10;
const CHAMFER = 0.55; // coupe des angles, en cases

// Glyphes faits de segments : T/B/M (haut, bas, milieu), l/r (côtés hauts), L/R (côtés bas).
const SEGMENTS = {
  0: "TBlrLR", 2: "TMBrL", 3: "TMBrR", 4: "MlrR", 5: "TMBlR", 6: "TMBlLR", 8: "TMBlrLR", 9: "TMBlrR",
  S: "TMBlR", C: "TBlL", O: "TBlrLR", E: "TMBlL", F: "TMlL", L: "BlL", P: "TMlrL", H: "MlrLR", A: "TMlrLR",
};
const GRIDS = {
  B: ["#####.", "######", "##..##", "##..##", "#####.", "#####.", "##..##", "##..##", "######", "#####."],
  R: ["######", "######", "##..##", "##..##", "#####.", "#####.", ...Array(4).fill("##..##")],
  G: ["######", "######", "##....", "##....", "##.###", "##.###", "##..##", "##..##", "######", "######"],
  T: ["######", "######", ...Array(8).fill("..##..")],
  Y: [...Array(4).fill("##..##"), "######", "######", ...Array(4).fill("..##..")],
  I: Array(ROWS).fill("##"),
  M: ["########", "########", ...Array(8).fill("##.##.##")],
  ":": ["..", "..", "##", "##", "..", "..", "##", "##", "..", ".."],
  "!": [...Array(6).fill("##"), "..", "..", "##", "##"],
  "+": ["......", "......", "..##..", "..##..", "######", "######", "..##..", "..##..", "......", "......"],
  " ": Array(ROWS).fill("..."),
};
// Glyphes à diagonales : largeur et contours, dans le sens horaire.
const OUTLINES = {
  1: [6, [[1.2, 0], [4.2, 0], [4.2, 10], [2.2, 10], [2.2, 2], [1.2, 2]]],
  7: [6, [[0, 0], [6, 0], [6, 3], [3.8, 10], [1.7, 10], [3.9, 3], [3.9, 2], [0, 2]]],
  N: [6, [[0, 0], [2, 0], [4, 4.6], [4, 0], [6, 0], [6, 10], [4, 10], [2, 5.4], [2, 10], [0, 10]]],
  X: [6, [[0, 0], [2.1, 0], [3, 2.9], [3.9, 0], [6, 0], [4.3, 5], [6, 10], [3.9, 10], [3, 7.1], [2.1, 10], [0, 10], [1.7, 5]]],
  x: [5, [[0, 4], [1.9, 4], [2.5, 5.3], [3.1, 4], [5, 4], [3.6, 7], [5, 10], [3.1, 10], [2.5, 8.7], [1.9, 10], [0, 10], [1.4, 7]]],
  D: [6, [[0, 0], [4.4, 0], [6, 1.6], [6, 8.4], [4.4, 10], [0, 10]], [[2, 2], [2, 8], [4, 8], [4, 2]]],
};

function gridFromSegments(segments) {
  const has = (name) => segments.includes(name);
  return Array.from({ length: ROWS }, (_, row) => {
    if ((row < 2 && has("T")) || (row > 7 && has("B")) || ((row === 4 || row === 5) && has("M"))) return "######";
    const [left, right] = row < 5 ? ["l", "r"] : ["L", "R"];
    return (has(left) ? "##" : "..") + ".." + (has(right) ? "##" : "..");
  });
}

/** Suit les bords des cases pleines : contours extérieurs horaires, trous antihoraires. */
function traceGrid(grid) {
  const solid = (x, y) => grid[y]?.[x] === "#";
  const edges = new Map();
  const addEdge = (from, to) => edges.set(String(from), [from, to]);
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (!solid(x, y)) continue;
      if (!solid(x, y - 1)) addEdge([x, y], [x + 1, y]);
      if (!solid(x + 1, y)) addEdge([x + 1, y], [x + 1, y + 1]);
      if (!solid(x, y + 1)) addEdge([x + 1, y + 1], [x, y + 1]);
      if (!solid(x - 1, y)) addEdge([x, y + 1], [x, y]);
    }
  }
  const outlines = [];
  while (edges.size) {
    const outline = [];
    let [key] = edges.keys();
    while (edges.has(key)) {
      const [from, to] = edges.get(key);
      edges.delete(key);
      outline.push(from);
      key = String(to);
    }
    outlines.push(outline.filter((point, index) => turn(outline, index) !== 0));
  }
  return outlines;
}

const around = (outline, index) => [outline.at(index - 1), outline[index], outline[(index + 1) % outline.length]];

/** Positif sur un angle saillant, négatif sur un angle rentrant, nul sur une ligne droite. */
function turn(outline, index) {
  const [before, point, after] = around(outline, index);
  return (point[0] - before[0]) * (after[1] - point[1]) - (point[1] - before[1]) * (after[0] - point[0]);
}

function chamfer(outline) {
  return outline.flatMap((point, index) => {
    if (turn(outline, index) <= 0) return [point];
    const [before, , after] = around(outline, index);
    return [before, after].map((other) => {
      const length = Math.hypot(other[0] - point[0], other[1] - point[1]);
      const ratio = Math.min(CHAMFER / length, 0.4);
      return [point[0] + (other[0] - point[0]) * ratio, point[1] + (other[1] - point[1]) * ratio];
    });
  });
}

const GLYPHS = new Map();
for (const [character, segments] of Object.entries(SEGMENTS)) GRIDS[character] = gridFromSegments(segments);
for (const [character, grid] of Object.entries(GRIDS)) {
  GLYPHS.set(character, { width: grid[0].length, outlines: traceGrid(grid).map(chamfer) });
}
for (const [character, [width, ...outlines]] of Object.entries(OUTLINES)) {
  GLYPHS.set(character, { width, outlines: outlines.map(chamfer) });
}

// Le C garde sa hauteur de capitale ; la cédille descend sous la ligne de base.
GLYPHS.set("Ç", {
  ...GLYPHS.get("C"),
  descent: 2,
  outlines: [
    ...GLYPHS.get("C").outlines,
    [[2.2, 9.5], [3.8, 9.5], [3.8, 10.2], [4.5, 10.2], [4.5, 11.3], [3.8, 12], [1.7, 12], [1.7, 10.9], [3.1, 10.9], [3.1, 10.7], [2.2, 10.7]],
  ],
});

export const glyphWidth = (character) => (GLYPHS.get(character) ?? GLYPHS.get(" ")).width;
export const glyphDescent = (character) => GLYPHS.get(character)?.descent ?? 0;

/** Tracé (syntaxe SVG) d’un caractère. `place` convertit un point de la grille en coordonnées du dessin. */
export function glyphPath(character, place) {
  const { outlines } = GLYPHS.get(character) ?? GLYPHS.get(" ");
  return outlines.map((outline) => {
    return "M" + outline.map((point) => place(...point).map((value) => value.toFixed(2)).join(" ")).join("L") + "Z";
  }).join("");
}
