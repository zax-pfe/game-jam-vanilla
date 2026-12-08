# TSL Game Boilerplate

Base de départ pour des jeux web 3D en **Three.js WebGPU + TSL**, organisée selon l'architecture « Experience » de Bruno Simon (singleton + une classe par responsabilité), avec state machine, game manager et interface 2D en HTML/CSS.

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
  script.js                 Point d'entrée : new Experience(canvas)
  Experience/
    Experience.js           Singleton, crée tout et fait tourner la boucle
    sources.js              Liste des assets à charger
    Camera.js               Caméra + OrbitControls
    Renderer.js             WebGPURenderer (rendu direct)
    Utils/                  EventEmitter, Sizes, Time, Inputs, Resources, Debug
    Game/                   StateMachine, GameManager (score, vie, vitesse), Controller (souris)
    World/                  Éléments 3D : Environment, Chimney, Character, Obstacle
    Audio/SoundManager.js   Sons (Howler)
    UI/                     Interface 2D : UI.js + Screens/ (Menu, HUD)
static/                     Assets servis tels quels (models/, textures/, sounds/, draco/)
```

Les conventions et les procédures pas à pas (ajouter un élément, un état, un écran) sont décrites dans [CLAUDE.md](CLAUDE.md).
