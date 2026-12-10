import { Scene } from "three/webgpu";
import Resources from "./Assets/Resources.js";
import sources from "./Assets/sources.js";
import Camera from "./Rendering/Camera.js";
import Renderer from "./Rendering/Renderer.js";
import UI from "./UI/UI.js";
import Debug from "./Utils/Debug.js";
import Sizes from "./Utils/Sizes.js";
import Time from "./Utils/Time.js";
import World from "./World/World.js";
import { applyCurve } from "./Rendering/WorldCurve.js";

export default class Experience {
  constructor(canvas, uiRoot) {
    this.scene = new Scene();
    this.sizes = new Sizes(canvas);
    this.time = new Time();
    this.debug = new Debug();
    this.camera = new Camera(canvas, this.debug.active);
    this.renderer = new Renderer(canvas);
    this.renderer.setPostProcessing(this.scene, this.camera.instance);
    this.world = new World(this.scene);
    this.resources = new Resources(import.meta.env.BASE_URL);
    this.ui = new UI(uiRoot);

    this.resize = this.resize.bind(this);
  }

  async start() {
    await this.debug.start(this);
    await Promise.all([this.resources.load(sources), this.world.chimney.loadMaterial()]);
    applyCurve(this.world.root);
    await this.renderer.start((timestamp) => this.update(timestamp));

    this.resize();
    window.addEventListener("resize", this.resize);
  }

  resize() {
    const { width, height, pixelRatio } = this.sizes.read();
    this.camera.resize(width, height);
    this.renderer.resize(width, height, pixelRatio);
  }

  update(timestamp) {
    this.debug.stats?.begin();
    this.time.tick(timestamp);
    this.world.chimney.update(this.time.delta);
    this.renderer.render(this.scene, this.camera.instance);
    this.debug.stats?.end();
  }

  destroy() {
    window.removeEventListener("resize", this.resize);
    this.debug.destroy();
    this.resources.destroy();
    this.world.destroy();
    this.camera.destroy();
    this.renderer.destroy();
  }
}
