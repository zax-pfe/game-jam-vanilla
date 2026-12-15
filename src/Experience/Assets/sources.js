// Tous les assets du jeu, chargés une seule fois au lancement de l'expérience.
// Format : { name, path, type?, optional? }
// - type : "gltf" (par défaut) ou "texture".
// - optional: true : si le fichier manque, items.get(name) renvoie null au lieu de bloquer le lancement.
// Les scènes les récupèrent dans load(items) avec items.get(name).
export default [
  // Modèles
  // Jeu : poses +1 à +9 ajustées pour les obstacles.
  { name: "santa", path: "models/Santa/Santa Animated.glb" },
  // Intro : mêmes animations, mais sur place (le déplacement est fait par la timeline).
  { name: "santaInPlace", path: "models/Santa/Santa Animated - InPlace.glb" },
  { name: "chimneyDecor", path: "models/chimney/decor.glb", optional: true },
  { name: "bottle", path: "models/Collectibles/bottle.glb", optional: true },

  // Textures
  { name: "brickColor", type: "texture", path: "textures/chimney/brick-base-color-dark.webp", optional: true },
  { name: "brickColorGrey", type: "texture", path: "textures/chimney/brick-base-color-grey.png", optional: true },
  { name: "brickNormal", type: "texture", path: "textures/chimney/brick-normal-opengl.webp", optional: true },
  { name: "brickHeight", type: "texture", path: "textures/chimney/brick-height.webp", optional: true },
  { name: "nightCity", type: "texture", path: "textures/intro/night-city.webp", optional: true },
];
