import Collectible from "./Collectible.js";

/** Le feu : un malus. Le Père Noël se brûle et rétrécit. */
export default class Fire extends Collectible {
  static type = "fire";
  static model = "fire";
  static sound = "fire";
  static voiceChance = 1; // une réplique à chaque fois
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };
  static size = 0.9; // plus grand que le cookie (0,6) : bien visible

  onEat({ santa }) {
    santa.grow(-0.15);
  }
}
