# Scout Kick data licences

## StatsBomb open data (Big Moments, real moments)

Source: https://github.com/statsbomb/open-data (events and 360 freeze frames). Licence: the StatsBomb Public Data User Agreement (`LICENSE.pdf` in that repository), read on 3 Nov 2026.

What the agreement says, in short:

| Clause | Term | What it means for Kick |
| --- | --- | --- |
| 1.2.1 | Users may not edit, distort, distribute, reproduce, sell or in any way provide the data to any external or third party | No StatsBomb data, and nothing converted from it, goes in the repo, in a build, or on any deployment |
| 1.2.2 | No commercial exploitation of the data or of analysis derived from it | MM Studios is a commercial publisher, so real moments cannot ship in the game without a separate commercial licence from StatsBomb |
| 1.4 | Any published analysis must credit StatsBomb with its brand logo | Any public use (even screenshots of real moments) needs the logo credit |
| | StatsBomb asks users to register at statsbomb.com/resource-centre | Register before any wider use |

What we do:

- `kick/tools/sb-import.mjs` downloads the open data and converts a handful of moments **on a local machine only**, into `kick/data/local/` (gitignored, with a test that fails if any of it is tracked).
- The game loads `data/local/bigmoments.json` when it exists (local dev), and shows the line "Data: StatsBomb open data. Local use only, not for redistribution."
- The repo and the preview ship only **illustrative** moments: frames invented by us in the same schema, marked "Illustrative moment, invented for the format". They are not recreations of real matches.
- Moments are described generically ("The opener, a continental final"), and the game never shows player, club or competition names.

To ship real moments in public we need a commercial data licence (StatsBomb or another provider) and a legal check on describing real matches. Nelson to decide.
