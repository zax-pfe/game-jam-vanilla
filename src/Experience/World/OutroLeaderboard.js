import { Box3, CanvasTexture, DoubleSide, MeshBasicMaterial, SRGBColorSpace, Vector3 } from "three/webgpu";
import LeaderboardBoard from "../UI/Components/LeaderboardBoard.js";

export default class OutroLeaderboard {
  constructor(surface) {
    this.surface = surface;
    this.board = new LeaderboardBoard();
    this.texture = new CanvasTexture(this.board.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.texture.flipY = false;
    this.texture.anisotropy = 4;
    const previous = surface.material;
    surface.material = new MeshBasicMaterial({ map: this.texture, side: DoubleSide, toneMapped: false });
    previous.dispose();
    this.paint([]);
  }

  paint(scores, options) {
    this.board.paint(scores, options);
    this.texture.needsUpdate = true;
  }

  prepareReveal() {
    this.board.prepareReveal();
    this.texture.needsUpdate = true;
  }

  updateReveal(delta) {
    if (this.board.updateReveal(delta)) this.texture.needsUpdate = true;
  }

  finishReveal() {
    if (this.board.finishReveal()) this.texture.needsUpdate = true;
  }

  getView(aspect) {
    this.surface.updateWorldMatrix(true, false);
    const bounds = new Box3().setFromObject(this.surface);
    const target = bounds.getCenter(new Vector3());
    const size = bounds.getSize(new Vector3());
    const fov = 36;
    const height = Math.max(size.y, size.x / aspect) * 1.27;
    const distance = height / (2 * Math.tan(fov * Math.PI / 360));
    const normal = new Vector3(0, 0, 1).transformDirection(this.surface.matrixWorld);
    const right = new Vector3().crossVectors(new Vector3(0, 1, 0), normal).normalize();
    target.addScaledVector(right, height * aspect * 0.05);
    return { position: target.clone().addScaledVector(normal, distance), target, fov };
  }
}
