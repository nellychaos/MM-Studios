# Scout Golf: clips needed

No golf clips exist in `scout_clips.glb`. The game uses stand-ins (the rig is unchanged; props are hidden). Rig: the existing Scout rig.

| Clip | What it shows | Length | Contact frame | Bones that matter | Stand-in now |
|---|---|---|---|---|---|
| golf_address | Feet apart, club behind the ball, small waggle loop | 2.0 s loop | none | spine, both arms, wrists, hips | bat_stance |
| golf_backswing | Club up to the top, weight to the back foot | 0.5 s | none | spine twist, shoulders, wrists | straight (start) |
| golf_downswing | From the top to the strike | 0.25 s | last frame (strike) | hips, spine, arms, wrists | straight (middle) |
| golf_follow | Finish high, watch the ball | 0.8 s, hold | none | spine, head look | straight (end) |
| golf_chip | Short lofted swing, open stance | 0.7 s | 0.35 s | wrists, arms | straight |
| golf_putt | Pendulum putt, shoulders only, head still | 0.8 s | 0.3 s | shoulders, arms; head locked | fdef |
| golf_read | Crouch behind the ball, read the line | 1.5 s loop | none | knees, hips, head | watch_through |
| golf_holed | Fist pump | 1.2 s | none | arm, spine | celebrate |
| golf_water | Head drop | 1.2 s | none | head, shoulders | dejected |

Timing knobs to change when real clips arrive: `config.js` swingLead and puttLead (seconds from the clip start to the strike).
Props: a club in the right hand (the bat socket), a golf ball (the kit ball, scaled to 0.12).
