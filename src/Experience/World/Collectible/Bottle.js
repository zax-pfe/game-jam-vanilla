import Collectible from "./Collectible.js";

/**
 * La bouteille : redonne une vie. Quand il l'attrape, le Père Noël gonfle les joues,
 * et la vraie bouteille 3D s'envole jusqu'à la bouteille de vie du HUD (le vol est dans Collectible.js).
 */
export default class Bottle extends Collectible {
  static type = "bottle";
  static model = "bottle";
  static sound = "lifeBottle";
  static voiceChance = 1;
  static reach = { ahead: 1.5, behind: 0.6, xy: 0.7 }; // 0,7 : il faut vraiment passer dessus (deux places voisines sont à 1,1)
  static size = 0.75; // un peu plus grande que les autres (0,5) : un bonus rare
  static lives = 1;
  static drunk = 1; // du whisky : le son est étouffé pendant 1 s
  static outline = { ...Collectible.outline, color: "#5dff7a" };
  static star = "#5dff7a";
  static flyToHud = "lives"; // la vie compte à son arrivée dans la jauge
  static puff = 0.15;
}
