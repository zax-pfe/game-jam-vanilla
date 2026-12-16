import { AnimationMixer, Box3, Group, LoopOnce, LoopRepeat, MathUtils, Vector3 } from "three/webgpu";

/**
 * Le Père Noël animé (static/models/Santa/, voir sources.js).
 * Le modèle est recentré dans `root` : position, rotation et échelle s'appliquent
 * autour du centre du corps, pas autour des pieds.
 * Animations : dazed, fall, Fist Pump, turning, Jump Into Chimney, Fall Flat, Swing to Land...
 * Les clips +1 à +9 sont des poses fixes pour les obstacles.
 */
export default class Santa {
  constructor(parent, gltf, animation = "fall") {
    this.root = new Group();
    this.root.name = "Santa";

    this.model = gltf.scene;
    const center = new Box3().setFromObject(this.model).getCenter(new Vector3());
    this.model.position.sub(center);
    // Les bornes d'un SkinnedMesh ne suivent pas l'animation : pas de culling.
    this.model.traverse((child) => {
      if (child.isMesh) child.frustumCulled = false;
    });
    this.root.add(this.model);
    parent.add(this.root);

    this.mixer = new AnimationMixer(this.model);
    this.actions = new Map(gltf.animations.map((clip) => [clip.name, this.mixer.clipAction(clip)]));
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

  /** Passe à l'animation suivante du fichier (revient à la première après la dernière). */
  nextAnimation() {
    const names = [...this.actions.keys()];
    this.play(names[(names.indexOf(this.current) + 1) % names.length]);
  }

  update(delta) {
    this.mixer.update(delta);
  }

  setDebug(folder) {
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
    folder.add(controls, "scale", 0.1, 3, 0.01).name("Scale");
    folder.add(root.position, "x", -4, 4, 0.01).name("Position X");
    folder.add(root.position, "y", -3, 3, 0.01).name("Position Y");
    folder.add(root.position, "z", -20, 5, 0.01).name("Position Z");
    folder.add(rotation, "x", -180, 180, 1).name("Rotation X");
    folder.add(rotation, "y", -180, 180, 1).name("Rotation Y");
    folder.add(rotation, "z", -180, 180, 1).name("Rotation Z");
    folder.add(controls, "animation", [...this.actions.keys()]).name("Animation").listen();
    // L'Inspector appelle la fonction sans `this` : on passe par une fonction fléchée.
    folder.add({ next: () => this.nextAnimation() }, "next").name("Next animation");
    folder.add(this.mixer, "timeScale", 0, 3, 0.01).name("Anim speed");
  }

  destroy() {
    // Géométries et matériaux sont libérés par la scène (BaseScene.destroy).
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
  }
}
