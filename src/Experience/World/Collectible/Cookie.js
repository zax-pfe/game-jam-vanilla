import Collectible, { addOutline } from "./Collectible.js";

// À cette distance de la caméra, le cookie occupe déjà peu de pixels.
const DETAIL_DISTANCE = 15;

/** Le cookie : un bonus de points. Il éclate en miettes, le Père Noël gonfle les joues. */
export default class Cookie extends Collectible {
  static type = "cookie";
  static model = "cookie";
  static lod = "cookieLod";
  static sound = "cookie";
  static voiceChance = 0.4; // une réplique 2 fois sur 5
  static reach = { ahead: 1.5, behind: 0.6, xy: 0.7 }; // 0,7 : il faut vraiment passer dessus (deux places voisines sont à 1,1)
  static outline = { ...Collectible.outline, width: 0.005 }; // contour fin : il y en a beaucoup
  static glow = 0.45; // sa texture brille un peu : il ne se perd plus dans les briques sombres

  constructor(parent, model, animations, { outline, farModel }) {
    super(parent, model, animations, { outline });
    const materials = new Map();
    this.model.traverse((child) => {
      const material = child.material;
      if (!material?.emissive) return;
      materials.set(child.name, material);
      if (material.userData.glow) return;
      material.emissiveMap = material.map;
      material.emissive.setScalar(Cookie.glow);
      material.userData.glow = true;
      material.needsUpdate = true;
    });

    if (!farModel) return;
    const meshes = [];
    farModel.traverse((child) => { if (child.isMesh) meshes.push(child); });
    if (!meshes.length || meshes.some((mesh) => !materials.has(mesh.name))) return;
    // Même repère, mêmes UV et mêmes matériaux que le modèle détaillé.
    for (const mesh of meshes) mesh.material = materials.get(mesh.name);
    farModel.position.copy(model.position);
    farModel.visible = false;
    addOutline(farModel, outline);
    this.wrapper.add(farModel);
    this.farModel = farModel;
  }

  updateDetail(distance) {
    if (!this.farModel) return;
    const distant = distance > DETAIL_DISTANCE;
    if (this.farModel.visible === distant) return;
    this.farModel.visible = distant;
    this.model.visible = !distant;
  }

  onEat({ crumbs, santa }) {
    crumbs();
    santa.grow(0.18);
  }
}
