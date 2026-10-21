# Hero match ball (bowler select): reference notes

Implementation: `src/ball_hero.js` (mounted by `src/ui/menu.js` on the Bowling screen). Preview sheet: `ball_hero.html`. Screenshots: `shots/ball_hero/`.

## Real balls (reference only; no real marks are reproduced)
| | Dukes (England) | SG Test (India) | Kookaburra Turf (Australia) |
|---|---|---|---|
| Seam | 6 rows, all hand-stitched; proud, stays up | 6 rows, all hand-stitched, thicker thread, rows closer together; most upright seam | 2 inner rows hand-stitched (hold the cups), 4 outer rows machine-stitched; low, flat |
| Leather / finish | Alum-tanned English hide, greased, darker red, holds shine | Alum-tanned, loses shine fairly quickly | Harder Australian hide, lacquer coat (glossy) that wears off in ~20 overs |
| Construction | Four quarters → two cups (quarter seam, flush/"invisible") + primary seam | same | same |
| Print | Gold-foil crest + maker name, model, weight on one hemisphere | Gold-foil "SG Test" style stamp | Gold-foil bird crest, "Turf", origin, 156g |
| White / pink | — | — | White ball for T20/ODI (dark thread); pink balls for day-night use black thread and extra lacquer |

## Parody marks used (consistent with `src/bats.js`)
- **HOPABURRA · TURF** (Kookaburra-style): leaping rabbit in an oval, 1 hand row + 2 low machine rows per side, high clearcoat. MCG (red), Nets (red), T20 Kolkata (white, black print).
- **BUCKS · SPECIAL TEST** (Dukes-style): carrot crown over a shield, 3 proud hand rows per side, deep maroon, softer greased sheen. Lord's.
- **BG · TEST · BURROW GREENLANDS** (SG-style): eared shield, 3 tight, tallest hand rows per side, satin finish. Eden Gardens Tests (if a Test format is set there; currently T20 so the white ball shows).
- Pink day-night variant supported when a format sets `dayNight: true` (none do yet).

Technique: equirect canvas maps (albedo, height → normal map, roughness/metalness with foil areas metallic), small displacement so the seam lifts the silhouette, faint quarter seam on each hemisphere offset 90°, leather grain, foil flecking and light scuffs, MeshPhysicalMaterial clearcoat + RoomEnvironment PMREM reflections, warm key + cool rim light.

Perf: one 150px canvas, DPR capped 1.5 on mobile, 1024 maps + 160×80 sphere on mobile, rAF only while on-screen (IntersectionObserver + page visibility), same canvas reused across re-renders of the screen, full dispose + forceContextLoss when leaving it. Nothing runs during gameplay.

## Sources
- Times of India, "The cricket ball comparison: SG vs Kookaburra vs Dukes explained": https://timesofindia.indiatimes.com/sports/cricket/india-tour-of-england/the-cricket-ball-comparison-sg-vs-kookaburra-vs-dukes-explained/articleshow/80848209.cms
- SportsAdda, "Dukes vs Kookaburra vs SG": https://www.sportsadda.asia/cricket/features/what-dukes-kookaburra-sg-ball-swing-seam-difference/
- Indian Express, "Three of a kind: the different balls used in Test cricket": https://indianexpress.com/article/explained/three-of-a-kind-different-balls-used-in-test-cricket-5625340/
- Sportskeeda, "Dukes, Kookaburra, SG: the 3 types of pink balls": https://www.sportskeeda.com/cricket/dukes-kookaburra-sg-3-types-of-pink-balls-in-cricket
- Wisden blog, "Stitch trials" (quarters/cups construction, lacquer vs grease): https://wisdenblog.wordpress.com/2024/09/05/stitch-trials/
