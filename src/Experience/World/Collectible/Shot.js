import Collectible from "./Collectible.js";

/**
 * Le shot d'alcool : donne du temps. Le Père Noël gonfle un peu les joues,
 * et le shot s'envole jusqu'au chrono du HUD (le vol est dans Collectible.js).
 */
export default class Shot extends Collectible {
  static type = "shot";
  static model = "shot";
  static sound = "shot";
  static voiceChance = 1; // plus rare que le cookie : une réplique à chaque fois
  static reach = { ahead: 1.5, behind: 0.6, xy: 0.7 }; // 0,7 : il faut vraiment passer dessus (deux places voisines sont à 1,1)
  static time = 5;
  static drunk = 1; // alcool : le son est étouffé pendant 1 s
  static outline = { ...Collectible.outline, color: "#38e8ff" };
  static star = "#38e8ff";
  static flyToHud = "time"; // les secondes comptent à son arrivée dans le chrono
  static puff = 0.1;
}
