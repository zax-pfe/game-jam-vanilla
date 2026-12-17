import { Howler } from "howler";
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
    // Le titre du menu tombe : un whoosh par morceau, un peu plus aigu à chaque fois.
    // Seulement si le son est déjà débloqué (sinon le navigateur le jouerait en retard, au premier clic).
    const titleWhoosh = { holy: { rate: 1 }, shit: { rate: 1.1 }, punctuation: { rate: 1.25, volume: 0.6 } };
    this.ui.menu.art.onTitleFall = (part) => {
      if (Howler.ctx?.state === "running") this.sound.play("uiWhoosh", titleWhoosh[part]);
    };
    this.renderer = new Renderer(canvas);
    this.renderer.setPostProcessing(this.camera.instance, this.ui.menu.art);
    this.resources = new Resources(import.meta.env.BASE_URL);
    this.scenes = new SceneManager(this);
    this.ui.menu.onStart = () => {
      this.sound.stopLoop(); // la voix du menu s'arrête en fondu
      this.sound.stop("menuMusic", 1200); // la musique du menu aussi : on quitte le menu
      return this.scenes.startGame();
    };
    this.sound = new SoundManager(this.debug);
    this.listenButtons(uiRoot);
    this.scenes.onChange = (name) => this.sound.onSceneChange(name);
    this.scenes.onCollect = (Item) => {
      this.sound.collect(Item.sound, Item.voiceChance);
      if (Item.drunk) this.sound.drunk(Item.drunk); // objet alcoolisé : le son s'étouffe (voir SoundManager)
    };
    // Une scène demande un son à un moment précis (ex. le saut de l'intro).
    // ifQuiet : seulement si aucune voix ne parle déjà (le glouglou pendant le menu).
    // fadeIn : le son monte en fondu (secondes), ex. le vent quand il entre dans la cheminée.
    // fadeOut : le son s'éteint progressivement (secondes), ex. sa voix quand il tombe au fond.
    // stop : arrête en fondu un son qui joue déjà (secondes), ex. le vent à la fin.
    // rate : vitesse de lecture (1 = normal, plus haut = plus aigu), pour varier un son répété.
    // volume : plus ou moins fort que le volume de la bibliothèque (0,5 = moitié), ex. le bip du compte à rebours.
    this.scenes.onSound = (name, { ifQuiet = false, fadeIn = 0, fadeOut = 0, stop = 0, rate = 1, volume = 1, repeat = 0 } = {}) => {
      if (stop) return this.sound.stop(name, stop * 1000);
      if (repeat) return this.sound.loop(name, repeat); // une réplique au hasard, puis une autre « repeat » s après la fin
      if (ifQuiet && this.sound.isTalking()) return;
      if (fadeIn) return this.sound.fadeIn(name, fadeIn * 1000);
      const sound = this.sound.play(name, { rate, volume });
      if (fadeOut) this.sound.fadeOut(sound, fadeOut * 1000);
    };

    // Bouton Home de la borne, "Oui" dans la fenêtre d'Axis : sur l'ordi, retour au menu.
    this.onExit = () => {
      if (Axis._exitOverlay) Axis._exitOverlay._active = false; // bug d'Axis : sinon le prochain Échap quitte sans fenêtre
      this.scenes.goTo("intro").catch((error) => console.error(error));
    };
    Axis.addEventListener("exit:completed", this.onExit);

    this.resize = this.resize.bind(this);
    this.resetFrame = () => this.time.resetFrame();
  }

  /**
   * Le son de TOUS les boutons de l'interface (menu, fin de partie…), au même endroit :
   * on écoute la racine de l'UI (délégation d'événements), donc un nouveau bouton a ses sons tout seul.
   */
  listenButtons(root) {
    const button = (event) => event.target.closest?.("button:not(:disabled)");
    // Survol à la souris (une seule fois en entrant sur le bouton) ou au clavier / joystick (focus).
    root.addEventListener("pointerover", (event) => {
      const target = button(event);
      if (target && !target.contains(event.relatedTarget)) this.sound.play("uiHover");
    });
    root.addEventListener("focusin", (event) => {
      if (button(event) && event.target.matches(":focus-visible")) this.sound.play("uiHover");
    });
    // En capture (true) : avant le bouton lui-même, qui peut se désactiver dès le clic (Start, Rejouer…).
    root.addEventListener("click", (event) => {
      if (button(event)) this.sound.play("uiClick");
    }, true);
  }

  async start() {
    // Tout est chargé une fois ici, avant la première scène : assets, sons, puis scènes et shaders.
    await Promise.all([
      this.debug.start(this), this.resources.load(sources), this.sound.load(), this.ui.prepare(),
    ]);
    if (this.destroyed) return;
    this.ui.menu.art.diagrams.load(this.resources);
    this.sound.setDebug();
    this.resize();
    // La boucle tourne déjà : le préchauffage de chaque scène occupe une image.
    await this.renderer.start((timestamp) => this.update(timestamp));
    if (this.destroyed) return;
    await this.scenes.preload();
    if (this.destroyed) return;
    await this.scenes.goTo(START_SCENE);
    this.ui.loading.remove();
    if (this.destroyed) return;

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
    if (!scene) {
      this.renderer.renderWarmup();
      return;
    }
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
