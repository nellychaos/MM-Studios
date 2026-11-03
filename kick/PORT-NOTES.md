# Scout Kick port notes (requests for shared files; kick/ does not edit or copy them)
- api/_lib/replay/kick.js: server replay check. Until it exists, kick/rules.js `replay()` holds the logic (same sim, deterministic).
- core/games.js: add a `kick` entry (title, path /kick/) for the hub when the slice is approved.
- vercel.json / hub: no changes requested yet; preview is deployed from a separate project (mm-kick-preview), never mm-studios.
