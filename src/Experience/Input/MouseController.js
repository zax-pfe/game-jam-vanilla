import { MathUtils } from "three/webgpu";

export default class MouseController {
  constructor(canvas, onMove) {
    this.onPointerMove = (event) => {
      // Un glisser dans #debug reste disponible pour la caméra.
      if (event.target !== canvas || event.altKey || event.buttons) return;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const x = (event.clientX - bounds.left) / bounds.width;
      const y = (event.clientY - bounds.top) / bounds.height;
      onMove(MathUtils.clamp(x, 0, 1), MathUtils.clamp(y, 0, 1), event.timeStamp);
    };
    window.addEventListener("pointermove", this.onPointerMove, true);
  }

  destroy() {
    window.removeEventListener("pointermove", this.onPointerMove, true);
  }
}
