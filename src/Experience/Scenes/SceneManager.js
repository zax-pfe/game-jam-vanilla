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
 * d'être affichée, puis l'ancienne est détruite (géométries, matériaux, textures, debug).
 */
export default class SceneManager {
  constructor({ renderer, camera, resources, debug, ui }) {
    this.hud = ui.hud;
    this.renderer = renderer;
    this.camera = camera;
    this.resources = resources;
    this.debug = debug;

    this.current = null;
    this.loading = null;
  }

  get name() {
    return this.current?.name ?? null;
  }

  async goTo(name) {
    if (!SCENES[name]) throw new Error(`Scène inconnue : ${name}`);
    if (this.loading) await this.loading; // une transition à la fois
    if (this.name === name) return;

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
      await next.load(items);
    } catch (error) {
      next.destroy(this.debug);
      throw error;
    }
    if (this.debug.active) next.setDebug(this.debug);

    const previous = this.current;
    this.current = next;
    this.camera.setPosition(next.cameraPosition, next.cameraTarget);
    this.renderer.setScene(next.instance, this.camera.instance);
    if (this.debug.axes) next.instance.add(this.debug.axes); // le déplace hors de l'ancienne scène

    previous?.destroy(this.debug);
  }

  update(delta) {
    this.current?.update(delta);
  }

  destroy() {
    this.current?.destroy(this.debug);
    this.current = null;
  }
}
