# Venue texture sources (licence-clean)

All assets below are **CC0** (public domain dedication) unless noted. No real venue names, crests, or sponsor marks appear in-game.

## ambientCG (https://ambientcg.com) — CC0 1.0
| File in repo | Source asset | Maps used |
|---|---|---|
| `grass_hi_diff.jpg` / `grass_hi_nor.jpg` / `grass_hi_rough.jpg` | Grass001 (existing pack) | Color, Normal, Roughness |
| `concrete_diff.png` | prior concrete pack | Color |
| `concrete_hi_diff.jpg` / `concrete_hi_rough.jpg` | **Concrete034** 1K-JPG | Color, Roughness |
| `brick_diff.jpg` / `brick_rough.jpg` / `brick_ao.jpg` | **Bricks059** 1K-JPG | Color, Roughness, AO |
| `roof_diff.jpg` / `roof_rough.jpg` | **RoofingTiles003** 1K-JPG | Color, Roughness |
| `wood_diff.jpg` / `wood_ao.jpg` | **WoodSiding007** 1K-JPG | Color, AO |
| `facade_diff.jpg` | **Facade001** 1K-JPG | Color |
| (optional metal) | DiamondPlate006C | Color, Roughness |

Downloaded via `https://ambientcg.com/get?file=<AssetId>_1K-JPG.zip` on 16 Oct 2026. Resized with Pillow (≤1024², JPEG q≈82).

## Poly Haven (https://polyhaven.com) — CC0
| File in repo | HDRI | Notes |
|---|---|---|
| `sky_overcast.jpg` | kloppenheim_06 tonemapped JPG | London NW8 overcast dome |
| `sky_dusk.jpg` | venice_sunset tonemapped JPG | Kolkata dusk / T20 lights mood |
| `sky_clear.jpg` | syferfontein_1d_clear tonemapped JPG | Melbourne Boxing Day bowl |

URLs: `https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped JPG/<name>.jpg` — resized to 2048×1024.

## In-house (MM Studios / Scout Sixes)
| File | Notes |
|---|---|
| `pitch_dustbowl.png`, `pitch_shire.png`, `pitch_bowl.png`, `pitch_nor.png` | Procedural / painted pitch wear — original |
| `seats.png`, `ad_base.png` | Original seat/ad base maps |
| Crowd atlas | Procedural rabbit/spectator cards generated at runtime in `src/venues/crowd.js` (no third-party photos) |
| Scoreboard / ad canvases | Runtime canvas textures — house copy only |

## Not used
- No team crests, ground logos, or real sponsor artwork
- No gambling / odds imagery

## Runtime pack
All of the above (resized JPEG) are embedded in `assets/textures.js` as `window.SCOUT_TEX` data-URIs so `file://` play on Nelson's Mac works without WebGL cross-origin file fetches. Regenerated 16 Oct 2026 (v3).
