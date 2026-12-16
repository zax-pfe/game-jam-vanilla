// Modèles glTF chargés par scène, sous la forme { name, path, optional? }, par exemple
// { name: "character", path: "models/character.glb" }.
// `optional: true` : si le fichier manque, la scène reçoit null au lieu d'échouer.
// Ils sont reçus dans load(items) de la scène, puis libérés quand on la quitte.
const santa = { name: "santa", path: "models/chimney/Santa Animated.glb" };

const cookie = { name: "cookie", path: "models/collectible/cookie.glb" };
const shot = { name: "shot", path: "models/collectible/shot.glb" };
const fire = { name: "fire", path: "models/collectible/flame.glb" }; // fire.glb de l'équipe est vide
const coal = { name: "coal", path: "models/collectible/coal.glb" };

const chimneyDecor = {
  name: "chimneyDecor",
  path: "models/chimney/decor.glb",
  optional: true,
};

export default {
  intro: [
    santa,
    chimneyDecor,
    { name: "bottle", path: "models/chimney/bottle.glb", optional: true },
  ],
  game: [chimneyDecor, santa, cookie, shot, fire, coal],
  outro: [],
};
