// How the jumper walks out a landing: steps, planted feet, hips against shoulders, lean, recovery. window.Gait
// Used by ra1.html and class/world.js. For the eye only: it never changes a flight, a landing or a score, and it is not a drill.
//
// Gait.land(o) works the whole landing out once, from touchdown to standing or kneeling. at(T) gives the body T seconds after touchdown.
// Meters and radians. x is forward from the touchdown point, z to the right, heights from the ground. Yaw: right is +. Lean: forward is +.
// Every number in here is an estimate for a natural look and free to tune.
window.Gait = (() => {
  const cl = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, sm = x => (x = cl(x), x * x * (3 - 2 * x)), ease = (a, b, x) => sm((x - a) / (b - a)), mix = (a, b, k) => a + (b - a) * k;
  // the jumper of the model: ankle height, hip height when standing, ball and heel measured from the ankle, half the width of the hips, reach of a leg
  const BODY = { ankle: .098, hip: .885, ball: .125, heel: .075, wide: .1, leg: .8 }, HZ = 120;

  // where the ankle is when the foot is tilted by p (toes up is +) and rolls over its heel or its ball, for a foot planted at c
  const roll = (c, p) => { const k = Math.cos(p), s = Math.sin(p), A = BODY.ankle, B = BODY.ball, H = BODY.heel; return p < 0 ? [c + B - B * k - A * s, -B * s + A * k] : [c - H + H * k - A * s, H * s + A * k] };

  // v: speed over the ground in m/s (minus is backward), vs: how hard the touchdown was, lead: the foot that touches first (0 left, 1 right),
  // turn: how far to turn round at the end, kneel: 1 goes down on one knee, start: height of the hips at touchdown
  function land(o) {
    const G = { v: 1.9, vs: 1, lead: 1, turn: 0, kneel: 0, start: .84, lean: -.04, ...o }, v0 = cl(G.v, -1.2, 3.6), a = Math.abs(v0), way = v0 < 0 ? -1 : 1;
    const Ts = .8 + .42 * a, N = 1.25, X = T => T <= 0 ? v0 * T : v0 * Ts / (N + 1) * (1 - Math.pow(1 - cl(T / Ts), N + 1)), V = T => T <= 0 ? v0 : v0 * Math.pow(1 - cl(T / Ts), N), XE = X(Ts);

    // ---- the footfalls. A foot comes down ahead of the body, about where the body will be half a step later, and further ahead to brake
    const F = [[], []], put = (i, t, x, q) => F[i].push({ t, x, z: (i ? 1 : -1) * BODY.wide, yaw: 0, hit: 0, ...q });
    let i = G.lead, t = .07, n = 0;
    put(i, 0, .11 + .07 * v0); put(1 - i, t, X(t) + .03 + .05 * v0);
    for (; n < 12; n++) {
      const p = cl(.5 - .055 * Math.abs(V(t)), .3, .5) * (n ? 1 : .86);
      if ((XE - X(t + p * .6)) * way < .07) break;
      t += p; i = 1 - i; put(i, t, X(t) + V(t) * (.5 * p + .05) + .02 * way, { hit: .26 * cl(V(t) / 1.2) });
    }
    // ---- the end: a last step to stand square, a turn on the spot, or down on one knee
    const psi = [0, 1], down = [1e3, 1e3 + 1]; let rear = -1, ex = 0, exT = [0, 1];
    if (G.kneel) {
      const front = 1 - i, back = F[i][F[i].length - 1]; rear = i; t += .74; put(front, t, back.x + .84, { hit: .12 });
      ex = back.x + .53 - XE; exT = [t - .68, t + .34]; down[0] = t - .5; down[1] = t + .85;
    } else {
      i = 1 - i; t += .5; put(i, t, XE + .02);
      if (G.turn) {
        const s = G.turn > 0 ? 1 : 0; psi[0] = t + .15; psi[1] = t + 1.35;
        for (const [f, at, w] of [[s, t + .62, .75], [1 - s, t + 1.14, 1], [s, t + 1.62, 1]]) { const y = G.turn * w, d = f ? 1 : -1; put(f, at, XE - Math.sin(y) * d * BODY.wide + .02, { z: Math.cos(y) * d * BODY.wide, yaw: y }) }
        t += 1.62;
      } else { i = 1 - i; const c = F[i][F[i].length - 1]; if (Math.abs(c.x - XE) > .14) { t += .5; put(i, t, XE - .03) } }
    }
    const end = Math.max(t, down[1] > 900 ? 0 : down[1]) + 1.4, bx = T => X(T) + (ex ? ex * ease(exT[0], exT[1], T) : 0);
    // a foot leaves the ground in time for its next step, or as soon as it is too far behind the body
    for (const L of F) for (let k = 0; k < L.length - 1; k++) {
      const c = L[k], q = L[k + 1], len = Math.min(.42, .64 * (q.t - c.t)); c.off = q.t - len;
      for (let T = c.t + .03; T < c.off; T += 1 / HZ) if (Math.abs(bx(T) - c.x - .03) > .37) { c.off = T; break }
      c.off = cl(c.off, c.t + .02, q.t - .16); c.go = cl(Math.abs(q.x - c.x) / .5, .15, 1);
    }
    // one foot at time T: place of the ankle, tilt, turn, and 1 while it is planted. Between two steps the planted point does not move at all
    const foot = (i, T) => {
      const L = F[i]; let k = 0; while (k < L.length - 1 && L[k + 1].t <= T) k++;
      const c = L[k], q = L[k + 1], tip = -.62 * (c.go || 0);
      if (q && T > c.off) {                                                        // through the air, from toe-off to the next heel strike
        const u = cl((T - c.off) / (q.t - c.off)), e = sm(u), A = roll(c.x, tip), B = roll(q.x, q.hit), lift = (.05 + .07 * c.go + .03 * cl(a / 3)) * Math.pow(Math.sin(Math.PI * Math.pow(u, .85)), 1.1);
        return [mix(A[0], B[0], e), mix(A[1], B[1], e) + lift, mix(c.z, q.z, e), mix(tip, q.hit, ease(.12, .9, u)) - .22 * c.go * Math.sin(Math.PI * cl(u * 2)), mix(c.yaw, q.yaw, e), 0];
      }
      let p = c.hit * (1 - ease(c.t, c.t + .1, T));                                // heel, then flat
      if (q) p += tip * Math.pow(cl((T - c.off + .2) / .2), 1.6);                   // heel up, over the ball
      else if (i === rear) p -= ease(down[0], down[1], T);                          // the foot behind the kneeling jumper stands on its toes
      const A = roll(c.x, p); return [A[0], A[1], c.z, p, c.yaw, 1];
    };

    // ---- the body, worked out in small steps. Parts that hang on others follow late and swing past a little (overlap)
    const M = Math.ceil(end * HZ) + 1, S = [], hard = cl(.055 + .06 * G.vs + .02 * a, .06, .36), sp = () => [0, 0], w = { lean: [G.lean, 0], side: sp(), pel: sp(), chest: sp(), arm: sp(), head: sp(), gear: null, roll: sp() };
    const go = (s, to, k, z) => { const h = 1 / HZ; s[1] += ((to - s[0]) * k * k - 2 * z * k * s[1]) * h; s[0] += s[1] * h; return s[0] };
    for (let k = 0; k < M; k++) {
      const T = k / HZ, f = [foot(0, T), foot(1, T)], b = bx(T), kn = ease(down[0], down[1], T), sq = T < .15 ? Math.sin(Math.PI / 2 * T / .15) : Math.exp(-(T - .15) * 3) * (1 + .5 * (T - .15));
      let H = mix(G.start, BODY.hip, ease(.2, .9, T)) - hard * sq; H = mix(H, .5, kn);
      for (const q of f) { const d = q[0] - b, r = BODY.leg * BODY.leg - d * d; H = Math.min(H, q[1] + Math.sqrt(Math.max(.02, r))) }      // never higher than both legs can reach
      S.push({ T, x: b, H, f, kn, sq, V: V(T), y: G.turn * ease(...psi, T) });
    }
    for (let r = 0; r < 2; r++) { const q = S.map(s => s.H), R = 4; S.forEach((s, k) => { if (k < R) return; let m = 0; for (let j = -R; j <= R; j++) m += q[Math.min(M - 1, k + j)]; s.H = m / (2 * R + 1) }) }
    for (const s of S) {
      const [L, R] = s.f, gap = (R[0] - L[0]) * (1 - .55 * s.kn), on = cl(Math.abs(s.V) / 1.1);
      s.lean = go(w.lean, .05 * s.V * on + hard * s.sq * 1.15 + .2 * s.kn, 10, .42);            // folds forward as the knees take the shock, then comes up past straight
      s.z = go(w.side, .034 * (R[5] - L[5]) * (1 - s.kn), 11, .8);                               // weight over the foot that stands
      s.roll = go(w.roll, .05 * (R[5] - L[5]) * (1 - s.kn), 12, .5);
      s.pel = go(w.pel, cl(-.42 * gap, -.26, .26), 26, .8);                                      // the hips turn with the leading leg
      s.chest = go(w.chest, -.85 * s.pel, 13, .45);                                              // the shoulders turn against them, a little later
      s.arm = go(w.arm, cl(-gap / .6, -1, 1) * on, 11, .45);                                     // right arm forward with the left foot
      s.head = go(w.head, s.lean, 9, .6);                                                        // the head stays level, late
      if (!w.gear) w.gear = [s.H, 0]; go(w.gear, s.H, 17, .22); s.gear = cl(w.gear[0] - s.H, -.12, .12);   // loose gear bounces after each step
    }
    const K = ['x', 'H', 'z', 'lean', 'roll', 'pel', 'chest', 'arm', 'head', 'gear', 'y', 'kn', 'sq', 'V'];
    return { F, end, rear, stop: Ts, reach: bx(1e3), falls: F.flat().map(q => q.t).sort((a, b) => a - b),
      at(T) {
        const q = cl(T * HZ, 0, M - 1), k = Math.min(M - 2, Math.floor(q)), u = q - k, A = S[k], B = S[k + 1], r = {};
        for (const n of K) r[n] = mix(A[n], B[n], u);
        r.f = [foot(0, Math.max(0, T)), foot(1, Math.max(0, T))]; return r;
      } };
  }

  // Motion warping for a hand: the reach keeps its own shape (an arc, out and round), and the end of it is pulled onto the target, wherever that is now.
  // p: where the hand would be without the reach (changed), to: the target, k: 0 to 1, arc: [forward, up, out] in meters at the middle, s: side
  const warp = (p, to, k, arc = [.05, .02, .07], s = 1) => {
    if (k <= 0) return p; k = Math.min(1, k); const far = cl(p.distanceTo(to) / .45), b = Math.sin(Math.PI * k) * far;
    p.lerp(to, k); p.x += arc[0] * b; p.y += arc[1] * b; p.z += arc[2] * b * s; return p;
  };

  return { land, warp, BODY };
})();
