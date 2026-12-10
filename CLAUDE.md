# Projet « Chute de Noël »

Le point d’entrée Vite crée Experience, qui assemble la scène Three.js, ses ressources, le rendu et l’interface. Les modules de jeu seront reliés à cette base à mesure de leur implémentation. Les règles sont dans [GAME.md](GAME.md) et la structure dans [readme.md](readme.md).

## Conventions

- JavaScript vanilla avec des modules ES. Pour le rendu Three.js, importer depuis "three/webgpu" et utiliser "three/tsl" pour les matériaux à nœuds.
- Le conduit et la chute suivent l’axe Z. Le Père Noël reste près de l’origine et les obstacles remontent le conduit.
- Donner à Game/ la responsabilité des règles et du score, à World/ celle de la scène et à Input/ celle des périphériques.
- Placer les ressources dans static/ et déclarer les ressources à charger dans src/Experience/Assets/sources.js.
- Écrire les commentaires en français et vérifier la compilation avec npm run build.
