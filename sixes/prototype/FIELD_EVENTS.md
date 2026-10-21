# Fielder animation / behaviour events (audio hooks)

The fielder director (src/fielders.js) emits deterministic events the audio layer can hook.
**Do not invent timestamps in audio** — use these.

## How to listen
```js
window.addEventListener('scout-fielder', e => {
  const { type, t, fielder, name, x, y } = e.detail;
  // type: walkIn | set | ballHit | chaseCall | diveStart | diveLand | slideStart | sweep | getUp | crowHop | catch | gloveTake | nearMiss | throw | throwArrive | celebrate | groan
  // t: seconds from ball start (S.tick/hz, then plan.finishTick/hz + post), deterministic for a given seed+inputs
  // fielder: index into C.fielders (-1 = general, -2 = bowler's end), name: position label
});
// or poll window.__FIELD_EVENTS (array of {type,t,fielder,name,done})
```

## Event catalogue (rabbit-like shouts / noises — muted cricket fielding, not human words)
| type | when | suggested sound colour |
|------|------|------------------------|
| walkIn | ~12% of run-up | soft footfalls, quiet "come in" chirp (rings only) |
| set | ~90% of run-up | hush / ready crouch settle |
| ballHit | contact tick | bat crack is batter-side; fielders may yelp on a skier |
| chaseCall | reaction delay after hit (keeper/fielder react) | short rabbit chirp "mine" / "yours" (non-verbal) |
| diveStart | finish − dive.lead | effort grunt, grass scrape wind-up |
| diveLand | finish tick | thump + grass slide; ear spring impulse |
| slideStart | finish − slide.lead | turf skid |
| sweep | mid-slide gather (slideStop) | ball soft take + short scrape |
| getUp | after dive/slide ground phase | push-up rustle, breath |
| crowHop | hop step before throw cock | light foot plant + effort |
| catch | finish when kind is catch/diveCatch/keeper | soft glove thok + muffled cheer chirp |
| gloveTake | keeper soft-hands take | leather glove thok |
| nearMiss | finish on slideMiss, or wide dive | frustrated squeak |
| throw | release of throw after gather/crow-hop | effort + ball release whoosh |
| throwArrive | ball reaches keeper/bowler's end | glove take |
| celebrate | ~0.55s after a catch | hop + happy ear-flick chirps |
| groan | six (collective) or slideMiss actor (~+1.5s) | soft collective / personal groan |

All times are fixed given the seed + input log (planBall replays the sim ahead once at contact). The audio worker owns the samples; this layer only fires the hooks.
