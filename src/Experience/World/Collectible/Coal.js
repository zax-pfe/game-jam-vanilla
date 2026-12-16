import Collectible from "./Collectible.js";

/** Le charbon : un malus. Le Père Noël rétrécit un peu. */
export default class Coal extends Collectible {
  static type = "coal";
  static model = "coal";
  static sound = "coal";
  static voiceChance = 1; // une réplique à chaque fois
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };
  static size = 1.2; // deux fois le cookie (0,6) : bien visible
  static glow = 0.35; // sa texture brille un peu : il ne se perd pas dans la cheminée sombre

  constructor(...args) {
    super(...args);
    this.model.traverse((child) => {
      const material = child.material;
      // Pas le contour (sans emissive) ; matériau partagé par tous les charbons : une seule fois.
      if (!material?.emissive || material.userData.glow) return;
      material.emissiveMap = material.map;
      material.emissive.setScalar(Coal.glow);
      material.userData.glow = true;
      material.needsUpdate = true;
    });
  }

  onEat({ santa }) {
    santa.grow(-0.1);
  }
}
