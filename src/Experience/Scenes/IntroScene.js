import {
  Box3,
  Color,
  DirectionalLight,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  PointLight,
  Raycaster,
  SRGBColorSpace,
  TextureLoader,
  Vector3,
} from "three/webgpu";
import addChimneyRoof, { CHIMNEY_X } from "../World/ChimneyRoof.js";
import addIntroSnow from "../World/IntroSnow.js";
import Santa from "../World/Santa.js";
import BaseScene from "./BaseScene.js";

const SANTA_X = 1.72;
const SANTA_Z = 0;
const SANTA_SCALE = 1.3;
const BOTTLES = [
  { x: CHIMNEY_X + 0.68, z: 0.38, yaw: -0.43 },
  { x: CHIMNEY_X - 0.60, z: 0.67, yaw: 0.58, roll: Math.PI / 2 },
  { x: 1.98, z: 1.16, yaw: -0.25, roll: -Math.PI / 2 },
];

export default class IntroScene extends BaseScene {
  constructor() {
    super("intro");
    this.cameraPosition = [-0.82, 1.25, 4.35];
    this.cameraTarget = [this.cameraPosition[0], this.cameraPosition[1], 0];
    this.instance.background = new Color(0x102848);

    const ambient = new HemisphereLight(0x8db5df, 0x2b405b, 1.05);
    const moonlight = new DirectionalLight(0x88c8ff, 3.8);
    moonlight.position.set(-3, 5, -8);
    const fill = new DirectionalLight(0x90b5d8, 0.9);
    fill.position.set(4, 2, 6);
    const santaFill = new PointLight(0xffe6d6, 14, 5);
    santaFill.position.set(SANTA_X + 0.6, 1.75, SANTA_Z + 2.2);
    this.instance.add(ambient, moonlight, fill, santaFill);
    addIntroSnow(this.instance);
  }

  async load(items, resources) {
    const [roof] = await Promise.all([
      addChimneyRoof(this.instance, SANTA_X, SANTA_Z, items.get("chimneyDecor")?.scene, resources),
      this.addCityBackdrop(),
    ]);
    this.santa = new Santa(this.instance, items.get("santa"), "dazed");
    const { root } = this.santa;
    root.position.set(SANTA_X, 0, SANTA_Z);
    root.scale.setScalar(SANTA_SCALE);
    root.rotation.y = -0.3;
    this.santa.update(0);

    roof.updateMatrixWorld(true);
    const pose = new Box3().setFromObject(root, true);
    root.position.y = snowHeightAt(roof, root.position.x, root.position.z) - pose.min.y - 0.045;
    root.rotation.x = 0.1;
    this.addBottles(roof, items.get("bottle")?.scene);
  }

  addBottles(roof, model) {
    if (!model) return;

    const bounds = new Box3();
    const center = new Vector3();
    for (const { x, z, yaw, roll = 0 } of BOTTLES) {
      const bottle = model.clone(true);
      bottle.scale.setScalar(0.72);
      bottle.rotation.set(0, yaw, roll, "YXZ");
      bounds.setFromObject(bottle, true).getCenter(center);
      const snowInset = 0.023;
      const y = snowHeightAt(roof, x, z) - bounds.min.y - snowInset;
      bottle.position.set(x - center.x, y, z - center.z);
      this.instance.add(bottle);
    }
  }

  update(delta) {
    this.santa.update(delta);
  }

  destroy(debug) {
    this.santa?.destroy();
    super.destroy(debug);
  }

  async addCityBackdrop() {
    try {
      const map = await new TextureLoader().loadAsync(
        import.meta.env.BASE_URL + "textures/intro/night-city.webp",
      );
      map.colorSpace = SRGBColorSpace;

      const height = 57;
      const geometry = new PlaneGeometry(height * map.image.width / map.image.height, height);
      const material = new MeshBasicMaterial({ map, toneMapped: false });
      const backdrop = new Mesh(geometry, material);
      backdrop.name = "Distant City";
      backdrop.position.set(this.cameraPosition[0], 22, -34);
      this.instance.add(backdrop);
    } catch (error) {
      console.warn("Impossible de charger le panorama de l’intro.", error);
    }
  }
}


function snowHeightAt(roof, x, z) {
  const ray = new Raycaster(new Vector3(x, 3, z), new Vector3(0, -1, 0));
  return ray.intersectObject(roof)[0]?.point.y ?? 0;
}
