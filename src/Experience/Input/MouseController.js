import { MathUtils } from "three/webgpu";
import { PLAYER_ROLL_LIMIT } from "../Game/config.js";
import ControllerAbuse from "./ControllerAbuse.js";

export default class MouseController {
  constructor(canvas, onMove) {
    this.abuse = new ControllerAbuse();
    this.onPointerMove = (event) => {
      // Un glisser dans #debug reste disponible pour la caméra.
      if (event.target !== canvas || event.altKey || event.buttons) return;
      const bounds = canvas.getBoundingClientRect();
      if (!bounds.width || !bounds.height) return;

      const x = MathUtils.clamp((event.clientX - bounds.left) / bounds.width, 0, 1);
      const size = MathUtils.clamp((event.clientY - bounds.top) / bounds.height, 0, 1);
      const roll = MathUtils.lerp(PLAYER_ROLL_LIMIT, -PLAYER_ROLL_LIMIT, x);
      const now = event.timeStamp;
      onMove(roll, size, now, this.abuse.observe(x, size, now));
    };
    window.addEventListener("pointermove", this.onPointerMove, true);
  }

  destroy() {
    window.removeEventListener("pointermove", this.onPointerMove, true);
  }
}
