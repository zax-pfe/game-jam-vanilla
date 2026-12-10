// Modèles glTF chargés par scène, sous la forme { name, path }, par exemple
// { name: "character", path: "models/character.glb" }.
// Ils sont reçus dans load(items) de la scène, puis libérés quand on la quitte.
export default {
  intro: [],
  game: [{ name: "santa", path: "models/Santa Animated 2.glb" }],
  outro: [],
};
