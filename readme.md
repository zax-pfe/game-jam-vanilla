# Chute de Noël

Structure de départ du jeu web 3D. Le point d’entrée lance une scène Three.js avec une cheminée composée de quatre plans et un matériau de briques procédural en TSL. Le chargement de modèles glTF et Draco est prêt à partir du manifeste. Les fichiers de jeu servent de base pour les prochaines étapes.

Les quatre parois partagent les cartes de couleur, de normales OpenGL et de hauteur dans `static/textures/chimney/`. Le matériau `ChimneyBrickMaterial.js` ajoute des taches de suie procédurales. Ajoutez `#debug` à l’URL pour afficher l’Inspector Three.js et les réglages du conduit, de la caméra, du rendu et de l’éclairage. Le bouton gauche fait tourner la caméra, le bouton droit la déplace et la molette contrôle le zoom.

## Commandes

    npm install
    npm run dev
    npm run build
    npm run preview

## Structure

```
src/
  script.js                 Démarrage du jeu dans le navigateur
  Experience/
    Experience.js           Point d’assemblage des modules
    Assets/                 Chargement et manifeste des modèles, textures et sons
    Game/                   États, score, vies, vitesse, réglages et règle de passage
    Input/                  Contrôleur souris et raccourci de pause
    Rendering/              Caméra et moteur de rendu
    World/                  Cheminée, obstacle, éclairage et coordination de la scène
      Santa.js              Modèle et animations du Père Noël
      Decorations.js        Sections réutilisables et points d’ancrage du décor
      DecorationModels.js    Variantes importées et formes de remplacement
    UI/                     Écrans HTML du menu et du HUD
    Audio/                  Lecture et réglages audio
    Utils/                  Événements, temps, dimensions et debug
static/                     models/, textures/, sounds/, draco/
```

### Événements d’une partie

`Obstacles` émet `passage` quand un mur est franchi ou percuté. `GameManager` applique les règles, puis émet `passage`, `combo`, `damage`, `warning`, `resume` et `finish`, que le HUD écoute dans `HUD.connect()`. Pour réagir à une action du jeu (son, effet...), s’abonner avec `game.on("damage", ...)`. Tous les réglages d’une partie sont dans `GAME_SETTINGS` (`Game/config.js`). L’animation de fin se choisit avec `ENDING_SETTINGS.style` ou dans le debug, dossier « Ending ».

Les conventions de développement sont décrites dans [CLAUDE.md](CLAUDE.md).

## Où ajouter les éléments du concept

| Élément | Emplacement proposé |
|---|---|
| Barre physique à tourner et à pousser/tirer | Un adaptateur dans `Input/`, avec la même interface que `MouseController.js`. |
| Partie de 60 secondes, changements de maison toutes les 15 secondes | Rythme et difficulté dans `Game/`. Géométrie, éclairage et ambiance de chaque segment dans `World/`. |
| Poses automatiques et ouvertures | Poses et silhouettes dans `Game/obstacle-poses.json`, ouverture dans `World/Obstacle.js`, règle de réussite dans `Game/passage.js`. |
| Biscuits, charbon et autres objets | Apparition et représentation dans `World/`, effets sur les vies, la vitesse ou le score dans `Game/`. |
| Combos et classement | Calcul du score dans `Game/`, affichage du classement dans `UI/Screens/`. |
| Éléments de décor de Blender | Pack GLB dans `static/models/chimney/`, placement dans `World/Decorations.js`. |

Les règles et le périmètre du jeu sont décrits dans [GAME.md](GAME.md).

Le cookie utilise `cookie.glb` à proximité et `cookie-lod.glb` au loin. Pour refaire la version légère, décimer les deux maillages en conservant leurs noms, leurs transformations et leurs UV. Le jeu réutilise les matériaux de `cookie.glb`.

## Importer les décors de Blender

1. Exporter le pack dans `static/models/chimney/decor.glb`.
2. Donner à chaque variante une racine nommée, par exemple `ledge_broken_01`, `web_corner_01`, `damper_01`, `hatch_01`, `hooks_01` ou `strap_01_lit`. Les maillages peuvent être enfants d’un Empty.
3. Placer l’origine de la racine au point de contact et appliquer la rotation et l’échelle. En coordonnées glTF, les décors d’angle partent du coin inférieur gauche et s’étendent vers +X et +Y. Pour les décors muraux, +X pointe vers l’intérieur depuis la paroi gauche. Le conduit suit Z. Les variantes suffixées `_lit` conservent leurs matériaux émissifs. Placer le charbon directement sur les briques, sous la même racine `ledge_`.

Les rebords et les toiles utilisent une forme simple si le pack GLB est indisponible. Les sections de 2,5 unités contiennent un ou deux décors de taille légèrement variable. Elles suivent la même distance que les textures et sont recyclées après la sortie de la cheminée.
