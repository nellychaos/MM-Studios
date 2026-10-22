# Scout Sixes — dynamic audio

Physics-driven Web Audio layer (`src/audio.js` → `assets/audio.bundle.js`).  
Sounds are shaped by contact metrics from `S.debug`, not by named shot one-shots.

## Toggle

| Control | How |
|--------|-----|
| Quiet / mute | Settings → Sound → Off, or `?mute=1`, or `localStorage ss_sound=0` |
| Master / SFX / Crowd / Calls | Settings sliders (stored as `ss_vol_master`, `ss_vol_sfx`, `ss_vol_crowd`, `ss_vol_calls`) |
| Debug HUD | `?audiodebug=1` (or `?audio=debug`) — live contact → kind mapping |
| Resume | First pointer/key gesture unlocks `AudioContext` (mobile-safe) |

## Contact → sound mapping

| Kind | Triggers (from `S.debug` / swing) | Layers |
|------|-----------------------------------|--------|
| `nick_thin` / `nick_thick` | `contact=EDGE`; thin if `\|e\|>0.85` | High noise transient + scrape; light generic sample; crowd **gasp**; ducks calls ~120ms |
| `sweet` | `sweet>0.8`, `\|e\|<0.35`, `\|timingErrMs\|<40` | Bright wood-heavy crack + short room reflection; optional ear-flick sparkle; polite/cheer by exit speed |
| `solid` | Mid-face clean contact | wood-medium body; brightness ∝ exit + batSpeedF; loft adds airy shelf |
| `mistimed` | Low sweet, big timing error, or toe/heel/`\|e\|` off-centre | Muffled wood-light + soft thud; polite crowd |
| `dead` | Swing `speed<0.15` (defence) | Soft thock, almost no room |
| `miss` | `contact` starts with `miss` | Faint whoosh only |

Continuous modulators on every hit:

- **Relative / exit speed** → pitch & gain  
- **Sweet-spot distance** (toe/heel via `c`, line via `e`) → dullness / scrape  
- **`batSpeedF`** (timing gaussian) → attack & brightness  
- **`timingErrMs`** → slight pitch skew; large \|err\| softens  
- **Loft / `launchDeg`** → airier high shelf  

## Ambient & results

| Event | Sound |
|-------|-------|
| Run-up | Grass footfalls; tempo rises into release |
| Pitch bounce | Soft leather thud ∝ `\|vz\|` |
| FOUR | Rope thump + cheer |
| SIX | Deeper thump + roar |
| BOWLED | Wood clatter + bail ping + groan |
| CAUGHT | Glove punch + catcher rabbit whoop + cheer |
| Crowd bed | Procedural band-passed murmur; ducked under bat impacts |

## Fielder calls (muted rabbit)

Short chirps/grunts/whoops — **not** intelligible English. Sparse, spatial (quieter when far), ducked under the bat crack.

| Call energy | When |
|-------------|------|
| `mine` | After a hit, nearest chaser (~180ms delay); pickup start |
| `effort` | Dive / slide action start |
| `catch` | Catch / keeper / diveCatch; also edge-chase cue |
| `throw` | Visual throw release on actor |
| `backup` | Support fielder sprinting (once per ball, low probability) |
| `near` | `slideMiss` near-miss |

Anti-spam: ≥700ms between calls; skipped while contact duck is active.

## Samples

Kenney CC0 subset in `assets/audio/` (~308 KB). Procedural layers always play; samples add body when decoded. Full packs remain under `/workspace/scout-smash/audio/` (not shipped in the zip by default).

## Verify

```js
// in console after a gesture:
__scoutAudio.debugContact({ contact:'SWEET', sweet:0.95, e:0.05, exitSpeed:34, batSpeedF:0.95, timingErrMs:0 })
__scoutAudio.debugContact({ contact:'EDGE', e:0.92, exitSpeed:12, batSpeedF:0.6 })
__scoutAudio.debugContact({ contact:'mistimed', sweet:0.3, e:0.4, exitSpeed:18, batSpeedF:0.4, timingErrMs:70, c:0.9 })
__scoutAudio.rabbitCall('mine', { dist:12, pan:-0.2, force:true })
```

Open with `?audiodebug=1` to see the HUD classify each contact.
