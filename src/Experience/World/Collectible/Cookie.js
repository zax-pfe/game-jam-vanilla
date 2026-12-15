import { Box3, Group, MathUtils, Vector3 } from "three/webgpu";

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
  }

  randomize(range) {
    this.home.x = (Math.random() * 2 - 1) * range.x;
    this.home.y = (Math.random() * 2 - 1) * range.y;
  }

  update(delta) {
    this.elapsed += delta;
    const { spin, tilt, bob } = this.settings;
    this.spin.rotation.set(
      MathUtils.degToRad(tilt),
      this.elapsed * spin * Math.PI * 2,
      0,
    );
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
