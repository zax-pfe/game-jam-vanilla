# Chute de Noël — Game design

## Concept

Le Père Noël tombe dans une cheminée. Des obstacles arrivent du fond du conduit. Ce sont des plaques qui bouchent tout le conduit, percées d'un trou en forme de silhouette humaine. Pour traverser, le joueur fait tourner le Père Noël sur lui-même et ajuste sa taille afin qu'il passe exactement dans le trou.

Inspiration visuelle : les jeux de « trou dans le mur » vus de derrière le personnage, avec la caméra dans l'axe de la chute.

## Contrôleur

Le contrôleur final s'inspire d'une **barre de babyfoot** : on la **tourne** pour faire pivoter le personnage, on la **pousse ou la tire** pour le faire grossir ou rétrécir.

Pour les essais avant le branchement du contrôleur physique, simuler la barre avec la souris :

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
- Le personnage reste immobile à l'origine. Les briques défilent vers +Z pour donner la sensation de chute. Le panneau Debug règle la vitesse de défilement. Les obstacles avanceront dans la même direction.
- La caméra est derrière le personnage (+Z), légèrement au-dessus, et regarde vers le fond. On voit le dos du Père Noël et les obstacles qui arrivent derrière lui.
- Le trou est calculé **automatiquement** à partir du modèle 3D dans sa pose (`World/Character/Silhouette.js`) : les triangles sont projetés sur le plan XY, rastérisés dans une grille, élargis d'une marge, puis le contour est extrait et simplifié. Si la pose change, le trou suit tout seul.

## Progression prévue

- Une partie de référence dure 60 secondes. Les segments de cheminée et leur ambiance changent toutes les 15 secondes.
- Le joueur dispose de trois vies. Les poses, la vitesse et les obstacles accompagnent la montée de la difficulté.
- Les objets rencontrés pendant la chute peuvent modifier les vies, la vitesse ou le score.
- Le HUD suit la partie. Les combos et le classement prolongent la boucle de score.
