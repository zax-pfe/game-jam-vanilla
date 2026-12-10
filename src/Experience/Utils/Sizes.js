export default class Sizes {
  constructor(canvas) {
    this.canvas = canvas;
  }

  read() {
    return {
      width: Math.max(1, this.canvas.clientWidth),
      height: Math.max(1, this.canvas.clientHeight),
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
    };
  }
}
