# Santa letter assets

- `yellow-paper.jpg`: yellow stationery texture generated with the built-in image generator, resized to 768 × 1024 and encoded as JPEG at quality 82 for the game (about 63 kB).
- `north-pole-postmark.svg`: original vector North Pole cancellation and snowflake postage stamp, including the French “Service après-cuite” joke. Transparent background.
- `north-pole-seal.svg`: original vector “Pôle Nord / Validé / Ou presque” seal for notices and score signing. Transparent background.

Used by `OutroResult.css`, `HUD.js` and `style.css`. Live text, scores, buttons and score tables remain HTML. The leaderboard renderer and table layout are unchanged.

## Paper generation prompt

Use case: historical-scene. Asset type: subtle paper background texture for a Christmas arcade game's results letter, not a finished UI. Generate a flat front-facing rectangular sheet filling the entire image edge to edge, portrait 3:4 composition, uniformly warm pale golden YELLOW stationery (#f5dfa0), delicate real cellulose fibers and very faint uneven inkless age speckles. Center is almost perfectly plain light yellow with extremely low contrast so dark text can be overlaid legibly. Slightly more amber at the very outside edges only. No perspective, no shadows, no objects, NO TEXT, NO symbols, NO stamps, NO borders, NO holes, NO burns, NO folds crossing the center, NO white corners, NO vignette. Continuous yellow paper covers the complete image. Quiet vintage North Pole mail stationery, understated texture, not grunge or brown parchment.
