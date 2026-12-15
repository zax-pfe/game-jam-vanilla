import IntroScene from "./IntroScene.js";
import GameScene from "./GameScene.js";
import OutroScene from "./OutroScene.js";
import sources from "../Assets/sources.js";

export const SCENES = {
  intro: IntroScene,
  game: GameScene,
  outro: OutroScene,
};

/**
 * Passe d'une scène à l'autre. La nouvelle scène est chargée entièrement avant
 * d'être affichée, puis l'ancienne est détruite. Les ressources partagées restent en cache.
 */
export default class SceneManager {
  constructor({ renderer, camera, resources, debug, ui }) {
    this.hud = ui.hud;
    this.menu = ui.menu;
    this.renderer = renderer;
    this.camera = camera;
    this.resources = resources;
    this.debug = debug;

    this.current = null;
    this.loading = null;
    this.destroyed = false;
  }

  get name() {
    return this.current?.name ?? null;
  }

  async goTo(name) {
    if (!SCENES[name]) throw new Error(`Scène inconnue : ${name}`);
    while (this.loading) await this.loading;
    if (this.destroyed || this.name === name) return;

    this.loading = this.switchTo(name);
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  async switchTo(name) {
    const next = new SCENES[name](this.renderer.instance.domElement, this.camera, this.hud);
    try {
      const items = await this.resources.load(sources[name] ?? []);
      if (!this.destroyed) await next.load(items, this.resources);
    } catch (error) {
      next.destroy(this.debug);
      throw error;
    }
    if (this.destroyed) {
      next.destroy(this.debug);
      return;
    }
    next.onCollect = (type) => this.onCollect?.(type);
    if (this.debug.active) next.setDebug(this.debug);

    const previous = this.current;
    this.current = next;
    this.camera.setPosition(next.cameraPosition, next.cameraTarget);
    this.renderer.setScene(next.instance, this.camera.instance);
    this.debug.updateBloomControls(this.renderer.bloomSettings);
    this.menu.setOpen(name === "intro");
    if (this.debug.axes) next.instance.add(this.debug.axes); // le déplace hors de l'ancienne scène

    previous?.destroy(this.debug);
    this.onChange?.(name);
  }

  update(delta) {
    this.current?.update(delta);
  }

  destroy() {
    this.destroyed = true;
    this.current?.destroy(this.debug);
    this.current = null;
  }
}
