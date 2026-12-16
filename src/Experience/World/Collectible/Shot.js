import Collectible from "./Collectible.js";

/** Le shot d'alcool : donne du temps. Le Père Noël gonfle un peu les joues. */
export default class Shot extends Collectible {
  static type = "shot";
  static model = "shot";
  static sound = "shot";
  static voiceChance = 1; // plus rare que le cookie : une réplique à chaque fois
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };
  static time = 5;

  onEat({ santa }) {
    santa.grow(0.1);
  }
}
