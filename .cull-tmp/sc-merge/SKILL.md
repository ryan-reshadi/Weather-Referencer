---
name: sprite-craft
description: Art direction, asset QA and hand-drawn pixel craft for games. Covers the style guide, the asset manifest, one approved visual target, deterministic normalization (crop, nearest downscale, alpha check), raster QA with asset_report.py, licence and provenance records, plus sprite proportions, silhouette readability at 1x, hue-shifted palette ramps, dithering, tile and tileset craft, walk and attack timing, sprite-sheet layout and integer nearest export. Use when a sprite family must stay on-model, when auditing what was generated or licensed, when drawing or fixing pixel art by hand, when judging a sprite at 1x, or before a release. Not for the image-generation API call itself (godot-asset-generator), engine import authoring (godot-2d-gameplay) or runtime texture budgets. Supersedes create-game-assets and pixel-art-sprites.
---

# Sprite craft

Turn a visual intent into a consistent, engine-ready sprite set. Image generation is one tool inside
a controlled pipeline, never proof that an asset is shippable. Hand-drawn pixel work is a craft
with hard rules, not a lower-resolution version of painting.

## When to use

- Defining or refreshing an art direction, or writing a style guide other contributors follow.
- Producing a family of sprites, tiles, icons, backgrounds or textures that must match.
- Drawing or repairing pixel art by hand: proportions, palette, dithering, tiles, frames.
- Generating art with an image tool, or sourcing licensed packs, and making the result usable.
- Auditing what was generated or licensed before release.

**Not this skill:** authoring engine import files and TileSet/AnimatedSprite2D setup
(`godot-2d-gameplay`), the image-generation API call and batch loop (`godot-asset-generator`),
character animation graphs (`godot-animation-v0`), runtime texture-memory budgets
(`godot-performance-optimization`).

## Five rules that decide most work

State these once, here. Every section below applies them; none restates them.

1. **1x decides.** If the player cannot tell what it is at native game scale, the sprite has failed,
   however good it looks zoomed in. Judge at 1x first, then at working scale, then in context.
2. **Fewer colours, better decisions.** A limited palette with assigned roles forces readable
   separation. A ramp is three to five steps, not a gradient.
3. **Fewer frames, better animation.** Four readable frames beat eight mushy ones. Add a frame only
   when it carries a pose that the previous one could not.
4. **Hard edges.** Anti-aliasing is usually a mistake in pixel art: it creates blended in-between
   pixels that survive downscale and read as dirt. Deliberate ramp steps, not AA.
5. **One approved target, then a family.** Approve one hero asset at game scale before producing the
   set; every later asset is an edit of that seed, never of the last output.

## Routing

| The request is | Do this | Detail |
|---|---|---|
| New visual direction or style refresh | Fix the axes, then build and approve one target | `references/art-direction.md` |
| A family of sprites or an animation strip | Seed → family → normalize → contact sheet | `references/raster-pipeline.md` |
| Hand-drawn pixel art, palette, dithering, frames | Apply the craft rules, then validate | `references/pixel-craft.md` |
| Tileset, autotile, seam or padding problem | Build the neighbour set, test 3x3 | `references/raster-pipeline.md` + `references/pixel-craft.md` |
| Model, material, rig, LOD | DCC pipeline, geometry and material gates | `references/three-d-pipeline.md` |
| Licence, attribution, AI disclosure | Record per asset in the manifest | `references/provenance.md` |
| "Is this sprite legal/sharp/correct?" | Run the validations checklist | `references/validations.md` |
| Import settings, filtering, shimmer in engine | Route to `godot-2d-gameplay`; state the rule, do not author the scene | this file, below |

## Core workflow

1. **Inspect before inventing.** Find existing screenshots, concept art, sprites, import settings,
   camera framing, target resolution and naming. Preserve a coherent direction unless a redesign
   is asked for.
2. **Lock the technical frame.** Engine, 2D/3D, camera, native display size, asset dimensions, world
   scale, transparency, palette, filtering, frame count, texture budget, platforms.
3. **Name the visual system.** Shape language, silhouette priorities, value bands, palette roles,
   materials, light, detail density, edge treatment, motion character. Concrete properties only.
4. **Make the asset manifest.** Copy `assets/asset-manifest.json`; list every asset, state, variant,
   size, pivot, collision role, source, licence and approval status. Separate production assets from
   greybox placeholders.
5. **Approve one visual target.** A hero asset or small style board, judged at game scale over a real
   background. If the user delegated the choice, pick the strongest viable direction and record it.
6. **Produce as families.** Reuse the approved target as the edit input. Keep palette, view,
   proportions, lighting, outline and texture density invariant.
7. **Normalize deterministically.** Crop, size, anchor, slice, name, compress and check alpha with
   ordinary tools. Never trust generated grids, transparency, seams, pivots or dimensions.
8. **Import with engine-native settings.** Read the engine skill before editing engine files.
9. **Validate in context.** Contact sheet plus the real game at native resolution.
10. **Record provenance.** Source, licence, edits, restrictions, generation tool and version.
11. **Finish with the checks.** `asset_report.py` exits 0, contact sheet looked at, every shipped
    entry has a source, a licence and `technical_checks_passed: true`.

## Pixel craft in brief

- **Proportions.** Pick a head-to-body ratio per character class and keep it for every state. A
  16x16 character is about 2-3 heads tall; a 32x32 is 3-4. Hands and feet read as shape, not detail.
- **Silhouette.** Design the black shape first. Poses that only read with interior detail are poses
  that will not read in play.
- **Palette.** Assign roles: base, shadow, highlight, accent, danger, neutral, environment, UI. Shift
  hue as value changes (shadow toward blue or purple, highlight toward yellow), never only lightness.
