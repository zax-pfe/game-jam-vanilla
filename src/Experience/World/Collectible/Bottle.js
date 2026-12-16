import { Color } from "three/webgpu";
import Collectible from "./Collectible.js";

/**
 * La bouteille de whisky : redonne une vie (la bouteille du HUD remonte).
 * Plus rare que le shot. Le Père Noël gonfle bien les joues.
 */
export default class Whiskey extends Collectible {
  static type = "whiskey";
  static model = "whiskey";
  static sound = "whiskey";
  static voiceChance = 1; // rare : « glou glou… ahh » à chaque fois
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };
  static size = 0.9; // plus grande que le cookie (0,6) : on la repère de loin
  static lives = 1; // vies rendues (jamais plus que le maximum)
  static glow = 1; // le whisky brille : la bouteille se voit dans la cheminée sombre

  constructor(...args) {
    super(...args);
    this.model.traverse((child) => {
      const material = child.material;
      // Pas le contour (sans emissive) ; matériaux partagés par toutes les bouteilles : une seule fois.
      if (!material?.emissive || material.userData.glow) return;
      material.userData.glow = true;
      if (material.name === "Whiskey") {
        // Le liquide ambré est lumineux, comme dans la bouteille de vie du HUD.
        material.emissive = new Color("#ff8a1e").multiplyScalar(Whiskey.glow);
      } else if (material.transparent) {
        // Le verre : simple transparence (la « transmission » du verre réaliste
        // cache le whisky et coûte cher), un peu visible pour ne pas disparaître dans le noir.
        material.transmission = 0;
        material.opacity = 0.3;
      }
      material.needsUpdate = true;
    });
  }

  onEat({ santa }) {
    santa.grow(0.15);
  }
}
