# Chute de Noël — Game design

## Concept

Le Père Noël tombe dans une cheminée sans fin. Des obstacles arrivent du fond du conduit. Ce sont des plaques qui bouchent tout le conduit, percées d'un trou en forme de silhouette humaine. Pour traverser, le joueur fait tourner le Père Noël sur lui-même et ajuste sa taille afin qu'il passe exactement dans le trou.

Inspiration visuelle : les jeux de « trou dans le mur » vus de derrière le personnage, avec la caméra dans l'axe de la chute.

## Contrôleur

Le contrôleur final s'inspire d'une **barre de babyfoot** : on la **tourne** pour faire pivoter le personnage, on la **pousse ou la tire** pour le faire grossir ou rétrécir.

En attendant le vrai contrôleur, la souris le simule :

| Action | Souris | Effet |
|---|---|---|
| Tourner à gauche | clic gauche maintenu | rotation anti-horaire (vue joueur) |
| Tourner à droite | clic droit maintenu | rotation horaire |
| Pousser | molette vers l'avant | le personnage grossit |
| Tirer | molette vers l'arrière | le personnage rétrécit |

Le personnage lit `rotation` (-1, 0 ou 1) et `consumePush()` (impulsions de la molette) depuis `Input/MouseController.js`. Échap ou P met la partie en pause via `Input/KeyboardInput.js`.

## Règles

- Le personnage **ne se déplace pas**. Il peut seulement **tourner sur l'axe Z** (l'axe de la chute) et **changer d'échelle**, uniformément entre `0.6` et `1.5`.
- Il prend automatiquement une **pose** fixe, dont la silhouette correspond au trou.
- Chaque obstacle a une **rotation** (aléatoire à l'apparition, plus une vitesse de rotation optionnelle) et une **échelle de trou** (aléatoire).
- Au moment où l'obstacle atteint le personnage (z = 0), le passage est testé :
  - **Réussi** (selon `Game/passage.js`) si l'écart d'angle est inférieur à la tolérance (±20° par défaut) **et** l'écart d'échelle inférieur à la tolérance (±0,15 par défaut). Le score augmente de 1.
  - **Raté** sinon : le joueur perd une vie.
- À 0 vie, la partie s'arrête (game over) et le menu revient.
- La vitesse de chute augmente avec le temps. Les réglages du prototype sont définis dans `Game/config.js`.

## Espace 3D

- Le conduit est aligné sur **Z**. « Tomber », c'est aller vers **-Z**.
- Le personnage reste immobile à l'origine. Ce sont les obstacles qui avancent de -Z vers +Z, et les anneaux du conduit défilent pour donner la sensation de vitesse.
- La caméra est derrière le personnage (+Z), légèrement au-dessus, et regarde vers le fond. On voit le dos du Père Noël et les obstacles qui arrivent derrière lui.
- Le trou est calculé **automatiquement** à partir du modèle 3D dans sa pose (`World/Character/Silhouette.js`) : les triangles sont projetés sur le plan XY, rastérisés dans une grille, élargis d'une marge, puis le contour est extrait et simplifié. Si la pose change, le trou suit tout seul.

## Version 1 (actuelle)

- Une seule pose : la pose de référence du modèle (bras écartés).
- Un seul obstacle à la fois, qui réapparaît au fond une fois passé.
- Formes simples : un tube à anneaux, une plaque avec un trou et un rebord. Aucun post-process, aucune particule.
- HUD en HTML brut : vies et temps.
- Feedback minimal : la plaque devient verte si le passage est réussi, rouge s'il est raté.

## Pistes pour la suite

1. Plusieurs poses : le Père Noël change de pose avant chaque obstacle (rotations d'os ou clips d'animation).
2. Plusieurs obstacles à la fois, avec un rythme et une difficulté qui progressent.
3. Obstacles qui tournent ou changent de taille pendant leur approche.
4. Score affiché, combos, meilleur score.
5. Contrôleur babyfoot physique (WebSerial, WebHID ou gamepad) branché avec un adaptateur dans `Input/`.
6. Habillage : briques, suie, neige, sons, post-process.
