/**
 * Liste des assets a charger au demarrage (fichiers dans /static).
 * Une fois charges, ils sont accessibles via `experience.resources.items[name]`.
 *
 * Types supportes : "gltfModel" | "texture" | "cubeTexture" | "hdrTexture"
 *
 * Exemples :
 * { name: "groundColor", type: "texture", path: "textures/ground/color.jpg" },
 * { name: "environmentMap", type: "hdrTexture", path: "textures/env.hdr" },
 */
export default [{ name: "character", type: "gltfModel", path: "models/character.glb" }];
