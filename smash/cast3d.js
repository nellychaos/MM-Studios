// MM Studios cast items: the small signature props the Scout-rig characters wear (hats, bands, wristbands), drawn in code.
// Shared by Scout Smash (smash/CAST.md) and Scout Sixes. No game state: give it THREE, an item spec from the game's config and
// the character's body mesh (the Scout_Body SkinnedMesh of that character's cloned skeleton); it returns the prop.
//
// How it works: every part is a lathe (a profile turned round an axis) made in the rig's bind pose, in the same space as the
// body mesh, and each vertex is skinned with weight 1 to one bone of the body's own skeleton. The prop is a SkinnedMesh bound
// to that skeleton, so it follows the head, the wrists or an ear through every clip, the rig runtime and any scale on the
// character (Smash draws Scout at 1.45x). All parts merge into one geometry with one palette texture: one toon mesh plus one
// outline hull = 2 draw calls per item, whatever the number of parts (both of Pete's wristbands are one mesh).
//
// Bind-pose landmarks (scout_lod0 and scout_lod1 are the same; metres, +Y up, the model faces +Z):
// head round, about 0.19 m half-width at y 1.06, top of the skull 1.30, front of the face z 0.18, back z -0.15;
// ears leave the skull at y 1.26-1.30, x 0.04-0.16 (flat: z -0.06..0.02); wrists at (+-0.274, 0.594, 0.058), forearm radius 0.047.
//
// Item spec: { kind, colours: { main, trim, accent, ... } }; kinds below. opts: { toon(map) -> material, hull -> material,
// lod: 'hi' | 'lo' } (the game passes its own toon and hull materials so the prop matches the body).

// ---- the head shell as an ellipsoid: what a hat or band must wrap ----
const HEAD = { cx: 0, cy: 1.06, cz: 0.017, rx: 0.19, ry: 0.245, rz: 0.165 };
// the head's half-width (x) and half-depth (z) at height y, plus a margin
function headAt(y, pad = 0) {
  const k = Math.sqrt(Math.max(0.05, 1 - ((y - HEAD.cy) / HEAD.ry) ** 2));
  return { x: HEAD.rx * k + pad, z: HEAD.rz * k + pad };
}

// ---- a lathe: profile [[r, y, colourKey], ...] turned round +Y. Two points at the same place with two colours make a sharp
// colour edge. opts: seg, phi0 / phiLen (an open sector, for a brim), loop (the profile is closed, for a torus), sx / sz
// (an elliptic section: r is scaled to x and z), wob(phi) (a radius factor round the turn, for the scrunchie's ruffles)
function lathe(prof, { seg = 24, phi0 = Math.PI, phiLen = Math.PI * 2, loop = false, sx = 1, sz = 1, wob = null } = {}) {
  const full = Math.abs(phiLen - Math.PI * 2) < 1e-6, cols = seg + 1, rows = prof.length + (loop ? 1 : 0);
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = phi0 + (i / seg) * phiLen, s = Math.sin(a), c = Math.cos(a), w = wob ? wob(a) : 1;
    for (let j = 0; j < rows; j++) { const [r, y, k] = prof[j % prof.length]; pos.push(r * w * s * sx, y, r * w * c * sz); col.push(k); }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < rows - 1; j++) {
    const a = i * rows + j, b = (i + 1) * rows + j;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  return { pos, col, idx, full, cols };
}

// ---- 4x4 helpers on plain arrays (no THREE needed until the end) ----
function place(part, { t = [0, 0, 0], rx = 0, rz = 0, ry = 0, s = 1 } = {}) {
  const p = part.pos, cx = Math.cos(rx), sxn = Math.sin(rx), cy = Math.cos(ry), syn = Math.sin(ry), cz = Math.cos(rz), szn = Math.sin(rz);
  for (let i = 0; i < p.length; i += 3) {
    let x = p[i] * s, y = p[i + 1] * s, z = p[i + 2] * s;
    [y, z] = [y * cx - z * sxn, y * sxn + z * cx];        // tilt about X (+rx dips the front, +Z, down)
    [x, y] = [x * cz - y * szn, x * szn + y * cz];        // lean about Z
    [x, z] = [x * cy + z * syn, -x * syn + z * cy];       // turn about Y
    p[i] = x + t[0]; p[i + 1] = y + t[1]; p[i + 2] = z + t[2];
  }
  return part;
}
// rotation that takes +Y to the unit vector d, then a move to t (a ring round a forearm or an ear)
function alongDir(part, d, t) {
  const [dx, dy, dz] = d, al = Math.hypot(dx, dz), p = part.pos;
  if (al > 1e-6) { // Rodrigues about k = Y x d / |Y x d| = (dz, 0, -dx) / al
    const kx = dz / al, kz = -dx / al, c = dy, s = al;
    for (let i = 0; i < p.length; i += 3) {
      const x = p[i], y = p[i + 1], z = p[i + 2], kv = kx * x + kz * z;
      p[i] = x * c - kz * y * s + kx * kv * (1 - c);
      p[i + 1] = y * c + (kz * x - kx * z) * s;
      p[i + 2] = z * c + kx * y * s + kz * kv * (1 - c);
    }
  }
  for (let i = 0; i < p.length; i += 3) { p[i] += t[0]; p[i + 1] += t[1]; p[i + 2] += t[2]; }
  return part;
}

