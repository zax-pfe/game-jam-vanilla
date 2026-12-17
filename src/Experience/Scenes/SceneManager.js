import { MathUtils } from "three/webgpu";
import IntroScene from "./IntroScene.js";
import GameScene from "./GameScene.js";
import OutroScene from "./OutroScene.js";

export const SCENES = {
  intro: IntroScene,
  game: GameScene,
  outro: OutroScene,
};

const REPLAY_FADE_OUT = 0.4; // fondu au noir de « Rejouer », en secondes
const GAME_BLACK_HOLD = 0.08;
const GAME_FADE_IN = 0.48;

/**
 * Passe d'une scène à l'autre. Toutes les scènes sont construites et compilées au lancement
 * (preload). L'intro et le bilan sont conservés et réutilisés. Une partie ne sert qu'une fois :
 * la suivante est préparée au moment où on la quitte, pendant le fondu noir.
 */
export default class SceneManager {
  constructor({ renderer, camera, resources, debug, ui, time }) {
    this.ui = ui;
    this.hud = ui.hud;
    this.menu = ui.menu;
    this.hud.onReplay = () => this.replay();
    this.renderer = renderer;
    this.camera = camera;
    this.resources = resources;
    this.debug = debug;
    this.time = time;

    this.current = null;
    this.loading = null;
    this.prepared = new Map(); // nom -> promesse de la scène prête à être affichée
    this.instances = new Set(); // scènes construites, à détruire à la fin
    this.revealTime = null;
    this.fadeOut = null;
    this.destroyed = false;
  }

  get name() {
    return this.current?.name ?? null;
  }

  /** Prépare toutes les scènes, l'une après l'autre : le préchauffage du rendu n'en traite qu'une à la fois. */
  async preload() {
    this.loading = (async () => {
      for (const name of Object.keys(SCENES)) await this.prepare(name);
    })();
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  /** Renvoie la scène prête à être affichée, en la construisant si besoin. */
  prepare(name) {
    if (!this.prepared.has(name)) {
      const scene = this.build(name);
      this.prepared.set(name, scene);
      // Après un échec, la prochaine demande refait un essai.
      scene.catch(() => this.prepared.delete(name));
    }
    return this.prepared.get(name);
  }

  async build(name) {
    const scene = new SCENES[name](this.renderer.instance.domElement, this.camera, this.hud);
    this.instances.add(scene);
    if (name === "outro") scene.onFade = (opacity) => this.ui.setTransitionFade(opacity);
    if (name === "game") {
      scene.onFinish = (result) => {
        if (this.current === scene && !this.loading) {
          this.goTo("outro", { result }).catch((error) => console.error("Impossible de charger le bilan.", error));
        }
      };
    }
    scene.onCollect = (Item) => this.onCollect?.(Item);
    scene.onSound = (sound, options) => this.onSound?.(sound, options);
    try {
      // Les assets sont déjà chargés (Experience.start) : la scène pioche dedans.
      await scene.load(this.resources);
      if (!this.destroyed) await scene.prepareRender(this.renderer);
    } catch (error) {
      if (this.instances.delete(scene)) scene.destroy(this.debug);
      throw error;
    }
    return scene;
  }

  async startGame() {
    const intro = this.current;
    if (intro?.name !== "intro") return this.goTo("game");

    this.menu.setOpen(false, { animate: true });
    try {
      const introFinished = intro.startAnimation((opacity) => this.ui.setTransitionFade(opacity));
      await this.goTo("game", { covered: introFinished });
    } finally {
      if (this.current === intro && !this.destroyed) {
        intro.resetAnimation();
        this.ui.setTransitionFade(0);
        this.menu.setOpen(true);
      }
    }
  }

  /** « Rejouer » : l'écran de fin passe au noir, puis la partie apparaît en fondu. */
  async replay() {
    if (this.name === "game" || this.fadeOut) return;
    const covered = new Promise((resolve) => {
      this.fadeOut = { elapsed: 0, resolve };
    });
    try {
      await this.goTo("game", { covered });
    } finally {
      this.fadeOut = null;
      if (this.name !== "game" && !this.destroyed) this.ui.setTransitionFade(0);
    }
  }

  /** covered : promesse tenue (true) quand l'écran est noir ; la scène suivante apparaît alors en fondu. */
  async goTo(name, { result = null, covered = null } = {}) {
    if (!SCENES[name]) throw new Error(`Scène inconnue : ${name}`);
    while (this.loading) await this.loading;
    if (this.destroyed || this.name === name) return;

    this.loading = this.switchTo(name, result, covered);
    try {
      await this.loading;
    } finally {
      this.loading = null;
    }
  }

  async switchTo(name, result, covered) {
    const previous = this.current;
    const next = await this.prepare(name);
    if (covered && !(await covered)) return;
    if (this.destroyed) return;
    if (previous?.name === "game") {
      // Avant de détruire l'ancienne partie, pour que la suivante réutilise ses shaders compilés.
      this.prepared.delete("game");
      await this.prepare("game").catch((error) => console.error("Impossible de préparer la partie suivante.", error));
      if (this.destroyed) return;
    }
    next.enter();
    if (this.debug.active) next.setDebug(this.debug);

    this.current = next;
    this.revealTime = covered ? 0 : null;
    this.time.resetFrame();
    this.camera.setPosition(next.cameraPosition, next.cameraTarget);
    this.renderer.setScene(next.instance, this.camera.instance);
    this.debug.updateRenderControls(this.renderer);
    this.menu.setOpen(name === "intro");
    if (this.debug.axes) next.instance.add(this.debug.axes); // le déplace hors de l'ancienne scène

    if (previous?.name === "game") {
      this.instances.delete(previous);
      previous.destroy(this.debug);
    } else {
      previous?.leave(this.debug);
    }
    // Après la sortie de l'ancienne scène, qui peut effacer le fondu.
    this.ui.setTransitionFade(covered ? 1 : 0);
    // La sortie du jeu restaure son FOV : appliquer ensuite celui de la nouvelle scène.
    this.camera.instance.fov = next.cameraFov;
    this.camera.instance.updateProjectionMatrix();
    if (name === "outro") next.showResult(result);
    this.onChange?.(name);
  }

  update(delta, realDelta) {
    if (this.fadeOut && this.name !== "game") {
      const fade = this.fadeOut;
      fade.elapsed += realDelta;
      this.ui.setTransitionFade(MathUtils.smoothstep(fade.elapsed, 0, REPLAY_FADE_OUT));
      if (fade.elapsed >= REPLAY_FADE_OUT) fade.resolve(true);
    }
    if (this.revealTime !== null) {
      this.revealTime += delta;
      const progress = MathUtils.smoothstep(this.revealTime, GAME_BLACK_HOLD, GAME_BLACK_HOLD + GAME_FADE_IN);
      this.ui.setTransitionFade(1 - progress);
      if (progress === 1) this.revealTime = null;
    }
    this.current?.update(delta, realDelta);
  }

  destroy() {
    this.destroyed = true;
    this.fadeOut?.resolve(false);
    this.ui.setTransitionFade(0);
    for (const scene of this.instances) scene.destroy(this.debug);
    this.instances.clear();
    this.prepared.clear();
    this.current = null;
  }
}
