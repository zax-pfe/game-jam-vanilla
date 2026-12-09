# Chute de Noël

Jeu web 3D dans lequel le Père Noël tombe dans une cheminée et doit ajuster sa rotation et sa taille pour traverser des ouvertures en forme de silhouette.

## Stack

- **Vanilla JavaScript** (ES modules, pas de framework)
- **Vite** : serveur de dev et build
- **Three.js** (`three/webgpu`) : rendu WebGPU, avec repli WebGL2 automatique
- **TSL** (`three/tsl`) : matériaux et post-process écrits en JavaScript
- **GSAP** pour les animations, **Howler** pour le son

## Installation

```bash
npm install      # une seule fois
npm run dev      # serveur local
npm run build    # build de production dans dist/
npm run preview  # tester le build
```

Ajoute `#debug` à l'URL (`http://localhost:5173/#debug`) pour ouvrir l'Inspector de Three.js : performances et réglages en direct.

## Structure

```
src/
  script.js                 Démarrage du jeu dans le navigateur
  Experience/
    Experience.js           Initialise les modules et pilote la boucle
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

Les conventions et les procédures pas à pas (ajouter un élément, un état, un écran) sont décrites dans [CLAUDE.md](CLAUDE.md).

## Où ajouter les éléments du concept

| Élément | Emplacement proposé |
|---|---|
| Barre physique à tourner et à pousser/tirer | Un adaptateur dans `Input/`, avec la même interface que `MouseController.js`. |
| Partie de 60 secondes, changements de maison toutes les 15 secondes | Rythme et difficulté dans `Game/`. Géométrie, éclairage et ambiance de chaque segment dans `World/`. |
| Poses automatiques et ouvertures | Poses et silhouettes dans `World/Character/`, ouverture dans `World/Obstacle.js`, règle de réussite dans `Game/passage.js`. |
| Biscuits, charbon et autres objets | Apparition et représentation dans `World/`, effets sur les vies, la vitesse ou le score dans `Game/`. |
| Combos et classement | Calcul du score dans `Game/`, affichage du classement dans `UI/Screens/`. |
| Briques, conduites et éléments de décor de Blender | Modèles exportés dans `static/models/chimney/`, textures dans `static/textures/chimney/`, intégration dans `World/`. |

Cette répartition décrit la suite du projet. Les règles du prototype en cours sont dans [GAME.md](GAME.md).
