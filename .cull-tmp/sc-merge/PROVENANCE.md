# Provenance: sprite-craft-v0

Merged from two account skills on 2026-12-09. Both sources are archived byte-exact in
`Projects/Dead Skills/` with manifests, and their account descriptions are recorded in
`Projects/Dead Skills/descriptions.json`.

| source | upstream | licence | carried as |
|---|---|---|---|
| `create-game-assets` | gamedev-skills/awesome-gamedev-agent-skills (skills/disciplines/create-game-assets) | Apache-2.0 | `SKILL.md` workflow, gates and gotchas; `references/art-direction.md`, `references/raster-pipeline.md`, `references/three-d-pipeline.md`, `references/provenance.md`; `scripts/asset_report.py`, `scripts/build_preview_sheet.py`, `scripts/requirements.txt`; `assets/asset-manifest.json`, `assets/art-direction-brief.md` |
| `pixel-art-sprites` | omer-metin/skills-for-antigravity (skills/pixel-art-sprites) | MIT | five rules and craft detail in `SKILL.md` and `references/pixel-craft.md`; `references/validations.md` verbatim |

## Fidelity

- Every file of `create-game-assets` is carried verbatim. Nothing was rewritten.
- `pixel-art-sprites` had three reference targets. `references/validations.md` existed and is
  carried verbatim. `references/patterns.md` and `references/sharp_edges.md` were named by the
  source body but absent from the account, so they were absent from the archive too. That is a
  pre-existing gap in the source, not a loss in the merge.
- The craft rules that survive are the ones the source body actually states: 1x readability, hard
  edges over anti-aliasing, fewer colours, fewer frames, integer scale, PNG, consistent frames,
  explicit timing and loop behaviour, durable shadows, palette roles and hue-shifted ramps.

## Coverage

59 atomic facts from both sources were checked against this skill; see
`Skill Lab/coverage/sprite-craft-v0-coverage.json` and `Skill Lab/REPORT-sprite-craft.md`.