// ---- the kinds. Each returns [{ part, bone }]. c = the colour keys the spec must give. ----
const T = 0.012; // cloth thickness
const KINDS = {
  // a floppy bucket hat over the skull; the ears pass through its top. main = cloth, trim = the patch (a crescent moon)
  bucket(q) {
    const yb = 1.19, h0 = headAt(yb, 0.012), r0 = h0.z, sx = h0.x / h0.z, top = 1.335;
    const prof = [[r0 + 0.075, yb - 0.045, 'main'], [r0 + 0.07, yb - 0.035, 'main'], [r0 + 0.012, yb + 0.004, 'main'],
      [r0 * 0.93, top - 0.06, 'main'], [r0 * 0.74, top - 0.006, 'main'], [r0 * 0.5, top, 'main'], [0, top + 0.004, 'main']];
    const under = [[0.001, yb - 0.008, 'main'], [r0 - 0.004, yb - 0.008, 'main'], [r0 + 0.07, yb - 0.052, 'main'], [r0 + 0.075, yb - 0.045, 'main']];
    const hat = lathe(prof, { seg: q.seg, sx }), brimUnder = lathe(under, { seg: q.seg, sx });
    // the moon patch: a crescent on the crown front, a hair proud of the cloth, tilted to the crown's slope
    const moon = crescent(0.034, 0.27, 'trim', q.seg >= 24 ? 10 : 7);
    place(moon, { t: [0.03, 1.27, 0.15], rx: -0.42 });
    return [{ part: hat, bone: 'head' }, { part: brimUnder, bone: 'head' }, { part: moon, bone: 'head' }];
  },
  // a floppy cricket sun hat (Sixes fielders, art/POLISH.md): a soft crown with a ribbon round it and a wide brim that droops and
  // rolls a little round the turn. The ears pass through the crown. main = crown and brim, trim = the ribbon
  sunhat(q) {
    const yb = 1.19, h0 = headAt(yb, 0.012), r0 = h0.z, sx = h0.x / h0.z, top = 1.325, W = 0.12, roll = a => 1 + 0.035 * Math.sin(a * 3 + 0.6);
    const crown = lathe([[r0 + 0.012, yb + 0.004, 'trim'], [r0 + 0.008, yb + 0.03, 'trim'], [r0 + 0.008, yb + 0.03, 'main'], [r0 * 0.95, top - 0.05, 'main'],
      [r0 * 0.78, top - 0.008, 'main'], [r0 * 0.5, top, 'main'], [0, top + 0.004, 'main']], { seg: q.seg, sx });
    const brim = lathe([[r0 + W + 0.005, yb - 0.072, 'main'], [r0 + W * 0.7, yb - 0.04, 'main'], [r0 + W * 0.3, yb - 0.012, 'main'], [r0 + 0.01, yb + 0.004, 'main']], { seg: q.seg, sx, wob: roll });
    const under = lathe([[r0 - 0.004, yb - 0.008, 'main'], [r0 + W * 0.3, yb - 0.02, 'main'], [r0 + W * 0.7, yb - 0.048, 'main'], [r0 + W + 0.005, yb - 0.08, 'main'], [r0 + W + 0.005, yb - 0.072, 'main']], { seg: q.seg, sx, wob: roll });
    return [{ part: crown, bone: 'head' }, { part: brim, bone: 'head' }, { part: under, bone: 'head' }];
  },
  // a terry headband low across the forehead, under the ears. main = band, trim = the two thin stripes.
  // spec.badge (letters, for example 'RF'): a plain band with the letters stitched on the front in trim (Roger Fluffderer's monogram)
  headband(q, spec) {
    const yc = 1.175, h = headAt(yc, 0.004), r = h.z, w = 0.026, o = T + 0.004;
    const s1 = 0.009, s2 = 0.004, plain = !!spec.badge;
    const prof = plain ? [[r - 0.004, -w, 'main'], [r + o, -w + 0.004, 'main'], [r + o + 0.003, 0, 'main'], [r + o, w - 0.004, 'main'], [r - 0.004, w, 'main']]
      : [[r - 0.004, -w, 'main'], [r + o, -w + 0.004, 'main'], [r + o + 0.003, -s1 - s2, 'main'], [r + o + 0.003, -s1 - s2, 'trim'],
      [r + o + 0.003, -s1 + s2, 'trim'], [r + o + 0.003, -s1 + s2, 'main'], [r + o + 0.003, s1 - s2, 'main'], [r + o + 0.003, s1 - s2, 'trim'],
      [r + o + 0.003, s1 + s2, 'trim'], [r + o + 0.003, s1 + s2, 'main'], [r + o, w - 0.004, 'main'], [r - 0.004, w, 'main']];
    const band = place(lathe(prof, { seg: q.seg, sx: h.x / h.z }), { t: [0, yc, HEAD.cz], rx: 0.16 });
    const out = [{ part: band, bone: 'head' }];
    if (plain) out.push({ part: place(letters(spec.badge, 0.03, 'trim', r + o + 0.0045), { t: [0, yc, HEAD.cz], rx: 0.16 }), bone: 'head' });
    return out;
  },
  // a tied bandana (Rafa Nadill): the cloth over the skull from the brow (the ears pass through it), a hem stripe, a knot at the back
  // and two tails that hang down to the neck. main = cloth, trim = the hem stripe
  bandana(q) {
    const yb = 1.16, h0 = headAt(yb, 0.008), r0 = h0.z, sx = h0.x / h0.z, s = 0.005;
    const cloth = lathe([[r0 - 0.002, yb - 0.022, 'main'], [r0 + 0.008, yb - 0.016, 'main'], [r0 + 0.011, yb - s, 'main'], [r0 + 0.011, yb - s, 'trim'], [r0 + 0.011, yb + s, 'trim'], [r0 + 0.011, yb + s, 'main'],
      [r0 + 0.007, yb + 0.03, 'main'], [r0 * 0.96, 1.235, 'main'], [r0 * 0.82, 1.292, 'main'], [r0 * 0.5, 1.328, 'main'], [0, 1.336, 'main']], { seg: q.seg, sx });
    const bz = -(HEAD.rz * Math.sqrt(1 - ((yb - HEAD.cy) / HEAD.ry) ** 2)) + HEAD.cz - 0.012, n = Math.max(6, Math.round(q.seg / 3));
    const knot = place(blob(0.022, 'main', n), { t: [0, yb + 0.004, bz - 0.006] });
    const tails = [-1, 1].map(sg => tube([[0.008 * sg, yb, bz - 0.01], [0.03 * sg, yb - 0.06, bz - 0.03], [0.048 * sg, yb - 0.13, bz - 0.04], [0.056 * sg, yb - 0.17, bz - 0.035]], i => [0.011, 0.014, 0.017, 0.02][i], 'main', 5));
    return [{ part: cloth, bone: 'head' }, { part: knot, bone: 'head' }, ...tails.map(part => ({ part, bone: 'head' }))];
  },
  // long shorts to the knee (Rafa Nadill): a waistband round the hips and two legs round the thighs, each on its own bone, so the legs
  // move with the stride. Bind-pose body (scout_lod0): the hips are 0.27 m half-wide, 0.21 m half-deep at y 0.26-0.46; each thigh sits
  // at x 0.124 (0 to 0.247), z -0.02, and reaches down to y 0.05. main = cloth, trim = the hem stripe
  shorts(q) {
    const seg = Math.max(12, Math.round(q.seg * 0.75)), cz = 0.006, rz = 0.222, sx = 0.282 / rz;
    // (the profiles run upward, as every lathe here must: a profile that runs down turns the faces inward)
    const waist = place(lathe([[rz * 0.93, 0.25, 'main'], [rz + 0.012, 0.3, 'main'], [rz + 0.012, 0.38, 'main'], [rz + 0.006, 0.445, 'main'], [rz + 0.006, 0.455, 'trim'], [rz * 0.97, 0.47, 'trim']], { seg, sx }), { t: [0, 0, cz] });
    const legs = ['L', 'R'].map(side => { const sg = side === 'L' ? 1 : -1, lr = 0.205;
      return { part: place(lathe([[lr * 0.96, 0.11, 'trim'], [lr + 0.004, 0.115, 'trim'], [lr + 0.004, 0.13, 'trim'], [lr + 0.004, 0.15, 'main'], [lr, 0.24, 'main'], [lr * 0.95, 0.3, 'main']], { seg, sx: 0.138 / lr }), { t: [0.124 * sg, 0, -0.02] }), bone: 'thigh' + side }; });
    return [{ part: waist, bone: 'hips' }, ...legs];
  },
  // beaded braids (Serena Willyams): braids hanging from the back of the head under the visor band, to the shoulders, each with
  // two beads at the end. main = braid, accent and leaf = the beads, alternating
  braids(q) {
    const out = [], nb = q.seg >= 24 ? 6 : 5, yb = 1.15, sides = 4, bs = q.seg >= 24 ? 4 : 3; // about 1,000 triangles with the visor
    for (let i = 0; i < nb; i++) {
      const a = Math.PI * (0.5 + i / (nb - 1)), h = headAt(yb, 0.004), x0 = Math.sin(a) * h.x, z0 = Math.cos(a) * h.z + HEAD.cz; // round the back
      const len = 0.16 + 0.03 * Math.cos(i * 1.7), y1 = yb - len, xe = x0 * 1.12, ze = z0 * 1.1 - 0.024;
      const path = [[x0, yb, z0], [x0 * 1.06, yb - len * 0.35, z0 * 1.08 - 0.012], [x0 * 1.08, yb - len * 0.7, z0 * 1.1 - 0.02], [xe, y1, ze]];
      out.push({ part: tube(path, () => 0.012, 'main', sides), bone: 'head' });
      for (let b = 0; b < 2; b++) out.push({ part: place(blob(0.018, (i + b) % 2 ? 'accent' : 'leaf', bs), { t: [xe, y1 - 0.008 - b * 0.032, ze] }), bone: 'head' });
    }
    return out;
  },
  // walk-on headphones (Naomi Oatsaka): a band over the crown in front of the ears and a cup on each side of the head. Bind pose: the
  // ears leave the skull at z -0.06 to 0.02, so the band runs at z 0.06 and clears them. main = band and cups, trim = the cushions
  headphones(q) {
    const zc = 0.06, k = Math.sqrt(1 - ((zc - HEAD.cz) / HEAD.rz) ** 2), ax = HEAD.rx * k + 0.03, ay = HEAD.ry * k + 0.026, n = Math.max(10, Math.round(q.seg * 0.6)), path = [];
    for (let i = 0; i <= n; i++) { const t = -1.25 + 2.5 * i / n; path.push([Math.sin(t) * ax, HEAD.cy + 0.02 + Math.cos(t) * ay, zc]); }
    const band = tube(path, () => 0.011, 'main', 6);
    const cups = [-1, 1].map(sg => { const R = 0.052, d = 0.036;
      return alongDir(lathe([[0.001, 0, 'trim'], [R * 0.8, 0, 'trim'], [R, 0.01, 'trim'], [R, 0.012, 'main'], [R * 1.02, d * 0.6, 'main'], [R * 0.82, d, 'main'], [0.001, d + 0.004, 'main']], { seg: Math.max(10, Math.round(q.seg * 0.6)) }),
        [sg, 0, 0], [sg * (HEAD.rx * 0.97 + 0.004), HEAD.cy + 0.02, 0.035]); });
    return [{ part: band, bone: 'head' }, ...cups.map(part => ({ part, bone: 'head' }))];
  },
  // a cream cardigan for the walk-on (Roger Fluffderer): a knit body over the torso (the lower half on the spine, the upper on the chest),
  // sleeves to the wrists, a ribbed hem and cuffs, a front placket and buttons. Bind-pose torso (scout_lod0): 0.26 m half-wide and
  // 0.21 m half-deep at y 0.46, 0.17 m and 0.15 m at y 0.86. main = knit, trim = hem, cuffs and placket, accent = buttons
  cardigan(q) {
    const seg = Math.max(12, Math.round(q.seg * 0.75)), P = 0.026;
    // [y, half-width, z min, z max] of the torso, from the body mesh
    const T0 = [[0.44, 0.264, -0.196, 0.226], [0.5, 0.258, -0.191, 0.221], [0.58, 0.239, -0.182, 0.202], [0.66, 0.215, -0.172, 0.181], [0.74, 0.197, -0.163, 0.164], [0.82, 0.18, -0.155, 0.147], [0.88, 0.17, -0.152, 0.139]];
    const ring = ([y, hx, z0, z1], k, pad = P) => { const rz = (z1 - z0) / 2 + pad; return { r: rz, y, sx: (hx + pad) / rz, cz: (z0 + z1) / 2, k }; };
    const shell = (rows, bone) => { // a lathe through the rows, each row with its own centre and aspect (set point by point)
      const part = lathe(rows.map(R => [R.r, R.y, R.k]), { seg }), per = rows.length;
      for (let i = 0; i <= seg; i++) for (let j = 0; j < per; j++) { const v = (i * per + j) * 3, R = rows[j]; part.pos[v] *= R.sx; part.pos[v + 2] += R.cz; }
      return { part, bone };
    };
    const rows = T0.map(r => ring(r, 'main')), hem = [ring([0.4, 0.27, -0.2, 0.23], 'trim', P - 0.004), ring([0.4, 0.27, -0.2, 0.23], 'trim', P + 0.002), ring(T0[0], 'trim', P + 0.002)];
    // three bands, each on the bone that carries that part of the body (the belly is on the hips): hem to y 0.5 on the hips, to y 0.66
    // on the spine, the rest on the chest. The bands share their edge rows, so a bend opens no gap at rest
    const lower = shell([...hem, ...rows.slice(0, 2)], 'hips'), mid = shell(rows.slice(1, 4), 'spine'), upper = shell([...rows.slice(3), ring([0.9, 0.15, -0.15, 0.135], 'trim', P), ring([0.905, 0.12, -0.145, 0.13], 'trim', P - 0.012)], 'chest');
    // the placket: a thin strip down the front, a hair proud of the knit; buttons on it
    const front = y => { const r = rows.reduce((a, b) => Math.abs(b.y - y) < Math.abs(a.y - y) ? b : a); return r.cz + r.r + 0.003; };
    const strip = { pos: [], col: [], idx: [] }, ys = [0.41, 0.5, 0.58, 0.66, 0.74, 0.82, 0.88];
    ys.forEach((y, i) => { const z = front(y); strip.pos.push(-0.012, y, z, 0.012, y, z); strip.col.push('trim', 'trim'); if (i) { const a = (i - 1) * 2; strip.idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } });
    const buttons = [0.48, 0.58, 0.68, 0.78].map(y => ({ part: place(blob(0.009, 'accent', 6), { t: [0, y, front(y) + 0.004] }), bone: y < 0.5 ? 'hips' : y < 0.66 ? 'spine' : 'chest' }));
    // sleeves: upper arm and forearm, each a lathe along its bone, the cuff in trim
    const sleeves = [];
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1, sh = [0.118 * sg, 0.862, -0.004], el = [0.212 * sg, 0.729, 0.019], wr = [0.262 * sg, 0.62, 0.05];
      const seg2 = Math.max(8, Math.round(q.seg * 0.45)), dirOf = (a, b) => { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d); return [d.map(v => v / l), l]; };
      const [u1, l1] = dirOf(sh, el), [u2, l2] = dirOf(el, wr);
      sleeves.push({ part: alongDir(lathe([[0.072, -0.03, 'main'], [0.074, l1 * 0.5, 'main'], [0.066, l1 + 0.02, 'main']], { seg: seg2 }), u1, sh), bone: 'upperArm' + side });
      sleeves.push({ part: alongDir(lathe([[0.064, -0.02, 'main'], [0.06, l2 * 0.6, 'main'], [0.058, l2 - 0.01, 'trim'], [0.058, l2 + 0.012, 'trim'], [0.045, l2 + 0.014, 'trim']], { seg: seg2 }), u2, el), bone: 'lowerArm' + side });
    }
    return [lower, mid, upper, { part: strip, bone: 'spine' }, ...buttons, ...sleeves];
  },
  // a sun visor: a band round the head and a curved brim in front; the top is open. main = band and brim top, trim = brim underside
  visor(q) {
    const yc = 1.205, h = headAt(yc, 0.006), r = h.z, sx = h.x / h.z, w = 0.022;
    const band = place(lathe([[r - 0.003, -w, 'main'], [r + T, -w + 0.003, 'main'], [r + T + 0.002, 0, 'main'], [r + T, w - 0.003, 'main'], [r - 0.003, w, 'main']], { seg: q.seg, sx }), { t: [0, yc, HEAD.cz], rx: 0.06 });
    const L = 0.11, brim = place(lathe([[r + 0.004, -w + 0.006, 'trim'], [r + L * 0.6, -w - 0.004, 'trim'], [r + L, -w - 0.014, 'trim'], [r + L + 0.004, -w - 0.008, 'main'],
      [r + L * 0.6, -w + 0.004, 'main'], [r + 0.006, -w + 0.012, 'main']], { seg: Math.round(q.seg * 0.5), phi0: -1.15, phiLen: 2.3, sx }), { t: [0, yc, HEAD.cz], rx: 0.06 });
    return [{ part: band, bone: 'head' }, { part: brim, bone: 'head' }];
  },
  // a baseball cap: a crown over the skull (the ears pass through it), a button, a long peak and a small stitched carrot on the
  // front. main = crown and peak top, trim = peak underside, accent = carrot, leaf = carrot top.
  // spec.back: worn backwards (the peak at the back); spec.badge false: no carrot
  cap(q, spec) {
    const yb = 1.18, h0 = headAt(yb, 0.01), r0 = h0.z, sx = h0.x / h0.z;
    const crown = lathe([[0, 1.322, 'main'], [r0 * 0.45, 1.318, 'main'], [r0 * 0.78, 1.29, 'main'], [r0 * 0.97, 1.22, 'main'], [r0 + 0.004, yb + 0.006, 'main'], [r0 - 0.006, yb - 0.004, 'trim']].reverse(), { seg: q.seg, sx });
    const button = lathe([[0, 1.322, 'main'], [0.016, 1.324, 'main'], [0.012, 1.336, 'main'], [0, 1.339, 'main']], { seg: 8 });
    const L = 0.135, peak = place(lathe([[r0 - 0.01, 0.004, 'trim'], [r0 + L * 0.55, -0.01, 'trim'], [r0 + L, -0.024, 'trim'], [r0 + L + 0.004, -0.017, 'main'],
      [r0 + L * 0.55, -0.002, 'main'], [r0 - 0.008, 0.012, 'main']], { seg: Math.round(q.seg * 0.5), phi0: (spec.back ? Math.PI : 0) - 0.8, phiLen: 1.6, sx }), { t: [0, yb, 0], rx: spec.back ? 0.12 : 0 }); // backwards: the peak tips up a little
    // the carrot: a short cone lying on the crown front, leaves up and to the side
    const carrot = place(lathe([[0, -0.034, 'accent'], [0.011, 0.008, 'accent'], [0.009, 0.014, 'accent'], [0, 0.016, 'accent']], { seg: 6 }), { t: [0.03, 1.25, r0 * 0.9 + 0.012], rx: -0.5, rz: 0.55 });
    const leaf = place(lathe([[0, 0, 'leaf'], [0.007, 0.006, 'leaf'], [0, 0.026, 'leaf']], { seg: 5 }), { t: [0.019, 1.271, r0 * 0.85 + 0.012], rx: -0.6, rz: 0.75 });
    const parts = [{ part: crown, bone: 'head' }, { part: button, bone: 'head' }, { part: peak, bone: 'head' }];
    return spec.badge === false ? parts : parts.concat([{ part: carrot, bone: 'head' }, { part: leaf, bone: 'head' }]);
  },
  // a woolly bobble hat: a ribbed knit crown over the skull (the ears pass through it), a thick turn-up band with a stripe, and
  // a fluffy bobble on top between the ears. main = knit, trim = the band stripe, accent = the bobble
  beanie(q) {
    const yb = 1.175, h0 = headAt(yb, 0.012), r0 = h0.z, sx = h0.x / h0.z, w = 0.026, o = 0.016, s1 = 0.006;
    const rib = a => 1 + 0.012 * Math.cos(a * q.seg / 2); // one knit rib per two segments
    const band = lathe([[r0 - 0.004, yb - w, 'main'], [r0 + o, yb - w + 0.004, 'main'], [r0 + o + 0.003, yb - s1, 'main'], [r0 + o + 0.003, yb - s1, 'trim'],
      [r0 + o + 0.003, yb + s1, 'trim'], [r0 + o + 0.003, yb + s1, 'main'], [r0 + o, yb + w - 0.002, 'main'], [r0 + 0.006, yb + w, 'main']], { seg: q.seg, sx });
    const crown = lathe([[r0 + 0.006, yb + w, 'main'], [r0 * 0.98, 1.235, 'main'], [r0 * 0.84, 1.295, 'main'], [r0 * 0.5, 1.333, 'main'], [0, 1.342, 'main']], { seg: q.seg, sx, wob: rib });
    const R = 0.042, n = Math.max(6, Math.round(q.seg / 3)), prof = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; prof.push([Math.sin(a) * R, 1.365 - Math.cos(a) * R, 'accent']); }
    const bobble = lathe(prof, { seg: Math.round(q.seg * 0.6), wob: a => 1 + 0.1 * Math.sin(a * 5) });
    return [{ part: band, bone: 'head' }, { part: crown, bone: 'head' }, { part: bobble, bone: 'head' }];
  },
  // oversized terry wristbands on both forearms, just above the wrists. main = terry, trim = the thin centre stripe
  wristbands(q) {
    const out = [];
    for (const side of ['L', 'R']) {
      const sg = side === 'L' ? 1 : -1, wrist = [0.274 * sg, 0.594, 0.058], elbow = [0.212 * sg, 0.729, 0.019];
      const d = [wrist[0] - elbow[0], wrist[1] - elbow[1], wrist[2] - elbow[2]], n = Math.hypot(...d), u = d.map(v => v / n);
      const c = wrist.map((v, i) => v - u[i] * 0.03), R = 0.058, w = 0.032, s = 0.005;
      const prof = [[R - 0.012, -w, 'main'], [R, -w + 0.002, 'main'], [R + 0.004, -s, 'main'], [R + 0.004, -s, 'trim'], [R + 0.004, s, 'trim'], [R + 0.004, s, 'main'], [R, w - 0.002, 'main'], [R - 0.012, w, 'main']];
      out.push({ part: alongDir(lathe(prof, { seg: Math.max(10, Math.round(q.seg * 0.6)) }), u, c), bone: 'lowerArmTwist' + side });
    }
    return out;
  },
  // a ruffled scrunchie round the root of one ear (spec.ear 'L' or 'R', default 'L'). main = the cloth
  scrunchie(q, spec) {
    const side = spec.ear === 'R' ? 'R' : 'L', sg = side === 'L' ? 1 : -1;
    const root = [0.11 * sg, 1.345, -0.028], dir = [0.256 * sg, 0.954, -0.156], rt = 0.019, ring = 0.086, n = Math.max(8, Math.round(q.seg * 0.5)); // the ear here: 0.136 wide, 0.086 deep
    const prof = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; prof.push([ring + Math.cos(a) * rt, Math.sin(a) * rt, 'main']); }
    const part = lathe(prof, { seg: Math.round(q.seg * 1.25), loop: true, sz: 0.62, wob: a => 1 + 0.09 * Math.sin(a * 9) });
    return [{ part: alongDir(part, dir, root), bone: 'earL0'.replace('L', side) }];
  }
};
// a flat crescent facing +Z (a moon patch): the left arc of a circle of radius r, less a circle of radius 0.9 r moved right by bite x r
function crescent(r, bite, k, n) {
  const pos = [], col = [], idx = [], r2 = r * 0.9;
  for (let i = 0; i <= n; i++) {
    const y = (i / n * 2 - 1) * r * 0.999, xo = -Math.sqrt(r * r - y * y), xi = Math.abs(y) < r2 ? Math.max(xo, bite * r - Math.sqrt(r2 * r2 - y * y)) : xo;
    pos.push(xo, y, 0, xi, y, 0); col.push(k, k);
  }
  for (let i = 0; i < n; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  return { pos, col, idx };
}

// a small ball (a bead, a knot, a button): a lathe of a half circle
function blob(R, k, n) {
  const prof = []; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; prof.push([Math.max(1e-4, Math.sin(a) * R), -Math.cos(a) * R, k]); }
  return lathe(prof, { seg: n + 2 });
}
// a tube along a path of points [[x, y, z], ...]: rad(i) = the radius at point i, sides = the ring size. Each ring lies square to the
// path (the frame carried along from the first point), so a braid or a headphone band bends without a twist
function tube(path, rad, k, sides) {
  const pos = [], col = [], idx = [], n = path.length;
  let ref = [0, 0, 1];
  for (let i = 0; i < n; i++) {
    const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], t = b.map((v, j) => v - a[j]), tl = Math.hypot(...t) || 1, T1 = t.map(v => v / tl);
    let u = [ref[1] * T1[2] - ref[2] * T1[1], ref[2] * T1[0] - ref[0] * T1[2], ref[0] * T1[1] - ref[1] * T1[0]], ul = Math.hypot(...u);
    if (ul < 1e-6) { u = [1, 0, 0]; ul = 1; } u = u.map(v => v / ul);
    const w = [T1[1] * u[2] - T1[2] * u[1], T1[2] * u[0] - T1[0] * u[2], T1[0] * u[1] - T1[1] * u[0]]; ref = w;
    for (let s = 0; s <= sides; s++) { const ang = (s / sides) * Math.PI * 2, c = Math.cos(ang) * rad(i), sn = Math.sin(ang) * rad(i);
      pos.push(path[i][0] + u[0] * c + w[0] * sn, path[i][1] + u[1] * c + w[1] * sn, path[i][2] + u[2] * c + w[2] * sn); col.push(k); }
  }
  for (let i = 0; i < n - 1; i++) for (let s = 0; s < sides; s++) { const a = i * (sides + 1) + s, b = a + sides + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  return { pos, col, idx };
}
// stitched letters facing +Z (a monogram): each letter a set of strokes on a unit box (width 0.6, height 1), drawn as flat quads,
// centred on x 0 and y 0, at depth z. h = letter height
const GLYPHS = { R: [[0, 0, 0, 1], [0, 1, 0.38, 1], [0.38, 1, 0.55, 0.86], [0.55, 0.86, 0.55, 0.64], [0.55, 0.64, 0.38, 0.5], [0.38, 0.5, 0, 0.5], [0.22, 0.5, 0.56, 0]],
  F: [[0, 0, 0, 1], [0, 1, 0.55, 1], [0, 0.54, 0.44, 0.54]] };
