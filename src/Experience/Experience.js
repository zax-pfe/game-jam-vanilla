import Resources from "./Assets/Resources.js";
import sources from "./Assets/sources.js";
import Camera from "./Rendering/Camera.js";
import Renderer from "./Rendering/Renderer.js";
import SceneManager from "./Scenes/SceneManager.js";
import UI from "./UI/UI.js";
import Debug from "./Utils/Debug.js";
import Sizes from "./Utils/Sizes.js";
import Time from "./Utils/Time.js";

// Scène affichée au lancement : "intro", "game" ou "outro".
const START_SCENE = "intro";

export default class Experience {
  constructor(canvas, uiRoot) {
    this.sizes = new Sizes(canvas);
    this.time = new Time();
    this.debug = new Debug();
    this.camera = new Camera(canvas, this.debug.active);
    this.renderer = new Renderer(canvas);
    this.renderer.setPostProcessing(this.camera.instance);
    this.resources = new Resources(import.meta.env.BASE_URL);
    this.ui = new UI(uiRoot);
    this.scenes = new SceneManager(this);
    this.ui.menu.onStart = () => this.scenes.startGame();

    this.resize = this.resize.bind(this);
    this.resetFrame = () => this.time.resetFrame();
  }

  async start() {
    // Tous les assets du jeu sont chargés une fois ici, avant la première scène.
    await Promise.all([this.debug.start(this), this.resources.load(sources)]);
    if (this.destroyed) return;
    await this.scenes.goTo(START_SCENE);
    if (this.destroyed) return;
    await this.renderer.start((timestamp) => this.update(timestamp));
    if (this.destroyed) return;

    this.resize();
    window.addEventListener("resize", this.resize);
    document.addEventListener("visibilitychange", this.resetFrame);
  }

  resize() {
    const { width, height, pixelRatio } = this.sizes.read();
    this.camera.resize(width, height);
    this.renderer.resize(width, height, pixelRatio);
  }

  update(timestamp) {
    if (document.hidden) return;
    this.time.tick(timestamp);
    this.scenes.update(this.time.delta, this.time.realDelta);
    const scene = this.scenes.current;
    if (!scene) return;
    this.camera.withShake(this.time.delta, () => {
      this.renderer.render(scene.instance, this.camera.instance, scene.speedEffect);
    });
  }

  destroy() {
    this.destroyed = true;
    window.removeEventListener("resize", this.resize);
    document.removeEventListener("visibilitychange", this.resetFrame);
    this.scenes.destroy();
    this.debug.destroy();
    this.resources.destroy();
    this.camera.destroy();
    this.renderer.destroy();
  }
}
