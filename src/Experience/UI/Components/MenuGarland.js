const BULB_COLORS = [
  ["#FF492D", "#FFE2BE"],
  ["#6CEF53", "#E1FFCA"],
  ["#FFD444", "#FFF7BE"],
  ["#63B2FF", "#E1F7FF"],
  ["#FF9B38", "#FFE6BC"],
];

const LOADING_WIDTH = 240;
const LOADING_HEIGHT = 80;
const LOADING_STEP_MS = 180;
const LOADING_WIRE = [
  { start: [12, 24], control: [45, 54], end: [87, 28], bulbs: [[0.15, 0], [0.39, 1], [0.65, 2], [0.91, 3]] },
  { start: [87, 28], control: [114, 68], end: [146, 23], bulbs: [[0.22, 4], [0.66, 0], [0.93, 1]] },
  { start: [146, 23], control: [186, 62], end: [228, 22], bulbs: [[0.23, 3], [0.48, 4], [0.8, 2]] },
];

function drawWire(ctx, [startX, startY], [controlX, controlY], [endX, endY]) {
  ctx.save();
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(startX, startY);
  ctx.quadraticCurveTo(controlX, controlY, endX, endY);
  ctx.strokeStyle = "#19151c";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = "#654941";
  ctx.lineWidth = 0.7;
  ctx.stroke();
  ctx.restore();
}

function pointOnWire([startX, startY], [controlX, controlY], [endX, endY], t) {
  const u = 1 - t;
  return [
    u * u * startX + 2 * u * t * controlX + t * t * endX,
    u * u * startY + 2 * u * t * controlY + t * t * endY,
  ];
}

function drawBulb(ctx, x, y, colorIndex) {
  const [color, bright] = BULB_COLORS[colorIndex];
  ctx.fillStyle = "#442721";
  ctx.fillRect(x - 1.55, y, 3.1, 4.3);
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.fillStyle = color;
  ctx.fillRect(x - 2.9, y + 4, 5.8, 5.4);
  ctx.fillRect(x - 1.7, y + 9.4, 3.4, 1.8);
  ctx.restore();
  ctx.fillStyle = bright;
  ctx.fillRect(x - 1.55, y + 4.7, 2.5, 3.8);
}

export function drawMenuGarland(ctx, start, control, end, positions) {
  ctx.save();
  drawWire(ctx, start, control, end);
  for (const [index, t] of positions.entries()) {
    drawBulb(ctx, ...pointOnWire(start, control, end, t), index % BULB_COLORS.length);
  }
  ctx.restore();
}

/** Une couche par ampoule pour animer l'opacité pendant la préparation des scènes. */
export function createLoadingGarland() {
  const garland = document.createElement("span");
  garland.className = "ui__loading-garland";
  garland.setAttribute("aria-hidden", "true");

  const wire = document.createElement("canvas");
  wire.className = "ui__loading-wire";
  wire.width = LOADING_WIDTH;
  wire.height = LOADING_HEIGHT;
  const ctx = wire.getContext("2d");
  const bulbs = LOADING_WIRE.flatMap(({ start, control, end, bulbs }) => {
    drawWire(ctx, start, control, end);
    return bulbs.map(([t, color]) => [...pointOnWire(start, control, end, t), color]);
  });
  garland.append(wire);

  const cycle = bulbs.length * LOADING_STEP_MS;
  garland.style.setProperty("--loading-cycle", `${cycle}ms`);
  // Dix ampoules : un pas de trois visite chaque ampoule avant de revenir à la première.
  bulbs.forEach((_, phase) => {
    const [x, y, color] = bulbs[(phase * 3) % bulbs.length];
    const bulb = document.createElement("canvas");
    bulb.className = "ui__loading-bulb";
    bulb.width = 28;
    bulb.height = 32;
    drawBulb(bulb.getContext("2d"), bulb.width / 2, 10, color);
    bulb.style.left = `${(x - bulb.width / 2) / LOADING_WIDTH * 100}%`;
    bulb.style.top = `${(y - 10) / LOADING_HEIGHT * 100}%`;
    bulb.style.width = `${bulb.width / LOADING_WIDTH * 100}%`;
    bulb.style.animationDelay = `${phase ? phase * LOADING_STEP_MS - cycle : 0}ms`;
    garland.append(bulb);
  });
  return garland;
}
