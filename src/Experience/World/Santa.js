import { AnimationClip, AnimationMixer, Box3, Group, LoopOnce, LoopRepeat, MathUtils, Vector3 } from "three/webgpu";

const RIG_NAME = "Santa_Web_Rig";
const BOTTLE_NAME = "Bottle_attachment";

/**
 * Le Père Noël animé (static/models/Santa/, voir sources.js).
 * Le modèle est recentré dans `root` : position, rotation et échelle s'appliquent
 * autour du centre du corps, pas autour des pieds.
 * Animations : dazed, fall, Fist Pump, turning, Jump Into Chimney, Fall Flat, Swing to Land...
 * Les clips +1 à +9 sont des poses fixes pour les obstacles.
 */
export default class Santa {
  constructor(parent, gltf, animation = "fall", { cinematic = false } = {}) {
    this.root = new Group();
    this.root.name = "Santa";

    this.model = gltf.scene;
    this.rig = this.model.getObjectByName(RIG_NAME) ?? this.model;
    let animations = gltf.animations;
    if (!cinematic) {
      if (this.rig !== this.model) {
        // Les pistes de scène placent le rig et la bouteille sur le toit.
        this.rig.position.set(0, 0, 0);
        this.rig.quaternion.identity();
        this.rig.scale.setScalar(1);
        const bottle = this.model.getObjectByName(BOTTLE_NAME);
        if (bottle) bottle.visible = false;
        animations = animations.map((clip) => new AnimationClip(
          clip.name, clip.duration, clip.tracks.filter(({ name }) => (
            !name.startsWith(RIG_NAME + ".") && !name.startsWith(BOTTLE_NAME + ".")
          )), clip.blendMode,
        ));
      }
      this.model.updateMatrixWorld(true);
      const center = new Box3().setFromObject(this.rig).getCenter(new Vector3());
      this.model.position.sub(center);
    }
    // Les bornes d'un SkinnedMesh ne suivent pas l'animation : pas de culling.
    this.model.traverse((child) => {
      if (child.isMesh) child.frustumCulled = false;
    });
    this.root.add(this.model);
    parent.add(this.root);

    this.mixer = new AnimationMixer(this.model);
    this.actions = new Map(animations.map((clip) => [clip.name, this.mixer.clipAction(clip)]));
    this.current = null;
    this.play(this.actions.has(animation) ? animation : this.actions.keys().next().value);
  }

  get animation() {
    return this.current ?? "";
  }

  /**
   * Lance une animation avec un fondu depuis la précédente.
   * `once` : joue l'animation une seule fois et reste figé sur sa dernière image.
   */
  play(name, fade = 0.3, { once = false, restart = false } = {}) {
    const next = this.actions.get(name);
    if (!next || (name === this.current && !restart)) return;
    const previous = this.actions.get(this.current);
    if (fade === 0) this.mixer.stopAllAction();
    next.setLoop(once ? LoopOnce : LoopRepeat, Infinity);
    next.clampWhenFinished = once;
    next.reset().setEffectiveTimeScale(1).setEffectiveWeight(1).play();
    if (/^\+[1-9]$/.test(name)) next.paused = true;
    if (previous && previous !== next && fade > 0) next.crossFadeFrom(previous, fade, false);
    this.current = name;
  }

  update(delta) {
    this.mixer.update(delta);
  }

  /** `driven` : le jeu pilote échelle, rotation et animation ; leurs réglages seraient écrasés. */
  setDebug(folder, { driven = false } = {}) {
    const { root } = this;
    const santa = this;

    // Proxys : rotation en degrés, échelle uniforme, animation via play().
    const controls = {
      get scale() {
        return root.scale.x;
      },
      set scale(value) {
        root.scale.setScalar(value);
      },
      get animation() {
        return santa.animation;
      },
      set animation(name) {
        santa.play(name);
      },
    };
    const rotation = {};
    for (const axis of ["x", "y", "z"]) {
      Object.defineProperty(rotation, axis, {
        get: () => MathUtils.radToDeg(root.rotation[axis]),
        set: (degrees) => (root.rotation[axis] = MathUtils.degToRad(degrees)),
      });
    }

    folder.add(root, "visible").name("Visible");
    const transform = folder.addFolder("Transform").close();
    if (!driven) transform.add(controls, "scale", 0.1, 3, 0.01).name("Scale");
    transform.add(root.position, "x", -4, 4, 0.01).name("Position X");
    transform.add(root.position, "y", -3, 3, 0.01).name("Position Y");
    transform.add(root.position, "z", -20, 5, 0.01).name("Position Z");
    if (!driven) transform.add(rotation, "x", -180, 180, 1).name("Rotation X");
    if (!driven) transform.add(rotation, "y", -180, 180, 1).name("Rotation Y");
    if (!driven) transform.add(rotation, "z", -180, 180, 1).name("Rotation Z");
    const animation = folder.addFolder("Animation").close();
    if (!driven) animation.add(controls, "animation", [...this.actions.keys()]).name("Animation").listen();
    animation.add(this.mixer, "timeScale", 0, 3, 0.01).name("Anim speed");
  }

  destroy() {
    // Géométries et matériaux sont libérés par la scène (BaseScene.destroy).
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
  }
}
