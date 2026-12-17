const BULB_COLORS = [
  ["#FF492D", "#FFE2BE"],
  ["#6CEF53", "#E1FFCA"],
  ["#FFD444", "#FFF7BE"],
  ["#63B2FF", "#E1F7FF"],
];

export function drawMenuGarland(ctx, [startX, startY], [controlX, controlY], [endX, endY], positions) {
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

  for (const [index, t] of positions.entries()) {
    const [color, bright] = BULB_COLORS[index % BULB_COLORS.length];
    const u = 1 - t;
    const x = u * u * startX + 2 * u * t * controlX + t * t * endX;
    const y = u * u * startY + 2 * u * t * controlY + t * t * endY;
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
  ctx.restore();
}
