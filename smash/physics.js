// Deterministic tennis ball physics. Pure JS, no DOM. Same inputs => same result.
// Ball state: { x, y, z, vx, vy, vz, wx, wy, wz } (w = spin vector, rad/s).
(function (root) {
  const RPM = Math.PI / 30, DEG = Math.PI / 180;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // net height at lateral position x (linear sag from the sticks to the centre strap); beyond the sticks there is no net
  function netH(C, x) { const K = C.court, ax = Math.abs(x); return ax > K.stickX ? 0 : K.netH + (K.postH - K.netH) * ax / K.stickX; }

  // semi-implicit Euler on drag + Magnus + gravity
  function integrate(C, B, dt) {
    const Bc = C.ball, v = Math.hypot(B.vx, B.vy, B.vz) || 1e-9;
    let ax = -Bc.kDrag * v * B.vx, ay = -Bc.kDrag * v * B.vy, az = -Bc.kDrag * v * B.vz - C.g;
    const w = Math.hypot(B.wx, B.wy, B.wz);
    if (w > 1e-6) {
      const S = Bc.r * w / v, CL = Math.min(Bc.liftCap, S / (Bc.liftA + Bc.liftB * S));
      const cx = B.wy * B.vz - B.wz * B.vy, cy = B.wz * B.vx - B.wx * B.vz, cz = B.wx * B.vy - B.wy * B.vx, cn = Math.hypot(cx, cy, cz);
      if (cn > 1e-9) { const a = Bc.kLift * CL * v * v / cn; ax += a * cx; ay += a * cy; az += a * cz; }
    }
    B.vx += ax * dt; B.vy += ay * dt; B.vz += az * dt;
    B.x += B.vx * dt; B.y += B.vy * dt; B.z += B.vz * dt;
    const k = 1 - Bc.spinDecay * dt; B.wx *= k; B.wy *= k; B.wz *= k;
  }

  // bounce: vertical COR + sliding friction that grips once the contact patch stops slipping (hollow sphere, I = alpha m r^2)
  function bounce(C, B, sf) {
    const r = C.ball.r, a = C.ball.alpha, vzIn = B.vz;
    const e = sf.e * (1 - sf.eSpeed * Math.min(1, -vzIn / 20));
    const ux = B.vx - r * B.wy, uy = B.vy + r * B.wx, u = Math.hypot(ux, uy); // contact-point slip velocity
    const Jn = (1 + e) * -vzIn, vin = Math.hypot(B.vx, B.vy, B.vz);
    B.vz = -e * vzIn;
    let grip = false;
    if (u > 1e-6) {
      const Jstop = u * a / (1 + a), Jt = Math.min(sf.mu * Jn, Jstop); grip = Jt >= Jstop - 1e-9;
      const nx = ux / u, ny = uy / u;
      B.vx -= nx * Jt; B.vy -= ny * Jt;
      B.wx += -ny * Jt / (a * r); B.wy += nx * Jt / (a * r);
    }
    if (sf.keep != null && sf.keep !== 1) { B.vx *= sf.keep; B.vy *= sf.keep; } // the court's give: a soft top (clay) takes pace off every ball, gripped or not (keep = share of the pace kept; 1 when unset)
    B.z = r;
    return { vin, vout: Math.hypot(B.vx, B.vy, B.vz), angOut: Math.atan2(B.vz, Math.hypot(B.vx, B.vy)), grip };
  }

  // one tick: integrate, then net crossing, then ground. Returns an event or null.
  // fences: the ball rebounds softly off the back and side fences
  function fence(C, B) {
    const K = C.court; let hit = false;
    if (Math.abs(B.x) > K.fenceX) { B.x = Math.sign(B.x) * K.fenceX; B.vx = -B.vx * K.fenceE; B.vy *= 0.6; B.vz *= 0.6; hit = true; }
    if (Math.abs(B.y) > K.fenceY) { B.y = Math.sign(B.y) * K.fenceY; B.vy = -B.vy * K.fenceE; B.vx *= 0.6; B.vz *= 0.6; hit = true; }
    if (hit) { B.wx *= 0.3; B.wy *= 0.3; B.wz *= 0.3; if (B.z <= C.ball.r && B.vz === 0) B.vz = 0; }
    return hit ? { type: 'fence', x: B.x, y: B.y, v: Math.hypot(B.vx, B.vy, B.vz) } : null;
  }

  // one tick: integrate, then net crossing, then ground, then fences. Returns an event or null.
  function stepBall(C, B, dt, sf, opts) {
    if (B.z <= C.ball.r && B.vz === 0) { // rolling: friction only
      const vh = Math.hypot(B.vx, B.vy); if (vh > 0) { const nv = Math.max(0, vh - sf.mu * 2.5 * dt); B.vx *= nv / vh; B.vy *= nv / vh; }
      const py = B.y; B.x += B.vx * dt; B.y += B.vy * dt; B.z = C.ball.r;
      if (!(opts && opts.noNet) && (py > 0) !== (B.y > 0) && py !== 0 && Math.abs(B.x) < C.court.stickX) { B.y = Math.sign(py) * 0.05; B.vy = -B.vy * C.court.netGive; B.vx *= 0.5; return { type: 'net', x: B.x, z: B.z, v: vh }; }
      return fence(C, B);
    }
    const py = B.y, px = B.x, pz = B.z;
    integrate(C, B, dt);
    let ev = null;
    if (!(opts && opts.noNet) && (py > 0) !== (B.y > 0) && py !== 0) {
      const f = py / (py - B.y), xc = px + (B.x - px) * f, zc = pz + (B.z - pz) * f, h = netH(C, xc), r = C.ball.r;
      if (h > 0 && zc - r < h) {
        const d = (zc - h) / r, v = Math.hypot(B.vx, B.vy, B.vz); // where the ball meets the tape: +1 = skims the top, -1 = a full ball into the band
        if (d > -0.5) { // net cord: the tape kicks it up; the higher it catches, the more forward pace it keeps (over or back, physics decides)
          const keep = -0.15 + 0.7 * clamp((d + 0.5) / 1.5, 0, 1); // caught low on the ball: the tape stops it or pushes it back; caught high: it rolls over
          B.vx *= 0.5; B.vy *= keep; B.vz = Math.abs(B.vz) * 0.25 + 0.5 + 1.4 * (1 - Math.abs(d - 0.25)); B.wx *= 0.3; B.wy *= 0.3; B.wz *= 0.3;
          ev = { type: 'cord', x: xc, z: zc, v };
        } else { // into the net: the mesh gives, the ball drops on the hitter's side
          B.y = Math.sign(py) * 0.06; B.x = xc; B.z = zc; B.vy = -B.vy * C.court.netGive; B.vx *= 0.4; B.vz = B.vz * 0.3 + 0.3; B.wx = B.wy = B.wz = 0;
          ev = { type: 'net', x: xc, z: zc, v };
        }
      }
    }
    if (B.z <= C.ball.r && B.vz < 0) {
      const bx = B.x, by = B.y, info = bounce(C, B, sf);
      if (Math.abs(B.vz) < 0.25) { B.vz = 0; } // rolling from here
      ev = { type: 'bounce', x: bx, y: by, ...info, also: ev };
    }
    const fe = fence(C, B);
    return fe && !ev ? fe : ev;
  }

  // launch from a contact point with azimuth (world, CCW from +x), elevation, speed, topspin rpm (negative = backspin), sidespin rpm (positive curves left / CCW)
  function launch(C, P0, az, elev, speed, topRpm, sideRpm) {
    const ch = Math.cos(elev), dx = Math.cos(az), dy = Math.sin(az), w = (topRpm || 0) * RPM;
    return { x: P0.x, y: P0.y, z: P0.z, vx: speed * ch * dx, vy: speed * ch * dy, vz: speed * Math.sin(elev), wx: -dy * w, wy: dx * w, wz: (sideRpm || 0) * RPM };
  }

  // first ground contact, net ignored (pure geometry for the solver)
  function landNoNet(C, B0) {
    const B = { ...B0 }, dt = 1 / C.hz;
    for (let n = 0; n < C.hz * 8; n++) { integrate(C, B, dt); if (B.z <= C.ball.r && B.vz < 0) return { x: B.x, y: B.y, t: n * dt }; }
    return { x: B.x, y: B.y, t: 8 };
  }
  // clearance over the net (metres above the tape, ball bottom); +Infinity if it never crosses
  function netClear(C, B0) {
    const B = { ...B0 }, dt = 1 / C.hz;
    for (let n = 0; n < C.hz * 4; n++) {
      const py = B.y, pz = B.z; integrate(C, B, dt);
      if ((py > 0) !== (B.y > 0)) { const f = py / (py - B.y), zc = pz + (B.z - pz) * f, xc = B.x; const h = netH(C, xc); return h > 0 ? zc - C.ball.r - h : Infinity; }
      if (B.z <= C.ball.r && B.vz < 0) return -Infinity; // landed before the net
    }
    return Infinity;
  }

  // Aim a shot: find the elevation (or, with opts.elev, the speed) that lands on target, with a sidespin/drag azimuth correction.
  // If that path hits the net, take the lowest elevation that clears it (the ball then lands deeper: hit hard and flat at a short target and it goes long).
  function aimShot(C, P0, target, speed, topRpm, sideRpm, opts) {
    opts = opts || {};
    let az = Math.atan2(target.y - P0.y, target.x - P0.x);
    const D = Math.hypot(target.x - P0.x, target.y - P0.y);
    const along = (a, el, sp) => { const L = landNoNet(C, launch(C, P0, a, el, sp, topRpm, sideRpm)); const ex = L.x - P0.x, ey = L.y - P0.y; return { d: ex * Math.cos(a) + ey * Math.sin(a), lat: -ex * Math.sin(a) + ey * Math.cos(a) }; };
    let elev = opts.elev != null ? opts.elev : 0, sp = speed, forced = false, short = false;
    for (let it = 0; it < 2; it++) {
      if (opts.elev != null) { // solve speed (lobs)
        let lo = C.hit.vLobMin, hi = 45;
        if (along(az, elev, hi).d < D) { sp = hi; short = true; }
        else for (let k = 0; k < 22; k++) { const m = (lo + hi) / 2; if (along(az, elev, m).d < D) lo = m; else hi = m; sp = (lo + hi) / 2; }
      } else { // solve elevation on the low branch
        let best = -1e9, peak = 0;
        for (let th = -30; th <= 55; th += 5) { const d = along(az, th * DEG, sp).d; if (d > best) { best = d; peak = th * DEG; } }
        let lo = -30 * DEG, hi = peak;
        if (D >= best) { elev = peak; short = true; }
        else if (along(az, lo, sp).d >= D) elev = lo;
        else { for (let k = 0; k < 24; k++) { const m = (lo + hi) / 2; if (along(az, m, sp).d < D) lo = m; else hi = m; } elev = (lo + hi) / 2; }
        if (it === 1 && netClear(C, launch(C, P0, az, elev, sp, topRpm, sideRpm)) < 0.02) { // net in the way: lift it
          let a = elev, b = peak;
          if (netClear(C, launch(C, P0, az, b, sp, topRpm, sideRpm)) >= 0.02) { for (let k = 0; k < 16; k++) { const m = (a + b) / 2; if (netClear(C, launch(C, P0, az, m, sp, topRpm, sideRpm)) < 0.02) a = m; else b = m; } elev = b; forced = true; }
        }
      }
      const r = along(az, elev, sp); if (it === 0) az -= Math.atan2(r.lat, Math.max(1, D));
    }
    return { az, elev, speed: sp, forced, short };
  }

  // full flight for prediction, rules and the lab: samples every `every` ticks plus every event
  function flight(C, B0, sf, opts) {
    opts = opts || {};
    const B = { ...B0 }, dt = 1 / C.hz, every = opts.every || 1, maxB = opts.maxBounces ?? 2, maxT = opts.maxT || 6;
    const pts = [[0, B.x, B.y, B.z, B.vx, B.vy, B.vz, 0]], events = []; let bounces = 0;
    for (let n = 1; n <= maxT * C.hz; n++) {
      const ev = stepBall(C, B, dt, sf, opts);
      if (n % every === 0 || ev) pts.push([n * dt, B.x, B.y, B.z, B.vx, B.vy, B.vz, bounces + (ev && ev.type === 'bounce' ? 1 : 0)]);
      if (ev) { if (ev.also) events.push({ ...ev.also, n, t: n * dt }); events.push({ ...ev, also: undefined, n, t: n * dt }); if (ev.type === 'bounce' && ++bounces >= maxB) break; }
      if (B.z <= C.ball.r && B.vz === 0 && Math.hypot(B.vx, B.vy) < 0.05) break;
    }
    return { pts, events, end: { ...B } };
  }

  const API = { RPM, DEG, clamp, netH, integrate, bounce, stepBall, launch, landNoNet, netClear, aimShot, flight };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashPhysics = API;
})(this);
