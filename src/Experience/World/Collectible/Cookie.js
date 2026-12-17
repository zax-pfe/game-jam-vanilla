import Collectible from "./Collectible.js";

/** Le cookie : un bonus de points. Il éclate en miettes, le Père Noël gonfle les joues. */
export default class Cookie extends Collectible {
  static type = "cookie";
  static model = "cookie";
  static sound = "cookie";
  static voiceChance = 0.4; // une réplique 2 fois sur 5
  static reach = { ahead: 1.5, behind: 0.6, xy: 0.7 }; // 0,7 : il faut vraiment passer dessus (deux places voisines sont à 1,1)
  static outline = { ...Collectible.outline, width: 0.005 }; // contour fin : il y en a beaucoup
  static glow = 0.45; // sa texture brille un peu : il ne se perd plus dans les briques sombres

  constructor(...args) {
    super(...args);
    this.model.traverse((child) => {
      const material = child.material;
      // Pas le contour (sans emissive) ; matériau partagé par tous les cookies : une seule fois.
      if (!material?.emissive || material.userData.glow) return;
      material.emissiveMap = material.map;
      material.emissive.setScalar(Cookie.glow);
      material.userData.glow = true;
      material.needsUpdate = true;
    });
  }

  onEat({ crumbs, santa }) {
    crumbs();
    santa.grow(0.18);
  }
}
