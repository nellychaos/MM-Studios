// Scout Swing: the drawn ground types. H.surf (holes.js) labels the ground on 0.5 m cells; this reads it over the hole's bounds into
// one byte per cell (the holes.js SID index), for the terrain's splat texture (world.js terrainMat). So the edges drawn are the sim's own
// cell edges: H.surf stays the one source of what the ground shows. Presentation only: the sim never reads this.
// It runs in the hole worker (hole-worker.js, off the main thread, for the next hole) and on the page (the first hole, or no worker).
// The cost is the first H.surf call of each cell (about 4 us on a desktop): so it reads one cell in four (a 1 m lattice) and reads the
// other three only where a 1 m neighbour differs (an edge). Inside one type (most of a hole: rough, fairway, out of bounds) the three are
// that type. A patch of a type under 1 m across, between lattice points, can be missed: no layer is that small (holes.js).
(function (root) {
  // the grid: x0, y0 = the bounds' corner (a cell edge of H.surf: its grid starts 160 m outside the bounds), nx * ny cells of 0.5 m
  function frame(H) { const [X0, X1, Y0, Y1] = H.bounds; return { x0: X0, y0: Y0, nx: Math.ceil((X1 - X0) * 2), ny: Math.ceil((Y1 - Y0) * 2) }; }
  // a generator that yields every few rows (the page runs it in slices); returns { x0, y0, nx, ny, cls }
  function* steps(H, SID) {
    const F = frame(H), { x0, y0, nx, ny } = F, cls = new Uint8Array(nx * ny), id = {}; SID.forEach((s, i) => { id[s] = i; });
    const at = (i, j) => id[H.surf(x0 + (i + .5) / 2, y0 + (j + .5) / 2)];
    // the 1 m lattice: the cell (2a, 2b) of each 2 x 2 block
    const ax = Math.ceil(nx / 2), ay = Math.ceil(ny / 2), L = new Uint8Array(ax * ay);
    for (let b = 0; b < ay; b++) { for (let a = 0; a < ax; a++) L[b * ax + a] = at(a * 2, b * 2); if (b & 1) yield; }
    for (let b = 0; b < ay; b++) { for (let a = 0; a < ax; a++) { const v = L[b * ax + a]; let edge = false;
        for (let db = -1; db <= 1 && !edge; db++) for (let da = -1; da <= 1; da++) { const aa = a + da, bb = b + db; if (aa >= 0 && bb >= 0 && aa < ax && bb < ay && L[bb * ax + aa] !== v) { edge = true; break; } }
        for (let q = 0; q < 4; q++) { const i = a * 2 + (q & 1), j = b * 2 + (q >> 1); if (i >= nx || j >= ny) continue; cls[j * nx + i] = q === 0 ? v : edge ? at(i, j) : v; } }
      yield; }
    F.cls = cls; return F; }
  function make(H, SID) { const it = steps(H, SID); let r; while (!(r = it.next()).done); return r.value; }
  // the type at a point (its SID index), out of the grid = out of bounds
  function at(G, x, y, ob) { const i = Math.floor((x - G.x0) * 2), j = Math.floor((y - G.y0) * 2); return i < 0 || j < 0 || i >= G.nx || j >= G.ny ? ob : G.cls[j * G.nx + i]; }
  const API = { frame, steps, make, at };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.GolfSurfGrid = API;
})(typeof self !== 'undefined' ? self : typeof window !== 'undefined' ? window : globalThis);
