# Asset licences

## Textures
- **Grass001** (ambientCG, files `grass_hi_*.jpg`): **CC0 1.0** — https://ambientcg.com/view?id=Grass001
- Procedural pitch wear/cracks (`pitch_*.png`), concrete, seats, ad bases, stripe overlays: original to Scout Sixes.

## Fonts
- Inter (Fontsource / rsms): **OFL** — https://github.com/rsms/inter
- Libre Caslon Text (Fontsource / Impallari Type): **OFL** — fallback for Feature Deck Condensed (commercial; not embedded)

No real stadium names, logos, or trademarks. Advertising boards are fictional Scout Sixes themed only (no gambling, odds, or betting language).

## Audio samples (`assets/audio/`)
Kenney Impact Sounds + Interface Sounds (CC0). Curated subset for Scout Sixes dynamic audio. Full packs are not shipped.

## UI marks (`assets/ui/`)
- `scout-mark*.png`: derived from the official Scout silhouette (`art/refs/scout-official-silhouette.png`): brand asset, used with affiliation.
- `mm-ears*.png`: MM Studios rabbit-ear mark, used for the publisher credit (loading screen, Settings > About): brand asset.

## Fonts added for UI v2 (art/ui stream, 16 Oct 2026)
- Instrument Serif 400 / 400 italic (Google Fonts, Rodrigo Fuenzalida & Jordan Egstad): **OFL**. Stand-in for Feature Deck Condensed (licence approved; drop `FeatureDeckCondensed-*.woff2` into `fonts/` and the `--display` stack in `ui.css` picks it up first).
- Barlow Condensed 600 / 800 / 800 italic (Jeremy Tribby): **OFL**. Scorebug and numerals, tabular figures.
- Logo SVGs in `ui/logo/` are outlined from these fonts plus the official Scout silhouette path (unaltered); generator `art/logo/make_logo.py`.
