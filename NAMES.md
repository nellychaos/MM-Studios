# MM Studios names: players and kit in both games

Nelson's rule (2026-10-21): "Ignore legal names issues, just make them unique, funny and not repetitive."

This list replaces the legal brief (`LEGAL-NAMES.md`, now marked not needed). It covers every named player and every kit brand in Scout Sixes and Scout Smash. Check it with:

```bash
node tools/names-check.js --src ~/scout-games-sixes/sixes
```

The check fails when two names are the same, or when two names share a word. A brand may repeat on its own products (for example a bat and a ball of the same brand). It warns when the same pun stem (bun, hop, warren...) appears in more than two names, and when a listed name is no longer in the game's source files. The Smash opponents and racquets must match `smash/config.js` exactly.

Sixes player names come from the `sixes` branch (worktree `~/scout-games-sixes`): `src/formats.js` (bowlers) and `src/ui/broadcast.js` (fielders). The kit names for both games (racquets, bats, balls) are in `smash/kit3d.js` on `main` (the venue session's kit renames, d83e30e). The Smash opponents are in `smash/config.js` and `core/games.js`.

## Scout Smash

| Name | What | Game | Brand |
|---|---|---|---|
| Tim Henmunch | opponent | Smash | |
| Bjorn Boing | opponent | Smash | |
| Martina Netratilova | opponent | Smash | |
| Novak Jogovic | opponent | Smash | |
| Pete Hopras | opponent | Smash | |
| Steffi Grass | opponent | Smash | |
| Andy Furry | opponent | Smash | |
| Lleyton Chewitt | opponent | Smash | |
| Roger Fluffderer | opponent | Smash | |
| Rafa Nadill | opponent | Smash | |
| Serena Willyams | opponent | Smash | |
| John McBunroe | opponent | Smash | |
| Naomi Oatsaka | opponent | Smash | |
| Cabbagehead Speed MP 100 | racquet | Smash | Cabbagehead |
| Wilsnout Pro Stalk 97 | racquet | Smash | Wilsnout |
| Rabbolat Pure Hare-o 100 | racquet | Smash | Rabbolat |
| Prance Hyper Nibbler 110 | racquet | Smash | Prance |
| SLAZENGRAZER | ball (grass) | Smash | SLAZENGRAZER |
| DUNLOPEAR | ball (hard court) | Smash | DUNLOPEAR |
| PENNE ARRABBIATA | ball (clay) | Smash | PENNE ARRABBIATA |

## Scout Smash tour (PROGRESSION.md)

The tour and its stops, from `smash/progress.js`. Each stop name is a joke about that opponent's line in `smash/config.js`.

| Name | What | Game | Brand |
|---|---|---|---|
| The Jumbo Ears Tour | tour | Smash | |
| The Sandwich Invitational | tour stop | Smash | |
| The Net Post Cup | tour stop | Smash | |
| The Poker Face Trophy | tour stop | Smash | |
| The Wrong Way Round Robin | tour stop | Smash | |
| The Changeover Snack Masters | tour stop | Smash | |
| The Woolly Hat Marathon | tour stop | Smash | |
| The Yawning Grand Prix | tour stop | Smash | |
| The Chompionships | tour final | Smash | |

## Scout Sixes

The player names below are from the `sixes` branch, commit a1387ea ("Sixes: unique, funny names", 2026-10-21). Some fielders keep one name in two positions (slip and first slip never share a field), so each player is listed once.

| Name | What | Game | Brand |
|---|---|---|---|
| Fred Truehutch | bowler | Sixes | |
| Glenn McGrass | bowler | Sixes | |
| Dale Burrow | bowler | Sixes | |
| Muttiah Muralitwitch | bowler | Sixes | |
| Saqlain Mustard | bowler (club off-spin, Intermediate) | Sixes | |
| Ajantha Mendisnack | bowler (mystery spin, Elite) | Sixes | |
| Shoaib Akhtail | bowler (bouncers, Advanced) | Sixes | |
| Monty Parsnipsar | bowler (off-spin at Nether Snuffling) | Sixes | |
| Jack Leachberry | bowler (club off-spin at Nether Snuffling) | Sixes | |
| Malcolm Marshmallow | bowler (express at Bridgetown) | Sixes | |
| Joel Garnip | bowler (swing quick at Bridgetown) | Sixes | |
| Courtney Wallflower | bowler (bouncers at Bridgetown) | Sixes | |
| Richard Hadleek | bowler (swing quick at Wellington) | Sixes | |
| Ewen Chatfennel | bowler (club medium at Wellington) | Sixes | |
| Allan Donaldduck | bowler (express at Cape Town) | Sixes | |
| Shaun Pollencount | bowler (swing quick at Cape Town) | Sixes | |
| Ishant Sharmalade | bowler (swing quick at Dharamsala) | Sixes | |
| Piyush Chawlaflower | bowler (leg-spin at Dharamsala) | Sixes | |
| Jasprit Binkrah | bowler | Sixes | |
| Shane Lawn | bowler | Sixes | |
| Anil Crumble | bowler | Sixes | |
| Wasim Hakram | bowler | Sixes | |
| Jimmy Andersprout | bowler | Sixes | |
| Curtly Ambush | bowler | Sixes | |
| Adam Gillettuce | fielder | Sixes | |
| Mark Waughren | fielder | Sixes | |
| Jonty Lopes | fielder | Sixes | |
| Ricky Pawnting | fielder | Sixes | |
| Kane Woolliamson | fielder | Sixes | |
| Virat Kohlrabi | fielder | Sixes | |
| Ben Strokes | fielder | Sixes | |
| Brian Harea | fielder | Sixes | |
| Mitchell Carrotson | fielder | Sixes | |
| Jacques Kalelis | fielder | Sixes | |
| Rahul Drowsid | fielder | Sixes | |
| Graeme Swun | fielder | Sixes | |
| Steve Smiff | fielder | Sixes | |
| Paul Cottonwood | fielder | Sixes | |
| Alastair Crunch | fielder | Sixes | |
| Ian Bellyrub | fielder | Sixes | |
| AB de Floppiers | fielder | Sixes | |
| Herschelle Gnawbs | fielder | Sixes | |
| Ravi Radisha | fielder | Sixes | |
| Lenny Maxwhisker | fielder | Sixes | |
| Merv Chews | fielder | Sixes | |
| Joe Beetroot | fielder | Sixes | |
| Chris Hayle | fielder | Sixes | |
| MS Downy | fielder | Sixes | |
| Babar Hazel | fielder | Sixes | |
| Kevin Pietersniff | fielder | Sixes | |
| David Warrener | fielder | Sixes | |
| Andrew Flintfluff | fielder | Sixes | |
| Jos Buttail | fielder | Sixes | |
| Kieron Pawllard | fielder | Sixes | |
| Shahid Afurdi | fielder | Sixes | |
| KOOKALAUGHA Kahuna Carrot | bat | Sixes | KOOKALAUGHA |
| GRAY-NUZZLES Scoop Thump | bat | Sixes | GRAY-NUZZLES |
| MRB Big Dig | bat | Sixes | MRB |
| BOOMERANG Turf red | ball (Melbourne) | Sixes | BOOMERANG |
| BOOMERANG white | ball (Kolkata) | Sixes | BOOMERANG |
| BUCKS red | ball (London NW8) | Sixes | BUCKS |
| NETTLES | ball (nets) | Sixes | NETTLES |

## Scout Sixes series (PROGRESSION.md section 7)

The series, its fixtures and its titles, from `sixes/prototype/src/progress.js`.

| Name | What | Game | Brand |
|---|---|---|---|
| The Little Urn Series | series | Sixes | |
| Throwdowns at dawn | fixture (London NW8) | Sixes | |
| First morning | fixture (Nether Snuffling) | Sixes | |
| Turning pitch | fixture (Kolkata) | Sixes | |
| Swing and a prayer | fixture (London NW8) | Sixes | |
| Dust bowl | fixture (Kolkata) | Sixes | |
| The leg-spin riddle | fixture (Melbourne) | Sixes | |
| Chin music | fixture (Bridgetown) | Sixes | |
| The Boxing Day Brawl | fixture, the Super Over final (Melbourne) | Sixes | |
| Machine breaker | title | Sixes | |
| Keeper of the ashtray | title | Sixes | |

## Scout Swing

The courses are in `golf-v3/ui/ui.js` and the holes in `golf-v3/holes.js`; names-check compares this list with them. Swing has no player names (Scout plays alone) and no weekly events yet.

| Name | What | Game | Brand |
|---|---|---|---|
| Longwater | course (autumn parkland) | Swing | |
| Saltmarsh | course (coastal links) | Swing | |
| Heron Pines | course (heathland) | Swing | |
| Lakeside | hole (Longwater, par 3) | Swing | |
| The Gap | hole (Longwater, par 3) | Swing | |
| Dune Wind | hole (Longwater, par 3) | Swing | |
| The Dogleg | hole (Longwater, par 4) | Swing | |
| The Narrows | hole (Longwater, par 4) | Swing | |
| Ridge Line | hole (Longwater, par 4) | Swing | |
| Long Water | hole (Longwater, par 5) | Swing | |
| Creek Bend | hole (Longwater, par 5) | Swing | |
| Home | hole (Longwater, par 5) | Swing | |
| Sea Gate | hole (Saltmarsh, par 4) | Swing | |
| Marram | hole (Saltmarsh, par 3) | Swing | |
| The Spit | hole (Saltmarsh, par 5) | Swing | |
| Lighthouse | hole (Saltmarsh, par 4) | Swing | |
| Tide Pool | hole (Saltmarsh, par 3) | Swing | |
| Long Dunes | hole (Saltmarsh, par 5) | Swing | |
| Kettle | hole (Saltmarsh, par 4) | Swing | |
| Estuary | hole (Saltmarsh, par 4) | Swing | |
| Clubhouse Links | hole (Saltmarsh, par 5) | Swing | |
| First Pines | hole (Heron Pines, par 4) | Swing | |
| Heron Pond | hole (Heron Pines, par 3) | Swing | |
| The Chute | hole (Heron Pines, par 4) | Swing | |
| Heather Bowl | hole (Heron Pines, par 5) | Swing | |
| Old Cedar | hole (Heron Pines, par 3) | Swing | |
| Long Pines | hole (Heron Pines, par 5) | Swing | |
| Sandhills | hole (Heron Pines, par 4) | Swing | |
| Ravine | hole (Heron Pines, par 4) | Swing | |
| Heron Home | hole (Heron Pines, par 5) | Swing | |
| Arvenwald Golf Club | course (alpine valley) | Swing | |
| The Plunge | hole (Arvenwald Golf Club, par 4) | Swing | |
| Scree Shelf | hole (Arvenwald Golf Club, par 3) | Swing | |
| Split Decision | hole (Arvenwald Golf Club, par 5) | Swing | |
| Tarn It | hole (Arvenwald Golf Club, par 4) | Swing | |
| Mind the Gorge | hole (Arvenwald Golf Club, par 3) | Swing | |
| Hogback | hole (Arvenwald Golf Club, par 5) | Swing | |
| Cowbell Crest | hole (Arvenwald Golf Club, par 4) | Swing | |
| Ledge End | hole (Arvenwald Golf Club, par 3) | Swing | |
| Alp and Away | hole (Arvenwald Golf Club, par 5) | Swing | |
| The Strand | hole (Saltmarsh v2, par 4) | Swing | |
| Thimble | hole (Saltmarsh v2, par 3) | Swing | |
| Smugglers Cove | hole (Saltmarsh v2, par 5) | Swing | |
| Kestrel | hole (Saltmarsh v2, par 4) | Swing | |
| Punchbowl | hole (Saltmarsh v2, par 4) | Swing | |
| Headland | hole (Saltmarsh v2, par 3) | Swing | |
| Raised Beach | hole (Saltmarsh v2, par 5) | Swing | |
| Shoreline | hole (Saltmarsh v2, par 4) | Swing | |
| Burnside | hole (Saltmarsh v2, par 4) | Swing | |
| Lone Oak | hole (Longwater v2, par 4) | Swing | |
| Brookside | hole (Longwater v2, par 5) | Swing | |
| Sentinels | hole (Longwater v2, par 3) | Swing | |
| The Mere | hole (Longwater v2, par 4) | Swing | |
| Quarry | hole (Longwater v2, par 4) | Swing | |
| The Island | hole (Longwater v2, par 3) | Swing | |
| Towpath | hole (Longwater v2, par 5) | Swing | |
| Beechwood | hole (Longwater v2, par 4) | Swing | |
| Lime Avenue | hole (Longwater v2, par 4) | Swing | |
| Glen | hole (Heron Pines v2, par 4) | Swing | |
| Crown | hole (Heron Pines v2, par 3) | Swing | |
| Switchback | hole (Heron Pines v2, par 5) | Swing | |
| Fir Corner | hole (Heron Pines v2, par 4) | Swing | |
| Ghyll | hole (Heron Pines v2, par 4) | Swing | |
| Sand Scar | hole (Heron Pines v2, par 3) | Swing | |
| Sahara | hole (Heron Pines v2, par 5) | Swing | |
| Esker | hole (Heron Pines v2, par 4) | Swing | |
| The Notch | hole (Heron Pines v2, par 5) | Swing | |
| Glacier | hole (Arvenwald Golf Club v2, par 4) | Swing | |
| Granite Knoll | hole (Arvenwald Golf Club v2, par 3; my2v3 from 2026-11-23) | Swing | |
| The Tor | hole (Arvenwald Golf Club v2, par 3; my2v2, retired 2026-11-23) | Swing | |
| Ramparts | hole (Arvenwald Golf Club v2, par 5) | Swing | |
| Moraine | hole (Arvenwald Golf Club v2, par 4) | Swing | |
| The Falls | hole (Arvenwald Golf Club v2, par 3) | Swing | |
| The Vale | hole (Arvenwald Golf Club v2, par 4) | Swing | |
| Hillside | hole (Arvenwald Golf Club v2, par 4) | Swing | |
| Pulpit | hole (Arvenwald Golf Club v2, par 3) | Swing | |
| Couloir | hole (Arvenwald Golf Club v2, par 5) | Swing | |
| Augusta National · Back 9 | course (Georgia parkland, back nine; the course name is Augusta National) | Swing | |
| Camellia | hole (Augusta National, par 4) | Swing | |
| White Dogwood | hole (Augusta National, par 4) | Swing | |
| Golden Bell | hole (Augusta National, par 3) | Swing | |
| Azalea | hole (Augusta National, par 5) | Swing | |
| Chinese Fir | hole (Augusta National, par 4) | Swing | |
| Firethorn | hole (Augusta National, par 5) | Swing | |
| Redbud | hole (Augusta National, par 3) | Swing | |
| Nandina | hole (Augusta National, par 4) | Swing | |
| Holly | hole (Augusta National, par 4) | Swing | |
| The Lakes · Back 9 | course (Sydney wetlands, back nine; the course name is The Lakes) | Swing | |
| Paperbark | hole (The Lakes, par 4) | Swing | |
| Botany Lake | hole (The Lakes, par 5) | Swing | |
| Sandbelt Run | hole (The Lakes, par 4) | Swing | |
| Banksia Pocket | hole (The Lakes, par 4) | Swing | |
| Lakeshore | hole (The Lakes, par 5) | Swing | |
| Reed Carry | hole (The Lakes, par 3) | Swing | |
| Southerly | hole (The Lakes, par 4) | Swing | |
| Double Crossing | hole (The Lakes, par 5) | Swing | |
| Kingfisher | hole (The Lakes, par 3) | Swing | |
| Augusta National · Front 9 | course (Georgia parkland, front nine; the course name is Augusta National) | Swing | |
| Tea Olive | hole (Augusta National front nine, par 4) | Swing | |
| Pink Dogwood | hole (Augusta National front nine, par 5) | Swing | |
| Flowering Peach | hole (Augusta National front nine, par 4) | Swing | |
| Flowering Crab Apple | hole (Augusta National front nine, par 3) | Swing | |
| Magnolia | hole (Augusta National front nine, par 4) | Swing | |
| Juniper | hole (Augusta National front nine, par 3) | Swing | |
| Pampas | hole (Augusta National front nine, par 4) | Swing | |
| Yellow Jasmine | hole (Augusta National front nine, par 5) | Swing | |
| Carolina Cherry | hole (Augusta National front nine, par 4) | Swing | |
| The Lakes · Front 9 | course (Sydney sandbelt, front nine; the course name is The Lakes) | Swing | |
| Millpond | hole (The Lakes front nine, par 4) | Swing | |
| Kikuyu | hole (The Lakes front nine, par 4) | Swing | |
| Wattle | hole (The Lakes front nine, par 4) | Swing | |
| Grevillea | hole (The Lakes front nine, par 4) | Swing | |
| Bottlebrush | hole (The Lakes front nine, par 4) | Swing | |
| Saltbush | hole (The Lakes front nine, par 4) | Swing | |
| Sandstone | hole (The Lakes front nine, par 3) | Swing | |
| Serpentine | hole (The Lakes front nine, par 5) | Swing | |
| Flight Path | hole (The Lakes front nine, par 3) | Swing | |
| Pebble Beach · Front 9 | course (Monterey Peninsula, front nine; the course name is Pebble Beach Golf Links) | Swing | |
| Del Monte | hole (Pebble Beach front nine, par 4) | Swing | |
| Barranca | hole (Pebble Beach front nine, par 5) | Swing | |
| Ocean Glimpse | hole (Pebble Beach front nine, par 4) | Swing | |
| Stillwater | hole (Pebble Beach front nine, par 4) | Swing | |
| Bluff | hole (Pebble Beach front nine, par 3) | Swing | |
| Arrowhead Point | hole (Pebble Beach front nine, par 5) | Swing | |
| Pacific Drop | hole (Pebble Beach front nine, par 3) | Swing | |
| Chasm | hole (Pebble Beach front nine, par 4) | Swing | |
| Carmel | hole (Pebble Beach front nine, par 4) | Swing | |
| Pebble Beach · Back 9 | course (Carmel Bay, back nine; the course name is Pebble Beach Golf Links) | Swing | |
| Surfline | hole (Pebble Beach back nine, par 4) | Swing | |
| Inland | hole (Pebble Beach back nine, par 4) | Swing | |
| Shallows | hole (Pebble Beach back nine, par 3) | Swing | |
| Sidehill | hole (Pebble Beach back nine, par 4) | Swing | |
| Uphill Haul | hole (Pebble Beach back nine, par 5) | Swing | |
| Monterey | hole (Pebble Beach back nine, par 4) | Swing | |
| Arroyo | hole (Pebble Beach back nine, par 4) | Swing | |
| Hourglass | hole (Pebble Beach back nine, par 3) | Swing | |
| Seawall | hole (Pebble Beach back nine, par 5) | Swing | |

### Club brand marks

The mark on each Swing club set (the back badge, the sole, the putter), in `golf-v3/clubs3d.js` `BRAND`. The game column says "Swing clubs", so the course and hole match above stays exact.

| Name | What | Game | Brand |
|---|---|---|---|
| PLINK | club brand mark (Starter set) | Swing clubs | Ping |
| TWITCHUNO | club brand mark (Tour Blade set) | Swing clubs | Mizuno |
| LOPMA | club brand mark (Gold Forged set) | Swing clubs | Honma |

## Weekly events and planned opponents (DEPTH.md)

The weekly events are in `core/games.js` (events). The planned bowlers are in `sixes/prototype/src/progress.js` (PLANNED): their art and their config come later. The five planned Smash opponents are built (branch `smash-cast`, 2026-10-29) and listed with the Smash opponents above.

| Name | What | Game | Brand |
|---|---|---|---|
| The Pretzel Night Session | weekly event | Smash | |
| The Flatpack Indoor Classic | weekly event | Smash | |
| The Lawnmower Shootout | weekly event | Smash | |
| The Croissant Crawl | weekly event | Smash | |
| The Heatwave Hustle | weekly event | Smash | |
| The Rain Delay Rumble | weekly event | Smash | |
| The Yacht Rock Grind | weekly event (Monte Carlo, from 2026-12-14) | Smash | |
| The Bento Box Open | weekly event (Tokyo, from 2026-12-14) | Smash | |
| Riviera blue | colours (Yacht Rock Grind reward) | Smash | |
| Hanami regular | title (Bento Box Open reward) | Smash | |
| The Vicarage Tea Interval | weekly event | Sixes | |
| The Calypso Slogfest | weekly event | Sixes | |
| The Monsoon Mayhem | weekly event | Sixes | |
| The Pavilion Picnic | weekly event | Sixes | |
| The Barbecue Bash | weekly event | Sixes | |
| The Floodlit Frenzy | weekly event | Sixes | |
| The Gale Force Gully | weekly event (Wellington, from 2026-12-14) | Sixes | |
| The Tablecloth Tussle | weekly event (Cape Town, from 2026-12-14) | Sixes | |
| The High Altitude Hoick | weekly event (Dharamsala, from 2026-12-14) | Sixes | |
| Weathervane | title (Gale Force Gully reward) | Sixes | |
| Cape slate | colours (Tablecloth Tussle reward) | Sixes | |
| Thin air specialist | title (High Altitude Hoick reward) | Sixes | |
| The Grey Sky Graft | weekly event (from 2026-12-14) | Sixes | |
| The Sightscreen Sprint | weekly event (from 2026-12-14) | Sixes | |
| The Googly Garden Party | weekly event (from 2026-12-14) | Sixes | |
| Pat Cummquat | bowler (swingbowler, Advanced) | Sixes | |
| Kagiso Rhubarba | bowler (tearaway, Elite) | Sixes | |
| Rashid Kale | bowler (wristspin, Elite) | Sixes | |

## What the check finds (2026-10-21, after the renames)

`node tools/names-check.js --src ~/scout-games-sixes/sixes` passes: 61 names, no two the same, no shared word, no pun stem in more than two names, and every name is in the game files.

The renames that cleared the earlier problems:

| Before | After | Why |
|---|---|---|
| Dusty Warren (Smash) | Dusty Moonballer | "Warren" was shared with Sixes |
| Dusty Moonballer (Smash) | Tim Henmunch | Nelson's pick (2026-10-22): the legend must be clear at once |
| Martina Navrabbitova (Smash) | Martina Netratilova | Nelson's pick (2026-10-22): a net joke for a serve-and-volley player; "rabbit" was a used stem |
| Michael Chomp (Smash) | Novak Jogovic | Nelson's pick (2026-10-22): the victory jog |
| Bunny Borg (Smash) | Bjorn Boing | the "bun" pun was in 13 names |
| PENNY BUN (Smash clay ball) | PENNE ARRABBIATA | the "bun" pun |
| Shane Warren (Sixes, bowler and fielder) | Shane Lawn (bowler), Merv Chews (fielder) | one name in two roles |
| Glenn Maxwhisker (Sixes) | Lenny Maxwhisker | "Glenn" was shared with Glenn McGrass |
| MRB Burrow Force (Sixes bat) | MRB Big Dig | "Burrow" was shared with Dale Burrow |
| Hopaburra, Grey-Nibbles, BG (Sixes kit) | KOOKALAUGHA, GRAY-NUZZLES, BOOMERANG, BUCKS, NETTLES | the "hop" pun and a shared brand word |
| 15 Sixes "bun" and "hop" players | for example Fred Truehutch, Jasprit Binkrah, Virat Kohlrabi, Jonty Lopes | the "bun" and "hop" puns |

The Sixes names are committed on the `sixes` branch (a1387ea) and reach `main` when that branch merges. When any name changes, update its row here and run the check.
