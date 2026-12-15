import {
  BackSide,
  Box3,
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshBasicNodeMaterial,
  Vector3,
} from "three/webgpu";
import {
  modelWorldMatrix,
  normalLocal,
  positionLocal,
  sin,
  time,
  uniform,
} from "three/tsl";

export const outline = {
  color: uniform(new Color("#c4692a")),
  width: uniform(0.01),
  glow: uniform(0.1),
  pulse: uniform(0.45),
};

/**
 * Coque inversée : une copie du maillage, gonflée le long de ses normales,
 * dont on ne dessine que l'intérieur (BackSide). Le vrai cookie la cache, sauf sur les bords.
 */
function addOutline(model) {
  const material = new MeshBasicNodeMaterial({ side: BackSide });
  const scale = modelWorldMatrix.element(0).xyz.length();
  material.positionNode = positionLocal.add(
    normalLocal.mul(outline.width.div(scale)),
  );
  const pulse = sin(time.mul(5))
    .mul(0.5)
    .add(0.5)
    .mul(outline.pulse)
    .oneMinus();
  material.colorNode = outline.color.mul(outline.glow).mul(pulse);

  const meshes = [];
  model.traverse((child) => {
    if (child.isMesh) meshes.push(child);
  });
  for (const mesh of meshes) mesh.add(new Mesh(mesh.geometry, material));
}

export default class Cookie {
  constructor(parent, gltf) {
    this.root = new Group();
    this.root.name = "Cookie";
    this.spin = new Group();
    this.wrapper = new Group();

    this.model = gltf.scene;
    const box = new Box3().setFromObject(this.model);
    const fileSize = box.getSize(new Vector3());
    this.model.position.sub(box.getCenter(new Vector3()));
    addOutline(this.model);

    if (fileSize.y < fileSize.x && fileSize.y < fileSize.z)
      this.wrapper.rotation.x = Math.PI / 2;
    else if (fileSize.x < fileSize.y && fileSize.x < fileSize.z)
      this.wrapper.rotation.y = Math.PI / 2;

    this.wrapper.add(this.model);
    this.spin.add(this.wrapper);
    this.root.add(this.spin);
    parent.add(this.root);

    this.baseScale = 1 / Math.max(fileSize.x, fileSize.y, fileSize.z);
    this.settings = { size: 0.6, spin: 0.6, tilt: 20, bob: 0.12 };
    this.root.scale.setScalar(this.settings.size * this.baseScale);

    this.home = new Vector3(0, 1, -1);
    this.root.position.copy(this.home);
    this.elapsed = 0;
    this.eating = null; // { from, t } pendant qu'il est gobé
  }

  reset() {
    this.eating = null;
    this.root.visible = true;
    this.root.scale.setScalar(this.settings.size * this.baseScale);
  }

  startEating() {
    this.eating = { from: this.root.position.clone(), t: 0 };
  }

  randomize(range) {
    this.home.x = (Math.random() * 2 - 1) * range.x;
    this.home.y = (Math.random() * 2 - 1) * range.y;
  }

  update(delta, mouth) {
    this.elapsed += delta;
    const { spin, tilt, bob, size } = this.settings;
    this.spin.rotation.set(
      MathUtils.degToRad(tilt),
      this.elapsed * spin * Math.PI * 2,
      0,
    );

    if (this.eating) {
      if (!this.root.visible) return false; // déjà avalé
      this.eating.t = Math.min(1, this.eating.t + delta / 0.15);
      const k = this.eating.t;
      this.root.position.lerpVectors(this.eating.from, mouth, k * k);
      const base = size * this.baseScale;
      this.root.scale.set(
        base * (1 - 0.7 * k),
        base * (1 + 0.8 * k),
        base * (1 - 0.7 * k),
      );
      if (k < 1) return false;
      this.root.visible = false;
      return true;
    }

    this.root.position.x = this.home.x;
    this.root.position.y = this.home.y + Math.sin(this.elapsed * 3) * bob;
    this.root.position.z = this.home.z;
  }

  setDebug(folder) {
    const { root, settings, home } = this;
    folder.add(root, "visible").name("Visible");
    folder
      .add(settings, "size", 0.1, 2, 0.01)
      .name("Taille")
      .onChange(() => root.scale.setScalar(settings.size * this.baseScale));
    folder.add(settings, "spin", 0, 3, 0.05).name("Tours / seconde");
    folder.add(settings, "tilt", -90, 90, 1).name("Penché (°)");
    folder.add(settings, "bob", 0, 0.5, 0.01).name("Flotte");
    folder.add(root.position, "x", -4, 4, 0.01).name("Position X");
    folder.add(home, "y", -3, 3, 0.01).name("Position Y");
    folder.add(root.position, "z", -20, 5, 0.01).name("Position Z");
  }
}