- **Dithering.** Use it for texture and large gradients, never on a small sprite where it becomes
  noise. One pattern, applied consistently, or none.
- **Tiles.** Build base, transitions, corners and isolated pieces as one family, with padding that
  the atlas tool agrees with.
- **Animation.** Contact, down, passing, up. Keep the ground point fixed; let the body volume change,
  not the baseline.
- **Sheets.** One canvas size, one anchor (usually bottom-centre), frames in reading order.

The full craft detail — ramp construction, dither patterns, frame tables, sheet layout, export
settings and the validation checklist — is in `references/pixel-craft.md` and
`references/validations.md`.

## Raster QA recipes

```bash
python scripts/asset_report.py assets/player-idle.png \
  --expect-size 64x64 --require-alpha --max-colors 48 --json
python scripts/build_preview_sheet.py output/player/*.png \
  --out output/player-preview.png --columns 4 --cell-size 192
```

`asset_report.py` exits 1 when any explicit constraint fails, so it gates a build. `--require-alpha`
also fails an RGBA file whose every pixel is opaque, which is how a baked backdrop shows up. Both
scripts are PEP 723 and need Pillow 10-13 (`scripts/requirements.txt`); run them with `uv run` or
from a virtual environment, not the system Python.

## Quality gates

- **Cohesion:** related assets share palette roles, edge treatment, view, light direction, scale and
  detail density.
- **Gameplay read:** silhouette and state changes stay clear at 1x, in motion, over real backgrounds.
- **Technical fit:** exact size and frame count, usable alpha, stable anchor, correct colour space,
  no clipped content, no baked labels or mockup chrome.
- **Animation:** identity, volume, proportions, costume and baseline do not drift; timing reads in
  engine.
- **Tiles:** required edges tile with no seam; repetition is tolerable; no baked collision cues.
- **3D:** transforms, scale, pivot, normals, UVs, materials, topology, rig, collision, LODs and
  runtime format are checked, not inferred from a render.
- **Rights:** every shipped file has provenance and terms compatible with the project.

Do not call an asset production-ready from a prompt result alone.

## Gotchas

- **Fake transparency.** Models paint a checkerboard or flat backdrop instead of alpha. Remove it
  with a real matte; `--require-alpha` proves it.
- **Halos around cut-outs.** Semi-transparent edges keep the old background colour. Bleed edge colour
  outward, or export premultiplied, and check over a contrasting background.
- **Pseudo pixel art.** Blended in-between colours, off-grid pixels, hundreds of near-duplicates.
  Downscale nearest-neighbour to the true grid, quantize, then check `--max-colors`.
- **Linear filtering or mipmaps on pixel art** blur and shimmer it. Nearest, no mipmaps, integer
  camera scale.
- **Sheets that do not slice.** Generated grids drift by pixels per cell. Re-slice onto a fixed
  canvas with one shared anchor.
- **Character drift between frames or batches.** Edit from the approved seed, never from the last
  output.
- **Texture bleeding at tile and atlas edges.** Pad or extrude 1-2 px, test a 3x3 repeat.
- **Block compression.** BC/ETC2 work in 4x4 blocks; keep textures at multiples of 4 (powers of two
  where mipmaps are needed).
- **Data maps imported as sRGB** shade wrongly. Only colour textures are sRGB.
- **Generated text and logos** invite trademark trouble. Keep text code-native.
- **Licences that do not survive packing.** Record terms in the manifest, not in a filename.
- **Undeclared AI content.** Store submission asks about it; answer from `source.kind`.

## Engine settings note

Filtering is a project setting in Godot 4.7, not an import option: set
`rendering/textures/canvas_textures/default_texture_filter` to Nearest (or `texture_filter` on a
`CanvasItem` subtree), enable `rendering/2d/snap/snap_2d_transforms_to_pixel` when sprites shimmer
while moving, use an integer camera zoom, and generate mipmaps only for non-pixel textures that
shrink a lot. Unity 6.3 LTS: Sprite (2D and UI) type, one Pixels Per Unit, nearest filter, no
mipmaps for pixel art. Web: nearest sampling, integer camera scale, no CSS resizing blur. The
detail is in `references/raster-pipeline.md`; authoring the import files belongs to
`godot-2d-gameplay`.

## Degradation carried forward, not hidden

`create-game-assets` is complete and ships its scripts and assets. `pixel-art-sprites` shipped
`references/patterns.md` and `references/sharp_edges.md` as its two main reference targets, and the
account held neither file — only `validations.md` existed. This skill does not invent that content:
`references/pixel-craft.md` is written from what the source body and `validations.md` actually
contain, and the dead pointers are recorded in `PROVENANCE.md`. A reader who wants the missing
patterns and failure catalogue should treat the two lost files as an open gap, not as detail that
was merged and then dropped.

## References

- `references/art-direction.md` — axes, targets, drift signals.
- `references/raster-pipeline.md` — sprites, strips, tiles, backgrounds, UI, engine import.
- `references/pixel-craft.md` — proportions, ramps, dithering, frames, sheets, export.
- `references/validations.md` — the checklist rules and their severity.
- `references/provenance.md` — rights, records, disclosure.
- `references/three-d-pipeline.md` — concept to runtime mesh.
- `assets/` — `asset-manifest.json` template and `art-direction-brief.md`.
- `scripts/` — `asset_report.py`, `build_preview_sheet.py`, `requirements.txt`.

## Version notes

Last verified: 2026-12-09. Scripts need Python 3.10+ and Pillow 10-13. Import settings target Godot
4.7 and Unity 6.3 LTS.
