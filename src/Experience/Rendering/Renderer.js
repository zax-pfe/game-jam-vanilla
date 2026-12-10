import { ACESFilmicToneMapping, WebGPURenderer } from "three/webgpu";

export default class Renderer {
  constructor(canvas) {
    this.instance = new WebGPURenderer({ canvas, antialias: false });
    this.instance.toneMapping = ACESFilmicToneMapping;
  }

  start(update) {
    return this.instance.setAnimationLoop(update);
  }

  resize(width, height, pixelRatio) {
    this.instance.setPixelRatio(pixelRatio);
    this.instance.setSize(width, height, false);
  }

  render(scene, camera) {
    this.instance.render(scene, camera);
  }

  destroy() {
    this.instance.dispose();
  }
}
