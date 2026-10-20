// Racquet impact physics. Pure JS, no DOM, deterministic.
// Model (after Brody and Cross): the ball meets the strings at an impact point (u along the long axis, + toward the tip;
// v across it, + toward the top edge). The racquet acts there with an effective mass Me from its mass, balance, swingweight
// and twistweight. Apparent COR e_A = (e Me - m) / (Me + m). Outgoing speed = e_A v_in + (1 + e_A) V_n, with V_n the
// racquet's speed at the impact point along the face normal. Spin comes from the racquet's speed along the face (the
// swing path brushing up or down the ball) plus part of the incoming spin, through the string grip.
(function (root) {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RPM = Math.PI / 30, DEG = Math.PI / 180;

  // build the physical racquet from its spec sheet plus the string setup
  function kitFrom(C, id, stringsId, tension) {
    const RC = C.racquet, R = C.racquets[id] || C.racquets[C.defaultRacquet], St = C.strings[stringsId] || C.strings[C.defaultStrings];
    const T = clamp(tension ?? C.defaultTension, RC.tensionMin, RC.tensionMax);
    const M = R.mass / 1000, bal = R.balance / 1000, L = R.length || 0.686;
    const Icm = R.sw / 1e4 - M * Math.pow(bal - 0.10, 2);              // swingweight is measured about an axis 10 cm from the butt
    const Ip = R.tw / 1e4;                                              // twistweight: inertia about the long axis
    const area = R.head * 6.4516e-4, b = Math.sqrt(area / (Math.PI * RC.headAspect)), a = RC.headAspect * b; // head ellipse semi-axes
    const headC = L - a - 0.012;                                        // head centre, metres from the butt
    const dT = RC.tensionRef - T;                                       // looser than the reference = positive
    const eBS = St.e + RC.ePerLb * dT;                                  // ball-on-strings COR
    const grip = St.grip * (1 + 0.12 * (19 - R.crosses) - 0.06 * (R.mains - 16)) * (1 + RC.gripPerLb * dT) * Math.pow(R.head / 100, 0.2);
    const vib = RC.vibK * clamp(1 - (R.ra - 55) / 30, 0.2, 1);          // frame energy loss away from the node: stiffer frames lose less
    const control = St.control * (1 - RC.controlPerLb * dT) * Math.pow(100 / R.head, 0.35);
    const vSwing = RC.vSwingRef * Math.pow(RC.swRef / R.sw, RC.swExp);  // lighter swingweight = faster swing for the same effort
    const kit = { id, name: R.name, stringsId: stringsId || C.defaultStrings, stringsName: St.name, tension: T, M, bal, Icm, Ip, a, b, headC, eBS, grip, vib, control, vSwing,
      pickup: Math.pow(R.sw / RC.swRef, 0.7), launchBias: RC.launchPerLb * dT * DEG, spec: R };
    // the best power spot for a typical rally ball, the sweet zone around it, and legacy summary numbers for the menu bars
    let best = -1, bestU = 0; for (let u = -0.12; u <= 0.12; u += 0.004) { const o = strike(C, kit, { V: 17, beta: 0.3, vin: 25, u, v: 0 }); if (o.vOut > best) { best = o.vOut; bestU = u; } }
    kit.bestU = bestU;
    let lo = bestU, hi = bestU; while (lo > -a && strike(C, kit, { V: 17, beta: 0.3, vin: 25, u: lo, v: 0 }).vOut >= best * 0.96) lo -= 0.004; while (hi < a && strike(C, kit, { V: 17, beta: 0.3, vin: 25, u: hi, v: 0 }).vOut >= best * 0.96) hi += 0.004;
    kit.sweetR = (hi - lo) / 2; kit.headR = b;
    const ref = strike(C, kit, { V: kit.vSwing * 0.75, beta: 0.3, vin: 25, u: bestU, v: 0 });
    kit.power = ref.vOut / 33; kit.spin = grip; kit.stability = Math.sqrt((Ip / 0.00146) * (Icm / 0.0160)); kit.scatter = 1 / control; kit.eAmax = ref.eA;
    return kit;
  }

  // effective mass and apparent COR at impact point (u, v)
  function impact(C, kit, u, v) {
    const RC = C.racquet, m = C.ball.m, bImp = kit.headC + u - kit.bal;
    const Me = 1 / (1 / kit.M + bImp * bImp / kit.Icm + v * v / kit.Ip);
    const off = (u - RC.nodeU) / kit.a, bed = (u / kit.a) ** 2 + (v / kit.b) ** 2; // the bed is liveliest in the middle, where the strings are longest
    const e = kit.eBS * (1 - kit.vib * off * off) * (1 - RC.bedK * Math.min(1, bed));
    const inHead = (u / kit.a) ** 2 + (v / kit.b) ** 2 <= 1;
    return { Me, e, eA: (e * Me - m) / (Me + m), inHead };
  }

  // one strike. V = head speed at the head centre, beta = swing path angle against the face normal (+ brushing up = topspin),
  // vin = incoming ball speed, spinIn = incoming spin rpm (topspin +), u/v = impact point. Returns pace, spin and face errors.
  function strike(C, kit, o) {
    const RC = C.racquet, r = C.ball.r, m = C.ball.m, I = impact(C, kit, o.u || 0, o.v || 0);
    const Vu = o.V * (1 + (o.u || 0) / RC.swingR);                      // the head is faster toward the tip
    const Vn = Vu * Math.cos(o.beta), Vt = Vu * Math.sin(o.beta), vin = o.vin || 0;
    const vOut = I.eA * vin + (1 + I.eA) * Vn;
    const spinSurf = (o.spinIn || 0) * RPM * r;                          // the incoming spin is reversed by the strings and partly returned
    const w = RC.spinK * kit.grip * 0.6 * (Vt + Math.sign(o.beta || 1) * RC.spinInShare * Math.abs(spinSurf)) / r;
    // twist: an off-axis hit turns the face about the handle (v>0, toward the top edge, opens it: the ball goes higher);
    // an impact toward the tip pushes the ball a little, toward the throat pulls it
    const J = m * (1 + I.eA) * (vin + Vn);
    const dElev = RC.twistK * J * (o.v || 0) / kit.Ip, dAz = -RC.pushK * J * ((o.u || 0) - kit.bestU) / kit.Icm;
    return { vOut, rpm: w / RPM, eA: I.eA, Me: I.Me, inHead: I.inHead, dElev, dAz };
  }

  const API = { kitFrom, impact, strike };
  if (typeof module !== 'undefined') module.exports = API; else root.SmashRacquet = API;
})(this);
