# Scout Golf v2: what it takes from Scout Sixes

| Scout Sixes | Scout Golf v2 |
|---|---|
| Footwork pad on the left thumb, chosen before the ball, springs back after each ball | Strike pad on the left thumb, chosen before the shot, springs back after each shot. Under = lob (high, backspin, stops). Over = punch (low, topspin, runs, under the wind). Left or right side = draw or fade. Centre = stock. Diagonals and part strength are allowed (-10..10 each way). |
| Drag: direction = aim, length = power, release = go | Swipe: direction = aim, length = power, release = hit. On the green: pull back and release (putt). |
| Timing: early or late changes the shot | Tempo: a flick faster than 140 ms is RUSHED and the aim slips up to 5 degrees (side from the seed). |
| Helper levels | Guide levels: Coach (flight and roll), Hints (flight to the landing spot), Off (the start only). The guide never shows wind or slope. The daily uses Hints for all golfers. |
| Big instant feedback text | PURE / RUSHED / WATER / IN THE HOLE, with the shot name, carry and total. |
| Guided first match | Guided first hole (Tee Time, Coach): swipe, then strike pad, then putt. |
| One ranked go a day, ghosts, spoiler free share | The same. The challenge ghost shows the friend's real ball flights. |

The engine is golf/flight.js (MMFlight v2): 240 Hz, deterministic (+ - * / sqrt only, own sine and cosine), seeded per stroke.
line/engine.js is no longer used by golf. It stays in the repo.
