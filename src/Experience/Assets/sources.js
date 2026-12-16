// Tous les assets du jeu, chargés une seule fois au lancement de l'expérience.
// Format : { name, path, type?, optional? }
// - type : "gltf" (par défaut) ou "texture".
// - optional: true : si le fichier manque, items.get(name) renvoie null au lieu de bloquer le lancement.
// Les scènes les récupèrent dans load(items) avec items.get(name).
export default [
  // Modèles
  // Poses +1 à +9 pour les obstacles et clips sur place pour l'intro.
  { name: "santa", path: "models/Santa/Santa Animated.glb" },
  { name: "santaIntro", path: "models/Santa/Santa Intro.glb" },
  { name: "chimneyDecor", path: "models/chimney/decor.glb", optional: true },
  { name: "bottle", path: "models/Collectibles/bottle.glb", optional: true },

  // Objets à ramasser (World/Collectible/)
  { name: "cookie", path: "models/Collectibles/cookie.glb" },
  { name: "shot", path: "models/Collectibles/shot.glb" },
  { name: "fire", path: "models/Collectibles/flame.glb" },
  { name: "coal", path: "models/Collectibles/coal.glb" },

  // Textures
  { name: "brickColor", type: "texture", path: "textures/chimney/brick-base-color-dark.webp", optional: true },
  { name: "brickColorGrey", type: "texture", path: "textures/chimney/brick-base-color-grey.png", optional: true },
  { name: "brickNormal", type: "texture", path: "textures/chimney/brick-normal-opengl.webp", optional: true },
  { name: "brickHeight", type: "texture", path: "textures/chimney/brick-height.webp", optional: true },
  { name: "nightCity", type: "texture", path: "textures/intro/night-city.webp", optional: true },
];
