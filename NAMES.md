# MM Studios names: players and kit in both games

Nelson's rule (2026-10-21): "Ignore legal names issues, just make them unique, funny and not repetitive."

This list replaces the legal brief (`LEGAL-NAMES.md`, now marked not needed). It covers every named player and every kit brand in Scout Sixes and Scout Smash. Check it with:

```bash
node tools/names-check.js --src ~/scout-games-sixes/sixes
```

The check fails when two names are the same, or when two names share a word. A brand may repeat on its own products (for example a bat and a ball of the same brand). It warns when the same pun stem (bun, hop, warren...) appears in more than two names, and when a listed name is no longer in the game's source files. The Smash opponents and racquets must match `smash/config.js` exactly.

Sixes names come from the `sixes` branch (worktree `~/scout-games-sixes`): `src/formats.js` (bowlers), `src/ui/broadcast.js` (fielders), `config.js` and `src/bats.js` (bats), `src/ball_hero_sheet.js` (balls). The Smash ball names are the renames the venue session is making now.

## Scout Smash

| Name | What | Game | Brand |
|---|---|---|---|
| Dusty Moonballer | opponent | Smash | |
| Bjorn Boing | opponent | Smash | |
| Martina Navrabbitova | opponent | Smash | |
| Michael Chomp | opponent | Smash | |
| Pete Hopras | opponent | Smash | |
| Steffi Grass | opponent | Smash | |
| Cabbagehead Speed MP 100 | racquet | Smash | Cabbagehead |
| Wilsnout Pro Stalk 97 | racquet | Smash | Wilsnout |
| Rabbolat Pure Hare-o 100 | racquet | Smash | Rabbolat |
| Prance Hyper Nibbler 110 | racquet | Smash | Prance |
| SLAZENGRAZER | ball (rename pending) | Smash | SLAZENGRAZER |
| DUNLOPEAR | ball (rename pending) | Smash | DUNLOPEAR |
| PENNY BUN | ball (rename pending) | Smash | PENNY BUN |

## Scout Sixes

| Name | What | Game | Brand |
|---|---|---|---|
| Fred Truebun | bowler | Sixes | |
| Glenn McGrass | bowler | Sixes | |
| Dale Burrow | bowler | Sixes | |
| Muttiah Muralibunny | bowler | Sixes | |
| Jasprit Bunrah | bowler | Sixes | |
| Shane Warren | bowler | Sixes | |
| Anil Bunble | bowler | Sixes | |
| Wasim Hakram | bowler | Sixes | |
| Jimmy Hopperson | bowler | Sixes | |
| Curtly Ambrabbit | bowler | Sixes | |
| Adam Gilchrabbit | fielder | Sixes | |
| Mark Waughren | fielder | Sixes | |
| Jonty Hopes | fielder | Sixes | |
| Ricky Pawnting | fielder | Sixes | |
| Kane Bunliamson | fielder | Sixes | |
| Virat Bunli | fielder | Sixes | |
| Ben Strokes | fielder | Sixes | |
| Brian Harea | fielder | Sixes | |
| Mitchell Carrotson | fielder | Sixes | |
| Jacques Kallhop | fielder | Sixes | |
| Rahul Dravidbun | fielder | Sixes | |
| Graeme Swun | fielder | Sixes | |
| Steve Smiff | fielder | Sixes | |
| Paul Collingwarren | fielder | Sixes | |
| Alastair Cookbun | fielder | Sixes | |
| Ian Bellbunny | fielder | Sixes | |
| AB de Hoppiers | fielder | Sixes | |
| Herschelle Gibunny | fielder | Sixes | |
| Ravi Jadhopa | fielder | Sixes | |
| Glenn Maxwhisker | fielder | Sixes | |
| Shane Warren | fielder (short fine leg) | Sixes | |
| Joe Rootcarrot | fielder | Sixes | |
| Chris Hayle | fielder | Sixes | |
| MS Dhonibun | fielder | Sixes | |
| Babar Hazel | fielder | Sixes | |
| Kevin Pietersniff | fielder | Sixes | |
| David Warrener | fielder | Sixes | |
| Andrew Flintfluff | fielder | Sixes | |
| Jos Buttail | fielder | Sixes | |
| Kieron Pawllard | fielder | Sixes | |
| Shahid Afurdi | fielder | Sixes | |
| Hopaburra Kahuna Carrot | bat | Sixes | Hopaburra |
| Grey-Nibbles Scoop Hop | bat | Sixes | Grey-Nibbles |
| MRB Burrow Force | bat | Sixes | MRB |
| Bucks red | ball | Sixes | Bucks |
| BG red | ball | Sixes | BG |
| Hopaburra Turf red | ball | Sixes | Hopaburra |

## What the check finds (2026-10-21)

**To fix** (two names the same, or a shared word):

1. **Shane Warren** is both a bowler (leg-spin) and a fielder (short fine leg).
2. **Warren** is in Dusty Warren (Smash) and Shane Warren (Sixes).
3. **Glenn** is in Glenn McGrass and Glenn Maxwhisker.
4. **Burrow** is in Dale Burrow (bowler) and MRB Burrow Force (bat).

**Repetitive** (the same pun in more than two names):

- **bun**: 13 names (Bunny Borg, Fred Truebun, Muttiah Muralibunny, Jasprit Bunrah, Anil Bunble, Kane Bunliamson, Virat Bunli, Rahul Dravidbun, Alastair Cookbun, Ian Bellbunny, Herschelle Gibunny, MS Dhonibun, PENNY BUN).
- **hop**: 9 names (Pete Hopras, Jimmy Hopperson, Jonty Hopes, Jacques Kallhop, AB de Hoppiers, Ravi Jadhopa, Grey-Nibbles Scoop Hop, and the Hopaburra bat and ball).
- **warren**: 4 names (Dusty Warren, Shane Warren, Paul Collingwarren, David Warrener).
- **rabbit**: 3 names (Martina Navrabbitova, Adam Gilchrabbit, Curtly Ambrabbit).
- **carrot**: 3 names (Hopaburra Kahuna Carrot, Joe Rootcarrot, Mitchell Carrotson).

The Smash names are the cleaner set: of its 13, only Bunny Borg, Pete Hopras, Dusty Warren and PENNY BUN share a pun with Sixes. Most repeats are inside Sixes, where 31 fielder and bowler names lean on the same few jokes.

The Sixes rebuild is paused, so these are for the Sixes session (and the Smash session for Dusty Warren and PENNY BUN) when the work starts again. After each rename, update this list and run the check.
