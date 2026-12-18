export const joystickSteps = { up: -1, down: 1, left: -1, right: 1 };
export const arrowSteps = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -1, ArrowRight: 1 };

export function moveMenuFocus(buttons, step, fallback, current = document.activeElement) {
  const index = buttons.indexOf(current);
  const next = index < 0 ? fallback : buttons[(index + step + buttons.length) % buttons.length];
  next?.focus({ preventScroll: true });
  return next;
}
