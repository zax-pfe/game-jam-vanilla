# Chute de Noël

Structure de départ du jeu web 3D. Le point d’entrée lance une scène Three.js avec une cheminée composée de quatre plans et un matériau de briques procédural en TSL. Le chargement de modèles glTF et Draco est prêt à partir du manifeste. Les fichiers de jeu servent de base pour les prochaines étapes.

Les quatre parois partagent les cartes de couleur, de normales OpenGL et de hauteur dans `static/textures/chimney/`. Le matériau `TexturedChimneyBrickMaterial.js` ajoute des taches de suie procédurales. Ajoutez `#debug` à l’URL pour afficher le moniteur FPS, l’Inspector Three.js et les réglages du conduit, de la caméra, du rendu et de l’éclairage. Le bouton gauche fait tourner la caméra, le bouton droit la déplace et la molette contrôle le zoom.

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
      Character/            Père Noël et calcul de sa silhouette
    UI/                     Écrans HTML du menu et du HUD
    Audio/                  Lecture et réglages audio
    Utils/                  Événements, temps, dimensions et debug
static/                     models/, textures/, sounds/, draco/
```

Les conventions de développement sont décrites dans [CLAUDE.md](CLAUDE.md).

## Où ajouter les éléments du concept

| Élément | Emplacement proposé |
|---|---|
| Barre physique à tourner et à pousser/tirer | Un adaptateur dans `Input/`, avec la même interface que `MouseController.js`. |
| Partie de 60 secondes, changements de maison toutes les 15 secondes | Rythme et difficulté dans `Game/`. Géométrie, éclairage et ambiance de chaque segment dans `World/`. |
| Poses automatiques et ouvertures | Poses et silhouettes dans `World/Character/`, ouverture dans `World/Obstacle.js`, règle de réussite dans `Game/passage.js`. |
| Biscuits, charbon et autres objets | Apparition et représentation dans `World/`, effets sur les vies, la vitesse ou le score dans `Game/`. |
| Combos et classement | Calcul du score dans `Game/`, affichage du classement dans `UI/Screens/`. |
| Conduites et éléments de décor de Blender | Modèles exportés dans `static/models/chimney/`, textures dans `static/textures/chimney/`, intégration dans `World/`. Les murs utilisent `World/Materials/ChimneyBrickMaterial.js`. |

Les règles et le périmètre du jeu sont décrits dans [GAME.md](GAME.md).
