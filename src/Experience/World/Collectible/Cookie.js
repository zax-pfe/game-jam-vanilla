import Collectible from "./Collectible.js";

/** Le cookie : un bonus de points. Il éclate en miettes, le Père Noël gonfle les joues. */
export default class Cookie extends Collectible {
  static type = "cookie";
  static model = "cookie";
  static sound = "cookie";
  static voiceChance = 0.4; // une réplique 2 fois sur 5
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };

  onEat({ crumbs, santa }) {
    crumbs();
    santa.grow(0.18);
  }
}
