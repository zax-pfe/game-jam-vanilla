import IntroScene from "./IntroScene.js";
import GameScene from "./GameScene.js";
import OutroScene from "./OutroScene.js";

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
  constructor({ renderer, camera, resources, debug, ui, time }) {
    this.hud = ui.hud;
    this.menu = ui.menu;
    this.hud.onReplay = () => this.goTo("game");
    this.hud.onMenu = () => this.goTo("intro");
    this.renderer = renderer;
    this.camera = camera;
    this.resources = resources;
    this.debug = debug;
    this.time = time;

    this.current = null;
    this.loading = null;
    this.destroyed = false;
  }

  get name() {
    return this.current?.name ?? null;
  }

  async startGame() {
    const intro = this.current;
    if (intro?.name !== "intro") return this.goTo("game");

    this.menu.setOpen(false);
    try {
      await this.goTo("game", { introFinished: intro.startAnimation() });
    } finally {
      if (this.current === intro && !this.destroyed) this.menu.setOpen(true);
    }
  }

  async goTo(name, { result = null, introFinished = null } = {}) {
    if (!SCENES[name]) throw new Error(`Scène inconnue : ${name}`);
    while (this.loading) await this.loading;
    if (this.destroyed || this.name === name) return;

    this.loading = this.switchTo(name, result, introFinished);
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  async switchTo(name, result, introFinished) {
    const next = new SCENES[name](this.renderer.instance.domElement, this.camera, this.hud);
    if (name === "game") {
      next.onFinish = (result) => {
        if (this.current === next && !this.loading) {
          this.goTo("outro", { result }).catch((error) => console.error("Impossible de charger le bilan.", error));
        }
      };
    }
    let canEnter = true;
    try {
      // Les assets sont déjà chargés (Experience.start) : la scène pioche dedans.
      await next.load(this.resources);
      if (!this.destroyed && name === "game") await next.prepareRender(this.renderer);
      if (introFinished) canEnter = await introFinished;
    } catch (error) {
      next.destroy(this.debug);
      throw error;
    }
    if (this.destroyed || !canEnter) {
      next.destroy(this.debug);
      return;
    }
    next.onCollect = (Item) => this.onCollect?.(Item);
    next.onSound = (name, options) => this.onSound?.(name, options);
    if (this.debug.active) next.setDebug(this.debug);

    const previous = this.current;
    this.current = next;
    this.time.resetFrame();
    this.camera.setPosition(next.cameraPosition, next.cameraTarget);
    this.renderer.setScene(next.instance, this.camera.instance);
    this.debug.updateRenderControls(this.renderer);
    this.menu.setOpen(name === "intro");
    if (this.debug.axes) next.instance.add(this.debug.axes); // le déplace hors de l'ancienne scène

    previous?.destroy(this.debug);
    if (name === "outro") next.showResult(result);
    this.onChange?.(name);
  }

  update(delta, realDelta) {
    this.current?.update(delta, realDelta);
  }

  destroy() {
    this.destroyed = true;
    this.current?.destroy(this.debug);
    this.current = null;
  }
}