function letters(text, h, k, z) {
  const pos = [], col = [], idx = [], gap = 0.25, wid = text.length * 0.6 + (text.length - 1) * gap, th = 0.13 * h;
  [...text.toUpperCase()].forEach((ch, li) => (GLYPHS[ch] || []).forEach(([x0, y0, x1, y1]) => {
    const ox = (li * (0.6 + gap) - wid / 2) * h, X0 = ox + x0 * h, Y0 = (y0 - 0.5) * h, X1 = ox + x1 * h, Y1 = (y1 - 0.5) * h;
    const dx = X1 - X0, dy = Y1 - Y0, l = Math.hypot(dx, dy) || 1, nx = -dy / l * th / 2, ny = dx / l * th / 2, ex = dx / l * th / 2, ey = dy / l * th / 2, b = pos.length / 3;
    pos.push(X0 - ex + nx, Y0 - ey + ny, z, X0 - ex - nx, Y0 - ey - ny, z, X1 + ex + nx, Y1 + ey + ny, z, X1 + ex - nx, Y1 + ey - ny, z); col.push(k, k, k, k);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }));
  return { pos, col, idx };
}

// average the normals of vertices at the same place (the lathe seam, colour edges, touching parts), so the toon shading and
// the outline hull have no cracks
function weldNormals(g) {
  const p = g.attributes.position, n = g.attributes.normal, by = new Map();
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`; (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const ids of by.values()) {
    if (ids.length < 2) continue; let x = 0, y = 0, z = 0;
    for (const i of ids) { x += n.getX(i); y += n.getY(i); z += n.getZ(i); }
    const l = Math.hypot(x, y, z) || 1; for (const i of ids) n.setXYZ(i, x / l, y / l, z / l);
  }
}

// ---- the Smash opponents' builds (art/POLISH.md): [width, height] factors on the family scale (Smash draws everyone at 1.45x),
// applied by the renderer about the feet, in the character's own frame. One silhouette each, next to the one signature item: the
// club hitter is short and round, the big server tall, the counterpuncher lean. Small numbers: the contact points stay the sim's ----
export const CAST_BUILDS = {
  dusty: [1.08, 0.94],     // Tim Henmunch: short and round (the sandwiches)
  borg: [1.03, 1.0],       // Bjorn Boing: square, solid, no feelings
  martina: [0.96, 1.04],   // Martina Netratilova: tall and lean, made for the net
  chomp: [0.95, 1.01],     // Novak Jogovic: lean, all legs
  pete: [1.0, 1.07],       // Pete Hopras: the tallest, the big serve
  steffi: [0.97, 1.03],    // Steffi Grass: long and athletic
  furry: [1.02, 0.99],     // Andy Furry: a grinder's frame
  chewitt: [0.94, 0.96],   // Lleyton Chewitt: small and wiry
  fluffderer: [0.98, 1.03], // Roger Fluffderer: tall and easy, nothing wasted
  nadill: [1.07, 1.02],    // Rafa Nadill: broad, heavy arms and legs
  willyams: [1.06, 1.04],  // Serena Willyams: big and strong, the serve
  mcbunroe: [0.95, 0.99],  // John McBunroe: wiry, quick to the net
  oatsaka: [0.96, 1.06]    // Naomi Oatsaka: long and tall
};
export const castBuild = id => CAST_BUILDS[id] || [1, 1];

// ---- build one item for one character ----
export const CAST_KINDS = Object.keys(KINDS);
export function buildCastItem(THREE, spec, body, opts = {}) {
  const make = KINDS[spec && spec.kind]; if (!make || !body || !body.skeleton) return null;
  const q = { seg: opts.lod === 'lo' ? 16 : 24 };
  // spec.with = more item specs merged into the same mesh (one toon mesh and one hull, 2 draw calls for all of them): Rafa's bandana and
  // shorts, Serena's visor and braids, a walk-on item with the main one. Each spec keeps its own colours (keys prefixed by its index)
  const parts = make(q, spec), colours = Object.assign({}, spec.colours);
  (spec.with || []).forEach((w, i) => { const mk = KINDS[w && w.kind]; if (!mk) return;
    for (const p of mk(q, w)) { p.part.col = p.part.col.map(k => i + ':' + k); parts.push(p); }
    for (const k in w.colours || {}) colours[i + ':' + k] = w.colours[k]; });
  // the palette: one texel per colour key, in the order met
  const keys = []; for (const { part } of parts) for (const k of part.col) if (!keys.includes(k)) keys.push(k);
  const data = new Uint8Array(keys.length * 4);
  // the hex colours are sRGB; THREE.Color converts them to linear, so write the sRGB bytes back
  keys.forEach((k, i) => { const c = new THREE.Color(colours[k] || '#ff00ff').convertLinearToSRGB(); data.set([Math.round(c.r * 255), Math.round(c.g * 255), Math.round(c.b * 255), 255], i * 4); });
  const tex = new THREE.DataTexture(data, keys.length, 1, THREE.RGBAFormat); tex.needsUpdate = true;
  // merge the parts; each vertex skinned to its part's bone
  const bones = body.skeleton.bones, P = [], U = [], SI = [], SW = [], I = []; let base = 0;
  for (const { part, bone } of parts) {
    const bi = bones.findIndex(b => b.name === bone); if (bi < 0) throw new Error('cast3d: no bone ' + bone);
    for (let i = 0; i < part.pos.length; i++) P.push(part.pos[i]);
    for (const k of part.col) { U.push((keys.indexOf(k) + 0.5) / keys.length, 0.5); SI.push(bi, 0, 0, 0); SW.push(1, 0, 0, 0); }
    for (const v of part.idx) I.push(v + base); base += part.col.length;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(SW, 4));
  g.setIndex(I); g.computeVertexNormals(); weldNormals(g);
  const mat = opts.toon ? opts.toon(tex) : new THREE.MeshToonMaterial({ map: tex });
  const mesh = new THREE.SkinnedMesh(g, mat), hull = opts.hull ? new THREE.SkinnedMesh(g, opts.hull) : null;
  const group = new THREE.Group(); group.name = 'cast_' + [spec.kind, ...(spec.with || []).map(w => w.kind)].join('+');
  for (const m of [mesh, hull]) { if (!m) continue; m.frustumCulled = false; m.bind(body.skeleton, body.bindMatrix); group.add(m); }
  group.userData = { tris: I.length / 3, calls: hull ? 2 : 1, dispose() { g.dispose(); tex.dispose(); mat.dispose(); if (group.parent) group.parent.remove(group); } };
  return group;
}
