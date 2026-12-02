# Scout Swing: collectibles (the Locker)

Cosmetic items earned by playing (Nelson 2026-12-02). Looks only: nothing reaches the sim, the rules, the stroke log or the server
replay, so a ranked Daily plays the same whatever is equipped. The club **sets** (sim.js SETS, the Bag, REWARDS.md) stay the
earned equipment that changes play; a club **finish** only tints the set's own model.

- `collectibles.js`: the catalog, the unlock counters, storage (`localStorage ss.col.v1`), the procedural models (no downloads),
  `sync()` (every frame from game.js: the hat on Scout's head bone, the finish on his club, the ball's cover, the tracer and putt line
  colours) and the one shared studio renderer for the Locker turntable, its tiles and the unlock card.
- `ui/locker.js`: the Locker (title button, top right), the "New collectible unlocked!" card, and the hooks after `SSUI.holeOut` /
  `SSUI.end` that count the round's events. `?locker=1` (or `?locker=<item id>`) opens it on load; `?unlock=all` owns everything.
- `world.js` tracer: `fx.tint(core, edge, widthScale)`.

| Kind | Items (starter in bold) | Earned by |
|---|---|---|
| Balls | **Tour White**, Gold Pro, Azalea Pink, Links Emerald, Sunset Neon, Magma Core | a round under par; a round at Augusta; a round at Saltmarsh; 3 Daily rounds; an eagle |
| Clubs | **Classic Steel**, Tour Blackout, Augusta Gold, Sydney Cobalt, Vintage Persimmon | 5 rounds; a birdie at Augusta; 5 one-putts; a round at Heron Pines |
| Hats | **No Hat**, **Classic Cap**, Bucket Hat, Green Visor, Aussie Akubra, Crown | a birdie; Amen Corner (Augusta 11-13); a round at The Lakes; 3 rounds under par |
| Trails | **Crisp White**, Golden Ribbon, Azalea Petals, Coastal Mist, Ember | 3 holes in a row at par or better; Augusta Back 9; Arvenwald; 10 rounds |

Budget: the hat is one vertex-coloured mesh (one draw call, no shadow); the ball cover is a 256x128 canvas texture on the same unlit
material; the finish is a tinted clone of the club material (same shader program). The Locker's loop runs only while it is open.
