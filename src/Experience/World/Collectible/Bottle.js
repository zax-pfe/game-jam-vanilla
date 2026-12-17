import Collectible from "./Collectible.js";

/**
 * La bouteille : redonne une vie (la bouteille du HUD remonte).
 * Plus rare que le shot. Le Père Noël gonfle bien les joues.
 */
export default class Bottle extends Collectible {
  static type = "bottle";
  static model = "bottle";
  static sound = "lifeBottle";
  static voiceChance = 1;
  static reach = { ahead: 1.5, behind: 0.6, xy: 1.2 };
  static size = 0.9;
  static lives = 1;
  static drunk = 4; // du whisky : le son est étouffé un peu plus longtemps qu'avec un shot
  static outline = { ...Collectible.outline, color: "#5dff7a" };
  static star = "#5dff7a";

  onEat({ santa }) {
    santa.grow(0.15);
  }
}
