# Pixel craft

Detail for hand-drawn pixel art. The five rules in `SKILL.md` decide; this file is how to apply
them. The source skill (`pixel-art-sprites`) shipped this craft as a persona plus a validation
checklist, and its `patterns.md` and `sharp_edges.md` were never present in the account. Nothing
below is invented beyond what that body and `validations.md` contain, plus the standard arithmetic
of a pixel grid.

## Proportion and silhouette

- Fix a head-to-body ratio per class and keep it across every state: roughly 2-3 heads at 16x16,
  3-4 heads at 32x32, 5-6 at 64x64.
- Block the black silhouette first. If the shape does not read at 1x, no amount of interior detail
  saves it. Detail that disappears at native size is wasted work.
- Keep one weapon, tool or limb outside the body mass so the action reads.
- Prefer clusters over single pixels: a 2x2 block reads as a shape, an isolated pixel reads as noise
  or as a stray artifact.

## Palette

- Ramp per material: 3-5 steps. Base, shadow, highlight, plus one accent where the material needs it.
- Shift hue as value moves. Shadow steps toward blue or purple, highlight steps toward yellow. A ramp
  that only changes lightness looks dead and greys out under coloured light.
- Count colours by role, not by mood: base, shadow, highlight, accent, danger, reward, neutral,
  environment, UI. Near-duplicates are the usual cause of a muddy sprite.
- Keep the outline colour constant across a family. Changing it between assets is the most visible
  form of drift.
- Quantize a generated or scanned image to the target palette before judging it; a 900-colour
  "pixel art" image is a painting with hard edges.

## Dithering

- Use it for texture and for gradients that must survive a limited palette: sky bands, metal sheen,
  large cloth folds.
- Do not dither a 16x16 sprite: the pattern becomes noise and it reads as dirt at 1x.
- One pattern per material, applied consistently. Checkerboard, 25%, 50% and 75% are the useful
  densities; random stipple is not.
- Never dither across the silhouette edge; it destroys the outline and creates a halo.

## Anti-aliasing

- Anti-aliasing in pixel art is usually a mistake. It invents blended in-between colours, and those
  colours survive downscale as a fringe.
- Where an edge genuinely needs softening, use a deliberate one-step ramp colour, not a computed
  blend.
- "Pixel-perfect" filters all approximate. None of them is the source of truth; the rendered pixels
  at 1x are.

## Tiles and tilesets

- Fix tile size (16 or 32 are the usual choices) and the neighbour rules before drawing.
- Build a family: base, horizontal and vertical transitions, four inner and four outer corners,
  isolated piece, decoration. A tile that only works alone does not belong in the set.
- Pad or extrude 1-2 px on each edge so filtering and atlas packing cannot bleed.
- Test a 3x3 repeat at full size and at the game's minified camera scale. Seams are easiest to see
  when the camera moves.
- Decoration must not imply collision. Baked shadows that look like solid ground are a gameplay bug.
- Keep the tileset on one palette ramp per material so biomes can be recoloured by swapping roles.

## Animation

- Contact, down, passing, up. Four frames is a complete walk for a small character; six or eight only
  when the character is large or the motion is unusual.
- Fewer frames, better poses. A frame that repeats a pose with a 1-pixel shift is padding.
- Keep the ground point fixed. Let the body compress and extend, not the baseline; a drifting
  baseline is what makes a walk look like skating.
- Add anticipation before a fast action and one held frame after it. That, not more frames, is what
  makes a hit read.
- Keep the identity locked: head size, costume layers, outline width, palette. Edit from the approved
  seed each time.

## Sheets and export

- One canvas size for every frame, one anchor (bottom-centre for characters), frames in reading
  order.
- Slice onto that canvas after generation; never trust a generated grid to be exact.
- Keep frame dimensions consistent and state the frame width and height explicitly in the loader or
  importer (in Phaser terms `frameWidth`/`frameHeight`; in Godot a `SpriteFrames` or `TileSet`
  region).
- State loop behaviour explicitly: loop, once, or ping-pong. An unstated loop is a bug waiting for
  the first one-shot animation.
- PNG only. JPEG destroys hard edges and introduces ringing.
- Integer scale only: 1x, 2x, 3x. A 1.5x scale reintroduces the blur the art was drawn to avoid.
- Nearest filtering, no mipmaps, no texture compression artifacts on the pixel grid.

## Validation checklist

`references/validations.md` holds the machine-checkable rules. In short: pixel-perfect rendering
enabled (`pixelArt: true`, `antialias: false`, or the engine equivalent), integer scaling, explicit
frame dimensions, explicit animation timing and repeat behaviour, PNG not JPEG, and consistent frame
sizes across an animation. Treat a failed rule as a defect with a named fix, not as a style opinion.
