export default class Sizes {
  constructor(canvas) {
    this.canvas = canvas;
  }

  read() {
    const width = Math.max(1, this.canvas.clientWidth);
    const height = Math.max(1, this.canvas.clientHeight);
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 1280 / width, 720 / height);
    return { width, height, pixelRatio };
  }
}
