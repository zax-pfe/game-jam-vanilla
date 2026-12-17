import Axis from "../axis/axis.js";
import Resources from "./Assets/Resources.js";
import sources from "./Assets/sources.js";
import SoundManager from "./Audio/SoundManager.js";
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
    this.ui = new UI(uiRoot);
    this.renderer = new Renderer(canvas);
    this.renderer.setPostProcessing(this.camera.instance, this.ui.menu.art);
    this.resources = new Resources(import.meta.env.BASE_URL);
    this.scenes = new SceneManager(this);
    this.ui.menu.onStart = () => this.scenes.startGame();
    this.sound = new SoundManager(this.debug);
    this.scenes.onChange = (name) => this.sound.onSceneChange(name);
    this.scenes.onCollect = (Item) => this.sound.collect(Item.sound, Item.voiceChance);

    // Bouton Home de la borne, "Oui" dans la fenêtre d'Axis : sur l'ordi, retour au menu.
    this.onExit = () => {
      if (Axis._exitOverlay) Axis._exitOverlay._active = false; // bug d'Axis : sinon le prochain Échap quitte sans fenêtre
      this.scenes.goTo("intro").catch((error) => console.error(error));
    };
    Axis.addEventListener("exit:completed", this.onExit);

    this.resize = this.resize.bind(this);
    this.resetFrame = () => this.time.resetFrame();
  }

  async start() {
    // Tous les assets du jeu sont chargés une fois ici, avant la première scène.
    await Promise.all([this.debug.start(this), this.resources.load(sources), this.ui.menu.art.prepare()]);
    if (this.destroyed) return;
    this.sound.setDebug();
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
    this.ui.menu.resize(width, height);
  }

  update(timestamp) {
    if (document.hidden) return;
    this.time.tick(timestamp);
    this.ui.menu.art.update(this.time.delta);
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
    Axis.removeEventListener("exit:completed", this.onExit);
    this.sound.stopLoop();
    this.scenes.destroy();
    this.debug.destroy();
    this.resources.destroy();
    this.camera.destroy();
    this.renderer.destroy();
    this.ui.menu.destroy();
    this.ui.hud.destroy();
  }
}
