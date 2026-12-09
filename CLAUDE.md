# CLAUDE.md

Boilerplate de jeu web 3D : **Three.js WebGPU + TSL**, architecture « Experience » de Bruno Simon, UI 2D en HTML/CSS. JavaScript vanilla (pas de TypeScript ni de framework), bundlé avec Vite.

## Projet en cours : « Chute de Noël »

Le Père Noël tombe dans une cheminée infinie et doit passer dans des trous en forme de silhouette. **Le game design complet est dans [GAME.md](GAME.md) : c'est la référence pour les règles, les contrôles et la feuille de route.** Le projet avance **par petites étapes** : on ajoute une seule chose à la fois et on ne prend pas d'avance sur les étapes suivantes. Pas de post-process ni de particules tant que ce n'est pas demandé.

État actuel (V1 de GAME.md) :
- **Axes** : le conduit est aligné sur Z et la chute va vers -Z. Le personnage reste à l'origine ; les obstacles et les anneaux du conduit avancent vers +Z à la vitesse `gameManager.speed`.
- `Input/MouseController.js` : contrôleur « babyfoot » simulé à la souris (clic gauche/droit maintenu pour tourner, molette pour l'échelle). Il expose `rotation` (-1, 0 ou 1) et `consumePush()`. Le contrôleur physique pourra exposer cette interface dans `Input/`.
- `World/Character/Character.js` : le Père Noël (`static/models/character.glb`, vu de dos grâce à `model.rotation.y = π`). Il tourne seulement sur Z (`mesh.rotation.z`) et change d'échelle (0,6 à 1,5). `setPose()` est vide en V1 (pose de référence du modèle). Après une pose, il appelle `setSilhouette()`.
- `World/Character/Silhouette.js` : `computeSilhouette(object)` calcule le contour 2D (plan XY) du personnage posé : rastérisation des triangles, dilatation, contour de Moore, puis Douglas-Peucker. C'est la forme du trou.
- `World/Obstacle.js` : une plaque (`ExtrudeGeometry` d'un disque percé du contour × `holeScale`) avec un rebord en tore. Elle a une rotation aléatoire, une échelle de trou aléatoire et une rotation pendant l'approche optionnelle (`spinSpeed`). `update()` renvoie `true` quand elle atteint z = 0, et expose sa rotation et son échelle de trou.
- `World/World.js` : il appelle `fitsOpening` dans `Game/passage.js` et applique le résultat. Un passage réussi donne `addScore(1)` et un flash vert ; un passage raté donne `damage(1)` et un flash rouge.
- `World/Chimney.js` : un tube rendu en `BackSide`, avec des anneaux TSL qui défilent (`uniforms.offset`).
- `Rendering/Camera.js` : une vue de jeu fixe (`view.position` / `view.target`). Les `OrbitControls` ne sont actifs **qu'en `#debug` et hors partie**, puisque la souris sert au contrôleur pendant la partie.
- `Rendering/Renderer.js` : rendu direct (`renderer.render`), sans `RenderPipeline`.
- UI volontairement minimale, en HTML brut sans style : `MenuScreen` (un bouton Start) et `HUD` (vie et temps). En `gameover`, c'est le menu qui revient.

## Commandes

```bash
npm run dev      # serveur de dev (root = src/, assets = static/)
npm run build    # build dans dist/ ; c'est la seule vérification automatique (pas de tests ni de linter)
npm run preview
```

Le mode debug s'active avec `#debug` dans l'URL : il ouvre l'Inspector de Three.js (`three/addons/inspector`), qui remplace lil-gui, et ajoute un `AxesHelper`. L'URL n'est lue qu'au démarrage, donc ajouter ou retirer `#debug` recharge la page (`hashchange`). Camera > « Log position » affiche dans la console la position de caméra choisie à la souris, prête à copier.

## Architecture

`src/script.js` → `new Experience(canvas)` : c'est le singleton qui instancie tout, dans cet ordre :

```
Debug → Sizes → Time → KeyboardInput → Scene → Resources
→ Camera → Renderer
→ StateMachine → MouseController → GameManager → SoundManager
→ World → UI
```

- **Singleton** : n'importe quelle classe fait `this.experience = new Experience()` dans son constructeur et récupère ce dont elle a besoin (`this.scene = this.experience.scene`…). On ne passe jamais ces dépendances en paramètres du constructeur.
- **Ordre de construction** : une classe ne peut utiliser dans son constructeur que ce qui est construit AVANT elle. Les éléments de `World/` sont créés dans le callback `resources.on("ready")`, donc tout le reste existe déjà à ce moment-là.
- **Boucle** : `renderer.instance.setAnimationLoop` → `time.tick()` → `Experience.update()` → `gameManager.update()` → `world.update()` → `camera.update()` → `renderer.update()`. On n'utilise jamais `requestAnimationFrame` directement : le renderer WebGPU doit s'initialiser avant la première frame.
- **Temps** : `time.delta` et `time.elapsed` sont en **secondes**, et `delta` est plafonné à 1/20 s. Tout mouvement se multiplie par `delta`, et un lissage s'écrit `1 - Math.exp(-k * delta)`.

### Responsabilités

| Fichier | Rôle |
|---|---|
| `Utils/EventEmitter.js` | Classe de base pub/sub (`on`, `off`, `trigger(name, [args])`) |
| `Input/KeyboardInput.js` | Émet `pause` avec Échap ou P. |
| `Game/config.js` | Réglages du prototype pour la partie, le personnage et les obstacles. Les instances en prennent une copie pour le mode debug. |
| `Assets/Resources.js` | Charge les assets de `Assets/sources.js` (types `gltfModel`, `texture`, `cubeTexture`, `hdrTexture`) et émet `progress` puis `ready`. Avec une liste vide, `ready` part quand même (microtask). |
| `Game/StateMachine.js` | États `loading → menu → playing ⇄ paused → gameover`. Les transitions autorisées sont dans `TRANSITIONS`, et `goTo()` refuse les autres. Émet `change(next, previous)`. |
| `Game/GameManager.js` | **Seule source de vérité** pour score, vie, vitesse, chrono et meilleur score (en localStorage). Émet `scoreChange`, `healthChange(health, max, delta)`, `speedChange`, `timeChange`, `reset`. Remet la partie à zéro en entrant dans `playing` depuis `menu` ou `gameover`. Passe en `gameover` quand la vie tombe à 0. |
| `World/World.js` | Crée les éléments 3D, les met à jour et gère les collisions simples entre éléments ; appelle le GameManager. |
| `Rendering/Renderer.js` | `WebGPURenderer`, rendu direct pour l'instant. Le commentaire en tête du fichier explique comment ajouter un `RenderPipeline` (post-process TSL). |
| `UI/UI.js` | Associe chaque état à la liste des écrans visibles (`layout`). |
| `UI/Screens/*` | Un écran = une classe qui étend `Screen` (DOM injecté dans `#ui`). |
| `Audio/SoundManager.js` | Bibliothèque Howler (`library`) ; `sound.play(name)`, mute mémorisé dans localStorage. |

### Flux de données

```
MouseController ─▶ Character ─▶ World appelle fitsOpening ─▶ GameManager.addScore()/damage() ─▶ events ─▶ HUD
                                       │
                                       └─▶ StateMachine.gameOver() ─▶ "change" ─▶ UI, SoundManager, GameManager
```

Les éléments du monde **n'écrivent jamais** directement dans le score ou la vie : ils appellent les méthodes du GameManager. L'UI **ne lit jamais** l'état à chaque frame : elle écoute les événements.

## Conventions

- Three.js s'importe **toujours** depuis `"three/webgpu"`, jamais depuis `"three"`, et les nodes TSL depuis `"three/tsl"`. Les addons viennent de `"three/addons/..."`.
- Matériaux : `MeshStandardNodeMaterial`, `MeshBasicNodeMaterial`… avec `colorNode`, `emissiveNode`, `positionNode`, `opacityNode`, etc. On n'utilise ni `ShaderMaterial` ni le GLSL.
- Un paramètre de shader qu'on veut modifier depuis JS, gsap ou le debug est un `uniform()` rangé dans `this.uniforms` de la classe. Pour une couleur : `uniform(new THREE.Color("#..."))`.
- **Noms d'événements EventEmitter** : camelCase alphanumérique uniquement (`scoreChange`). `resolveNames` supprime les caractères spéciaux (`game:hit` deviendrait `gamehit`), et le `.` sert de séparateur de namespace (`on("change.ui")`). On n'utilise plus de `window.dispatchEvent(new CustomEvent(...))` pour la logique de jeu.
- Arguments d'un événement : `trigger("name", [a, b])` (un tableau), reçus comme `(a, b) => {}`.
- Structure d'une classe d'élément (à la Bruno Simon) : `constructor` → `setGeometry()` / `setMaterial()` / `setMesh()` / `setDebug()`, plus `update()` et `reset()`. Le debug est toujours protégé : `if (!this.debug.active) return;` puis `this.debug.addFolder("Nom")`.
- Logique de jeu uniquement quand `stateMachine.is(STATES.PLAYING)` ; les animations décoratives peuvent tourner en permanence.
- Les assets vont dans `static/` (`models/`, `textures/`, `sounds/`) et se référencent sans `/` initial (`"models/player.glb"`). Le décodeur Draco est dans `static/draco/`.
- Les commentaires du code sont en français.

## Recettes

**Ajouter un élément 3D**
1. Créer `World/MonElement.js` en copiant la structure de `Chimney.js`.
2. L'instancier dans le callback `ready` de `World.js`, puis appeler son `update()` et son `reset()` aux endroits prévus.
3. Pour qu'il agisse sur la partie, appeler `this.gameManager.xxx()`.

**Charger un asset**
1. Mettre le fichier dans `static/`.
2. Ajouter `{ name, type, path }` dans `src/Experience/Assets/sources.js`.
3. Le récupérer dans la classe avec `this.resources.items[name]` (disponible dans tout constructeur appelé après `ready`).

**Ajouter un état de jeu**
1. L'ajouter dans `STATES` et `TRANSITIONS` (`StateMachine.js`).
2. Ajouter son entrée dans `UI.layout`.
3. Réagir à `stateMachine.on("change", ...)` dans les classes concernées.

**Ajouter un écran d'UI**
1. Créer `UI/Screens/MonEcran.js`, qui étend `Screen` : `super(name, html, parent)`, puis `this.bind("[data-action=x]", "click", cb)`, avec `onShow()`/`onHide()` en option.
2. L'instancier dans `UI.screens` et le placer dans `UI.layout`.
3. Le styler dans `style.css` avec `.screen--{name}`. La visibilité passe par la classe `is-visible` ; seuls les écrans visibles reçoivent les clics (`pointer-events`).

**Ajouter un effet de post-process**
Créer un `RenderPipeline` dans `Rendering/Renderer.js` (voir le commentaire en tête du fichier), transformer `pass(scene, camera)` avec des nodes TSL, et exposer les paramètres sous forme de `uniform()`.

**Ajouter un son**
Mettre le fichier dans `static/sounds/`, ajouter une entrée dans `SoundManager.library`, puis appeler `this.experience.sound.play("name")`.

## Pièges connus

- `Resources` est asynchrone, même sans asset : ne jamais lire `resources.items` ni `world.character` avant `ready` (World expose `isReady`).
- Construction circulaire : `new Experience()` dans une classe construite pendant le constructeur d'Experience renvoie l'instance en cours de construction, sur laquelle seules les propriétés déjà assignées existent.
- Sur WebGPU, `smoothstep(a, b, x)` avec `a > b` donne un résultat indéfini : écrire `1 - smoothstep(b, a, x)` à la place.
