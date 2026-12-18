import { Axis } from "axis-api";

export const barreState = { x: 0, r: 0 };
export const barre = Axis.getAlternativeController("babyfoot");
Axis.registerKeys("Enter", "a", 1);
Axis.registerKeys("Backspace", "x", 1);

function barNumber(value) {
  return typeof value === "string" && value.trim() ? Number(value) : value;
}

export function readBarMessage(data) {
  if (data?.key !== "barre") return null;
  const x = barNumber(data.x);
  const r = barNumber(data.r);
  if (!Number.isFinite(x) && !Number.isFinite(r)) return null;
  return { x, r };
}

barre.addEventListener("connected", () => {
  barreState.x = 0;
  barreState.r = 0;
  barre.send({ action: "zero" });
});
barre.addEventListener("message", (e) => {
  const message = readBarMessage(e.data);
  if (!message) return;
  if (Number.isFinite(message.x)) barreState.x = message.x;
  if (Number.isFinite(message.r)) barreState.r += message.r;
});

export default Axis;
