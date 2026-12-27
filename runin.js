// The run-in class: line of run, drift, standoff, indicated and true airspeed, dispersion, forward throw, release point.
// Shown in Lessons and in HARP. RunIn.strip draws the release diagram on the HARP Result screen.
//   const r = RunIn.mount(element, { plan, done, next });   r.show(i)
// plan() returns {exit, open, run, wv, wd, ias, T, n, gap, sod} from the HARP page (feet, degrees, knots, km/h, seconds,
// meters) or null. done() is called when every "Your turn" has been solved. The sums are the ones from the class notes
// (RA-1, Hi-5), the same as "Class notes" on the HARP page. Nothing here changes the HARP calculation.
window.RunIn = (() => {
  // ---- the sums, with no page access
  const KT = .514444, R = Math.PI / 180;
  const sig = kft => Math.pow(1 - 2.25577e-5 * kft * 304.8, 4.2559);                       // air density against sea level
  const calc = {
    sig, tas: (ias, kft) => Math.ceil(ias + ias * 1.75 / 100 * kft - 1e-9), ias: (tas, kft) => tas / (1 + .0175 * kft),   // the notes: 1.75 % for every 1,000 ft
    ms: v => Math.round(v * 5 / 18 * 10) / 10, disp: (v, n, s) => Math.round(calc.ms(v) * Math.max(0, n - 1) * s), thr: v => v <= 150 ? 150 : 300,
    along: (wv, wd, run) => -wv * Math.cos((wd - run) * R),                                // + pushes along the run, - is a headwind
    across: (wv, wd, run) => -wv * Math.sin((wd - run) * R),                               // + pushes to the right of the run
    ground: (tas, al, ac) => Math.sqrt(Math.max(0, tas * tas - ac * ac)) + al,
    kav: (k, a, v) => k * a * v,                                                           // meters
    glide: (a, sf, v) => Math.max(0, (a - sf) * (v + 22.6) / 36 * 1.85)                   // km
  };
  const n0 = x => Math.round(x).toLocaleString('en-US'), tens = x => n0(Math.round(x / 10) * 10), ft = k => n0(k * 1000), deg = x => String(((Math.round(x) % 360) + 360) % 360 || 360).padStart(3, '0') + '°';

  // ---- drawing
  const C = { ink: '#f4ede3', soft: '#bfb2a9', sand: '#e6c48f', sky: '#86b9dc', go: '#5bcb88', stop: '#ff6257', act: '#a92a4b', dark: '#0e0b0c' };
  const text = (c, s, x, y, col = C.ink, size = 16, al = 'left', disp = 0) => { c.font = `${disp ? 800 : 600} ${size}px ${disp ? '"Sofia Sans Extra Condensed","Arial Narrow"' : '"Sofia Sans",system-ui'},sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; const w = c.measureText(s).width, W = c.canvas.clientWidth, l = al === 'left' ? x : al === 'right' ? x - w : x - w / 2; x += Math.max(0, 6 - l) - Math.max(0, l + w - W + 6); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = '#0b0809e0'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y) };
  const line = (c, p, col, w = 3, dash) => { c.beginPath(); p.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.strokeStyle = col; c.lineWidth = w; c.lineCap = dash ? 'butt' : 'round'; c.lineJoin = 'round'; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]) };
  const arrow = (c, x, y, X, Y, col, w = 4) => { const a = Math.atan2(Y - y, X - x), h = w * 3.2; line(c, [[x, y], [X - Math.cos(a) * h * .7, Y - Math.sin(a) * h * .7]], col, w); c.beginPath(); c.moveTo(X, Y); for (const s of [2.6, -2.6]) c.lineTo(X + Math.cos(a + s) * h, Y + Math.sin(a + s) * h); c.closePath(); c.fillStyle = col; c.fill() };
  const dot = (c, x, y, r, col) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = col; c.fill() };
  const put = (c, x, y, a, k, f) => { c.save(); c.translate(x, y); c.rotate(a); c.scale(k, k); f(); c.restore() };
  // transport aircraft from above, nose to the right
  const top = (c, x, y, a, k = 1) => put(c, x, y, a, k, () => { c.fillStyle = C.ink; c.strokeStyle = '#0b0809'; c.lineWidth = 2; c.beginPath(); c.moveTo(30, 0); c.quadraticCurveTo(26, -5, 14, -5); c.lineTo(8, -5); c.lineTo(3, -34); c.lineTo(-5, -34); c.lineTo(-5, -5); c.lineTo(-22, -3); c.lineTo(-26, -13); c.lineTo(-31, -13); c.lineTo(-30, 0); c.lineTo(-31, 13); c.lineTo(-26, 13); c.lineTo(-22, 3); c.lineTo(-5, 5); c.lineTo(-5, 34); c.lineTo(3, 34); c.lineTo(8, 5); c.lineTo(14, 5); c.quadraticCurveTo(26, 5, 30, 0); c.closePath(); c.stroke(); c.fill() });
  // and from the side. d = -1 flies left
  const side = (c, x, y, d = 1, k = 1) => { c.save(); c.translate(x, y); c.scale(k * d, k); c.fillStyle = C.ink; c.strokeStyle = '#0b0809'; c.lineWidth = 2; c.beginPath(); c.moveTo(32, 2); c.quadraticCurveTo(26, -7, 14, -7); c.lineTo(-18, -6); c.lineTo(-28, -20); c.lineTo(-35, -20); c.lineTo(-31, -3); c.lineTo(-14, 7); c.lineTo(22, 7); c.quadraticCurveTo(31, 6, 32, 2); c.closePath(); c.stroke(); c.fill(); c.fillStyle = '#8f8580'; c.fillRect(-6, -10, 17, 4); c.restore() };
  const canopy = (c, x, y, k = 1, col = C.sand) => put(c, x, y, 0, k, () => { c.lineWidth = 2; c.strokeStyle = col; c.beginPath(); c.moveTo(-13, -17); c.lineTo(0, 0); c.lineTo(13, -17); c.stroke(); c.beginPath(); c.moveTo(-14, -16); c.quadraticCurveTo(0, -31, 14, -16); c.quadraticCurveTo(0, -23, -14, -16); c.fillStyle = col; c.fill(); dot(c, 0, 2, 3, C.ink) });
  const dz = (c, x, y, lab = 'DZ') => { c.beginPath(); c.arc(x, y, 15, 0, 7); c.strokeStyle = C.sand; c.lineWidth = 2.5; c.stroke(); line(c, [[x - 8, y], [x + 8, y]], C.sand, 4); line(c, [[x, y - 8], [x, y + 8]], C.sand, 4); if (lab) text(c, lab, x + 22, y, C.sand, 17) };
  // evenly scattered points, the same ones every time
  const sx = i => (i * .7548776662) % 1, sy = i => (i * .5698402910 + .13 * Math.sin(i * 12.9)) % 1;
  const vig = (c, W, H) => { const q = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .35, W / 2, H / 2, Math.hypot(W, H) * .58); q.addColorStop(0, '#05030800'); q.addColorStop(1, '#050308b0'); c.fillStyle = q; c.fillRect(0, 0, W, H) };
  // farmland at dusk, from above. Drawn once for each size
  let land = null;
  const fields = (c, W, H) => { const D = Math.min(2, devicePixelRatio || 1); if (!land || land.w !== W || land.h !== H) { land = Object.assign(document.createElement('canvas'), { width: W * D, height: H * D }); land.w = W; land.h = H; const g = land.getContext('2d'), P = ['#2b2a1c', '#33291d', '#26261d', '#3a2c20', '#2a2320', '#30301f', '#241f1e', '#3b3122']; g.scale(D, D); g.fillStyle = '#1c1816'; g.fillRect(0, 0, W, H); g.translate(W / 2, H / 2); g.rotate(-.2); const R0 = Math.hypot(W, H) / 2 + 30; let n = 3, y = -R0; while (y < R0) { const h = 46 + sx(n * 7) * 44; let x = -R0 - sy(n) * 60; while (x < R0) { const w = 52 + sx(n * 3 + 1) * 84; g.fillStyle = P[n * 5 % 8]; g.fillRect(x, y, w - 2, h - 2); g.strokeStyle = '#ffffff07'; g.lineWidth = 1; if (n % 3) for (let q = 5; q < h - 4; q += 5) { g.beginPath(); g.moveTo(x + 2, y + q); g.lineTo(x + w - 4, y + q); g.stroke() } x += w; n++ } y += h } g.setTransform(D, 0, 0, D, 0, 0); vig(g, W, H) } c.drawImage(land, 0, 0, W + 1, H + 1) };
  const dusk = (c, W, H, g) => { const q = c.createLinearGradient(0, 0, 0, g); q.addColorStop(0, '#12131f'); q.addColorStop(.55, '#33202e'); q.addColorStop(1, '#8a4430'); c.fillStyle = q; c.fillRect(0, 0, W, g); vig(c, W, g); c.fillStyle = '#171110'; c.fillRect(0, g, W, H - g); line(c, [[0, g], [W, g]], '#c98a5a', 1.5) };
  // wind shown as moving streaks. (ux, uy) is the direction it blows to
  const streaks = (c, W, H, ux, uy, v, t, top = 0) => { if (v < .5) return; const D = Math.hypot(W, H) + 80; for (let i = 0; i < 26; i++) { const a = sx(i + 1) * D - D / 2, b = (sy(i + 1) * D + t * v * 4.2) % D - D / 2, x = W / 2 + ux * b - uy * a, y = H / 2 + uy * b + ux * a, l = 8 + v * .9; if (y < top || y > H) continue; line(c, [[x, y], [x - ux * l, y - uy * l]], '#86b9dc55', 2) } };

  // a distance with its number and name under it
  const dim = (c, x, X, y, n, name, col = C.ink) => { line(c, [[x, y - 5], [x, y + 5]], col, 2); line(c, [[X, y - 5], [X, y + 5]], col, 2); line(c, [[x, y], [X, y]], col, 2); text(c, n, (x + X) / 2, y + 18, col, 20, 'center', 1); text(c, name, (x + X) / 2, y + 35, C.soft, 13, 'center') };
  const m0 = x => `${n0(x)} m`, kh = v => `${n0(v)} km/h`;

  // ---- the release diagram, like the sketch in the class notes: the DZ on the right, the aircraft flying left, into the wind
  function strip(c, W, H, d, t, still) {
    const g = 222, y = 126, Z = W - 28, haho = d.mode === 'haho', T = still ? .55 : Math.min(1, t % 8 / 6.8); dusk(c, W, H, g);
    [['On the dial (IAS)', d.ias, kh(d.ias), C.soft], ['True (TAS)', d.T, `${kh(d.T)} = ${d.ms} m/s`, C.sand]].forEach(([n, v, s, col], i) => { const Y = 18 + i * 30; text(c, n, 12, Y, col, 14); text(c, s, W - 12, Y, col, 19, 'right', 1); c.fillStyle = '#0006'; c.fillRect(12, Y + 10, W - 24, 5); c.fillStyle = col; c.fillRect(12, Y + 10, (W - 24) * v / Math.max(1, d.T, d.ias), 5) });
    arrow(c, 12, 84, 46, 84, C.sky, 4); text(c, `Wind ${d.wv} kt from ${deg(d.wd)}`, 54, 84, C.sky, 14); text(c, `Run ${deg(d.run)}`, W - 12, 84, C.sand, 19, 'right', 1);
    const n = Math.min(d.n, 14), xF = W * (haho ? .44 : .36), xL = d.n > 1 ? haho ? 68 : 40 : xF, th = haho ? 48 : Math.min(48, xF * .4), up = x => line(c, [[x, y], [x, g]], '#f4ede326', 1, [3, 5]);
    line(c, [[0, y], [W, y]], C.sand, 2, [10, 7]);
    // one jumper: forward with the aircraft, then down
    const O = haho ? y + 20 : y + 44, xO = W * .56, way = x => haho ? [[x, y], [x - th * .75, y + 5], [x - th, O], [Z, g]] : [[x, y], [x - th * .8, y + 8], [x - th, y + 20], [x - th + (xO - xF + th), O], [Z + x - xF, g]];
    const at = (p, q) => { const L = p.slice(1).map((b, i) => Math.hypot(b[0] - p[i][0], b[1] - p[i][1])); let s = L.reduce((a, b) => a + b, 0) * q, i = 0; while (i < L.length - 1 && s > L[i]) s -= L[i++]; const u = Math.min(1, s / (L[i] || 1)); return [p[i][0] + (p[i + 1][0] - p[i][0]) * u, p[i][1] + (p[i + 1][1] - p[i][1]) * u, i] };
    const A = way(xF), B = way(xL); if (haho && xL !== xF) line(c, B, '#e6c48f77', 2); line(c, A, C.sand, 2.5);
    if (haho) { up(xL - th); up(xL) } up(xF);
    for (let i = 0; i < n; i++) dot(c, n > 1 ? xF + (xL - xF) * i / (n - 1) : xF, y, i ? 3.5 : 5.5, i ? C.soft : C.go);
    side(c, xL - 6, y - 14, -1, .6); text(c, '1st jumper', xF + (haho ? -4 : 8), y - 16, C.go, 14);
    const j = at(A, T); j[2] < (haho ? 2 : 3) ? dot(c, j[0], j[1], 5, C.ink) : canopy(c, j[0], j[1] - 3, .85);
    c.fillStyle = C.sand; c.fillRect(Z - 14, g - 5, 28, 9); text(c, 'DZ', Z, g - 16, C.sand, 16, 'center');
    if (haho) {
      const a = 246; dim(c, xL - th, xL, a, m0(d.thr), 'Throw'); if (d.n > 1) dim(c, xL, xF, a, m0(d.disp), 'Dispersion'); dim(c, xF, Z, a, m0(d.rp), 'Release point to DZ', C.go);
      dim(c, xL - th, Z, 300, `${(d.sod / 1000).toFixed(d.sod % 1000 ? 1 : 0)} km`, 'Standoff (SOD), the farthest opening');
    } else {
      if (d.n > 1) { dim(c, xL, xF, 246, m0(d.disp), 'Dispersion') } dim(c, xF, Z, 246, m0(d.rp), 'Release point to DZ', C.go);
      dim(c, xF - th, xO, 300, m0(d.ff), 'Free-fall drift'); dim(c, xO, Z, 300, m0(d.cd), 'Canopy drift'); text(c, `Throw ${m0(d.thr)}`, xF - th - 6, y + 22, C.ink, 14, 'right');
    }
  }
  const words = d => `Release diagram. Aircraft ${kh(d.ias)} on the dial, ${kh(d.T)} true. ${d.n} jumpers, dispersion ${m0(d.disp)}. Forward throw ${m0(d.thr)}. ${d.mode === 'haho' ? `Standoff ${m0(d.sod)}.` : `Free-fall drift ${m0(d.ff)}, canopy drift ${m0(d.cd)}.`} Release point ${m0(d.rp)} from the DZ. The aircraft flies ${deg(d.run)}.`;
  // keeps a canvas sharp and moving while it is on screen. Returns the call that draws it again
  function live(cv, draw) {
    const c = cv.getContext('2d'), t0 = performance.now(); let raf = 0, vis = false;
    const paint = t => { raf = 0; const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1), w = Math.round(W * d), h = Math.round(H * d); if (!W) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h } c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W + 2, H + 2); draw(c, W, H, (t - t0) / 1000, UI.still); if (vis && !document.hidden && !UI.still) wake() };
    const wake = () => { if (!raf) raf = requestAnimationFrame(paint) };
    new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; if (vis) wake() }).observe(cv); new ResizeObserver(wake).observe(cv); document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(wake); return wake;
  }

  // ---- the nine pages. k: slider name -> [label, from, to, step, start, words]
  const kt = v => `${n0(v)} kt`, kf = v => `${ft(v)} ft`;
  const P = [
    { id: 'run', chip: 0, h: 'Line of run', say: 'The straight path the aircraft flies over the ground while the stick exits. Its direction is given in degrees.',
      more: ['Flying into the wind makes the aircraft slower over the ground, so the stick lands closer together.', 'Terrain, airspace or the shape of the DZ can decide another direction. The jumpmaster and crew choose it.'],
      k: { run: ['Direction of the run', 0, 355, 5, 60, deg] }, st: { wv: 15, wd: 300 },
      read(s) { const al = calc.along(s.wv, s.wd, s.run), gs = calc.ground(120, al, calc.across(s.wv, s.wd, s.run)); return [[kt(gs), 'over the ground'], [`${tens(gs * KT * 14)} m`, 'long: 8 jumpers, 2 s apart'], [Math.abs(al) < 1 ? 'None' : kt(Math.abs(al)), al > 0 ? 'wind from behind' : 'headwind']] },
      task: ['Turn the run into the wind.', s => Math.abs(((s.run - s.wd) % 360 + 540) % 360 - 180) <= 10, s => `Right. The wind comes from ${deg(s.wd)}, and so the run is ${deg(s.run)}.`],
      form: 'Speed over the ground = true airspeed, less the headwind. Stick length = speed over the ground × seconds between jumpers × jumpers less one. Here: 120 knots true, 8 jumpers, 2 seconds.',
      draw(c, W, H, s, t, still) {
        fields(c, W, H); const k = Math.min(W, H) / 2050, a = s.run * R, tk = [Math.sin(a), -Math.cos(a)], wa = (s.wd + 180) * R, w = [Math.sin(wa), -Math.cos(wa)], X = W / 2, Y = H / 2, d = s.wv ? 430 : 0, C0 = [X - w[0] * d * k, Y - w[1] * d * k];
        streaks(c, W, H, ...w, s.wv, still ? 0 : t); const far = W + H;
        line(c, [[C0[0] - tk[0] * far, C0[1] - tk[1] * far], [C0[0] + tk[0] * far, C0[1] + tk[1] * far]], C.sand, 2.5, [12, 8]); dz(c, X, Y);
        const ac = calc.across(s.wv, s.wd, s.run), gs = calc.ground(120, calc.along(s.wv, s.wd, s.run), ac) * KT, T = still ? 99 : t % 11, pos = T * 9 * gs / 28 * 3 - 1300 * gs / 60;
        for (let i = 0; i < 8; i++) { const e = gs * 2 * (i - 3.5), x = C0[0] + tk[0] * e * k, y = C0[1] + tk[1] * e * k, since = still ? 1 : Math.min(1, Math.max(0, (pos - e) / (gs * 26))); if (still || pos > e) { dot(c, x, y, 3.5, C.sand); const q = since * since * (3 - 2 * since), lx = x + w[0] * d * k * q, ly = y + w[1] * d * k * q; if (still) line(c, [[x, y], [lx, ly]], '#f4ede340', 1.5); dot(c, lx, ly, 5, C.ink) } }
        const at = still ? 700 : pos; top(c, C0[0] + tk[0] * at * k, C0[1] + tk[1] * at * k, a - Math.PI / 2 - Math.asin(Math.max(-1, Math.min(1, ac / 120))), .8);
        const L = Math.min(W, H) * .5 - 24; arrow(c, 40 - w[0] * 20, 44 - w[1] * 20, 40 + w[0] * 20, 44 + w[1] * 20, C.sky, 5); text(c, `Wind ${kt(s.wv)}`, 76, 36, C.sky, 17); text(c, `from ${deg(s.wd)}`, 76, 57, C.sky, 15); text(c, `Run ${deg(s.run)}`, W - 12, H - 20, C.sand, 24, 'right', 1); text(c, 'North up', 12, H - 18, C.soft, 14) } },

    { id: 'nose', chip: 1, sub: 'Aircraft', h: 'Drift of the aircraft', say: 'A crosswind pushes the aircraft off its line. The angle between where the nose points and where it really goes is the drift angle.',
      more: ['The crew turns the nose into the wind, so that the push and the turn cancel out.', 'The spotter sees this as the aircraft moving sideways over the ground.'],
      k: { w: ['Crosswind', 0, 40, 1, 25, kt], c: ['Turn the nose into the wind', 0, 20, 1, 0, v => v + '°'] }, st: {},
      off: s => Math.atan2(s.w - 120 * Math.sin(s.c * R), 120 * Math.cos(s.c * R)),
      read(s) { const o = this.off(s), v = (s.w - 120 * Math.sin(s.c * R)) * KT * 60; return [[`${n0(Math.abs(o / R + s.c))}°`, 'drift angle'], [Math.abs(v) < 60 ? 'On it' : `${tens(Math.abs(v))} m`, Math.abs(v) < 60 ? 'the planned line' : `${v > 0 ? 'downwind' : 'upwind'} of the line after 1 minute`]] },
      task: ['Turn the nose until the aircraft stays on its line.', s => s.w >= 10 && Math.abs(s.w - 120 * Math.sin(s.c * R)) * KT * 60 < 60, s => `Right. With ${kt(s.w)} across, the nose points ${s.c}° into the wind and the aircraft stays on the line.`],
      form: 'Sine of the drift angle = crosswind ÷ true airspeed. Here the aircraft flies at 120 knots true.',
      draw(c, W, H, s, t, still) {
        fields(c, W, H); streaks(c, W, H, 0, 1, s.w, still ? 0 : t); const y = H * .42, o = this.off(s), k = W / 3900, gs = Math.hypot(s.w - 120 * Math.sin(s.c * R), 120 * Math.cos(s.c * R)) * KT, L = gs * 60 * k, T = still ? .7 : t % 7 / 7;
        line(c, [[0, y], [W, y]], C.sand, 2.5, [12, 8]); text(c, 'Planned line', W - 12, y - 16, C.sand, 15, 'right');
        const x = 20 + Math.cos(o) * L * T, Y = y + Math.sin(o) * L * T, on = Math.abs(o) < .017; line(c, [[20, y], [x, Y]], on ? C.go : C.stop, 4);
        const n = -s.c * R; line(c, [[x, Y], [x + Math.cos(n) * 92, Y + Math.sin(n) * 92]], C.ink, 2, [4, 5]); line(c, [[x, Y], [x + Math.cos(o) * 92, Y + Math.sin(o) * 92]], on ? C.go : C.stop, 2, [4, 5]);
        if (o - n > .03) { c.beginPath(); c.arc(x, Y, 70, n, o); c.strokeStyle = C.ink; c.lineWidth = 3; c.stroke() } top(c, x, Y, n, .9);
        for (const q of [.2, .5, .8]) arrow(c, W * q, 12, W * q, 12 + 10 + s.w * .8, C.sky, 4); text(c, `Crosswind ${kt(s.w)}`, 12, H - 20, C.sky, 17); text(c, on ? 'On the line' : 'Off the line', W - 12, H - 22, on ? C.go : C.stop, 24, 'right', 1) } },

    { id: 'fall', chip: 1, sub: 'Jumper', h: 'Drift of the jumper', say: 'The wind carries you while you fall and while you hang under the canopy. So you exit upwind, and drift back to the DZ.',
      more: ['Under canopy you stay in the wind far longer, so most of the drift happens there.', 'This picture is drift alone, with no steering.'],
      k: { v: ['Average wind', 0, 25, 1, 15, kt], a: ['Opening height', 3, 8, .5, 4, kf], e: ['Exit this far upwind', 0, 6000, 50, 0, v => `${n0(v)} m`] }, st: {},
      D: s => [calc.kav(3, 12 - s.a, s.v), calc.kav(25, s.a, s.v)],
      read(s) { const [f, u] = this.D(s), m = f + u - s.e; return [[`${tens(f)} m`, 'in free fall'], [`${tens(u)} m`, 'under canopy'], [Math.abs(m) <= Math.max(60, .1 * (f + u)) ? 'On the DZ' : `${tens(Math.abs(m))} m`, Math.abs(m) <= Math.max(60, .1 * (f + u)) ? 'landing' : m > 0 ? 'past the DZ' : 'short of the DZ']] },
      task: ['Move the exit upwind until the jumper lands on the DZ.', s => { const D = calc.kav(3, 12 - s.a, s.v) + calc.kav(25, s.a, s.v); return s.v >= 5 && Math.abs(D - s.e) <= Math.max(60, .1 * D) }, s => `Right. The whole drift is ${tens(calc.kav(3, 12 - s.a, s.v) + calc.kav(25, s.a, s.v))} m, so that is how far upwind you exit.`],
      form: 'D = K × A × V, in meters. A is thousands of feet, V is knots. K is 3 in free fall and 25 under canopy. These K values are in the class notes for the RA-1 and Hi-5. Confirm them with the jumpmaster. Exit here is 12,000 ft.',
      draw(c, W, H, s, t, still) {
        const g = H - 46; dusk(c, W, H, g); streaks(c, W, g, 1, 0, s.v, still ? 0 : t, 30); const Z = W * .7, k = W * .6 / 6000, y = h => g - h / 12 * (g - 58), [f, u] = this.D(s), x0 = Z - s.e * k, x1 = x0 + f * k, x2 = x1 + u * k, T = still ? 1 : Math.min(1, t % 8 / 6.4);
        line(c, [[x0, y(12)], [x1, y(s.a)]], '#f4ede355', 2, [5, 6]); line(c, [[x1, y(s.a)], [x2, g]], '#e6c48f66', 2, [5, 6]); line(c, [[0, y(s.a)], [W, y(s.a)]], '#ffffff22', 1); text(c, `Opens ${kf(s.a)}`, 10, y(s.a) - 12, C.soft, 14);
        side(c, x0 - (still ? 0 : Math.min(1, t % 8 / 6.4) * 60), y(12) - 12, -1, .8); text(c, 'Exit', x0 - 12, y(12) + 16, C.ink, 15, 'right');
        const p = Math.min(1, T / .3), q = Math.max(0, (T - .3) / .7), jx = q ? x1 + (x2 - x1) * q : x0 + (x1 - x0) * p, jy = q ? y(s.a) + (g - y(s.a)) * q : y(12) + (y(s.a) - y(12)) * p; line(c, q ? [[x0, y(12)], [x1, y(s.a)], [jx, jy]] : [[x0, y(12)], [jx, jy]], C.sand, 3); q ? canopy(c, jx, jy - 3, 1) : dot(c, jx, jy, 5, C.ink);
        const ok = Math.abs(x2 - Z) <= Math.max(60, .1 * (f + u)) * k; c.fillStyle = C.sand; c.fillRect(Z - 16, g - 2, 32, 7); text(c, 'DZ', Z, g + 22, C.sand, 18, 'center'); if (T >= 1 || still) dot(c, x2, g, 6, ok ? C.go : C.stop);
        arrow(c, 12, 22, 22 + s.v * 2.4, 22, C.sky, 5); text(c, `Wind ${kt(s.v)}`, 12, 44, C.sky, 15) } },

    { id: 'stand', chip: 2, h: 'Standoff', say: 'How far from the DZ you can open and still reach it, with your glide and the wind. The notes call it SOD, standoff distance.',
      more: ['Open higher and you can stand off farther. A tailwind adds distance, a headwind takes it away.', 'Keep a safety height in hand for the pattern and the landing. Your unit SOP may use this word in its own way.'],
      k: { a: ['Opening height', 4, 24, .2, 8, kf], v: ['Wind toward the DZ', -10, 40, 1, 20, v => v < 0 ? `${-v} kt against you` : kt(v)], d: ['Standoff asked for', 4, 30, 1, 18, v => `${v} km`] }, st: {},
      read(s) { const D = calc.glide(s.a, 2, s.v), ok = D >= s.d; return [[`${D.toFixed(1)} km`, 'you can cover'], [ok ? kf((s.a - 2) * (1 - s.d / D)) : `${(s.d - D).toFixed(1)} km`, ok ? 'to spare above the safety height' : 'short of the DZ']] },
      task: ['The DZ is 18 km away with 20 knots behind you. Open high enough to reach it.', s => s.d >= 18 && s.v <= 20 && calc.glide(s.a, 2, s.v) >= s.d, s => `Right. From ${kf(s.a)} you reach a DZ ${s.d} km away and still have the safety height.`],
      form: 'D = (A − SF) × (22.6 + V) ÷ 36, in nautical miles (× 1.85 for km). A is the opening height and SF the safety height, in thousands of feet, V is knots, 22.6 is the average canopy speed. SF is 2, for the exit and the circuit. From the class notes, for the RA-1 and Hi-5. Confirm the figures with the jumpmaster.',
      draw(c, W, H, s, t, still) {
        const g = H - 46; dusk(c, W, H, g); streaks(c, W, g, s.v < 0 ? -1 : 1, 0, Math.abs(s.v), still ? 0 : t, 30); const Z = W * .87, k = W * .78 / 30, y = h => g - h / 24 * (g - 62), D = calc.glide(s.a, 2, s.v), ok = D >= s.d, x0 = Z - s.d * k, xe = ok ? Z : x0 + D * k, he = ok ? s.a - (s.a - 2) * s.d / D : 2, T = still ? 1 : Math.min(1, t % 8 / 6.4);
        line(c, [[0, y(2)], [W, y(2)]], C.stop, 1.5, [6, 6]); text(c, 'Safety height 2,000 ft', 8, y(2) - 12, '#ff9a92', 14); line(c, [[x0, y(s.a)], [xe, y(he)]], ok ? '#5bcb8866' : '#ff625766', 2, [5, 6]);
        const jx = x0 + (xe - x0) * T, jy = y(s.a + (he - s.a) * T); line(c, [[x0, y(s.a)], [jx, jy]], ok ? C.go : C.stop, 3.5); side(c, x0 - 22, y(s.a) - 20, 1, .7); canopy(c, jx, jy, 1.05); if (!ok && T >= 1) text(c, 'Too short', jx, jy - 48, C.stop, 22, 'center', 1);
        line(c, [[x0, g - 4], [x0, g + 12]], C.ink, 2); line(c, [[Z, g - 4], [Z, g + 12]], C.ink, 2); arrow(c, (x0 + Z) / 2, g + 8, Z - 3, g + 8, C.ink, 2.5); arrow(c, (x0 + Z) / 2, g + 8, x0 + 3, g + 8, C.ink, 2.5); text(c, `Standoff ${s.d} km`, (x0 + Z) / 2, g + 28, C.ink, 21, 'center', 1);
        c.fillStyle = C.sand; c.fillRect(Z - 13, g - 3, 26, 6); text(c, 'DZ', Z, g + 28, C.sand, 18, 'center'); s.v && (s.v > 0 ? arrow(c, 12, 22, 22 + s.v * 1.8, 22, C.sky, 5) : arrow(c, 22 - s.v * 2.4, 22, 12, 22, C.sky, 5)); text(c, s.v ? `Wind ${kt(Math.abs(s.v))}` : 'No wind', 12, 44, C.sky, 15) } },

    { id: 'ias', chip: 3, h: 'Indicated airspeed', say: 'What the dial in the cockpit shows. It feels the push of the air into a small tube, not the real speed.',
      more: ['High up the air is thin. It pushes less, so the dial shows less than the aircraft really flies.', 'The pilot flies by this number, because the wing feels the same push. IAS is the short form.'],
      k: { h: ['Height', 0, 30, .5, 0, kf], v: ['Real speed through the air', 100, 300, 5, 170, kh] }, st: {},
      read(s) { const i = calc.ias(s.v, s.h); return [[kh(i), 'on the dial'], [kh(s.v), 'really flown'], [`${n0(sig(s.h) * 100)} %`, 'of the air at sea level']] },
      task: ['Climb above 20,000 ft. Keep the real speed and watch the dial.', s => s.h >= 20, s => `Right. The aircraft still flies ${kh(s.v)}, but the dial shows only ${kh(calc.ias(s.v, s.h))}.`],
      form: 'IAS = TAS ÷ (1 + 1.75 ÷ 100 × A), with A in thousands of feet. This is the rule from the class notes turned around. Small errors of the instrument and its place on the aircraft are left out. The crew corrects for them.',
      draw(c, W, H, s, t, still) {
        const q = c.createLinearGradient(0, 0, 0, H), hi = s.h / 30; q.addColorStop(0, `rgb(${40 - 26 * hi},${52 - 34 * hi},${78 - 42 * hi})`); q.addColorStop(1, `rgb(${92 - 58 * hi},${70 - 44 * hi},${66 - 28 * hi})`); c.fillStyle = q; c.fillRect(0, 0, W, H);
        const r = Math.min(W * .235, H * .33, 150), cx = W - r - 14, cy = H * .5, E = cx - r - 26, y = H * .5, N = Math.round(120 * sig(s.h));
        for (let i = 0; i < N; i++) { const Y = 48 + sx(i + 1) * (H - 96), x = ((sy(i + 1) + 1) % 1 * (E + 20) + (still ? 0 : t * s.v * .9)) % (E + 20) - 10, inn = Math.abs(Y - y) < 13; dot(c, inn ? Math.min(x, E - 10 - (i % 5) * 4) : x, Y, 2.4, inn ? C.sand : '#86b9dc99') }
        c.fillStyle = '#0b0809'; c.fillRect(E - 62, y - 21, 90, 7); c.fillRect(E - 62, y + 14, 90, 7); c.fillRect(E + 20, y - 21, 8, 42); line(c, [[E + 28, y], [cx - r, y]], '#0b0809', 7); line(c, [[E - 62, y - 17.500], [E + 24, y - 17.500], [E + 24, y + 17.500], [E - 62, y + 17.500]], C.ink, 2); text(c, 'Tube', E - 20, y + 38, C.ink, 15, 'center'); text(c, sig(s.h) > .8 ? 'Thick air' : sig(s.h) > .55 ? 'Thinner air' : 'Thin air', 12, 24, C.sky, 24, 'left', 1); text(c, kf(s.h), 12, H - 20, C.ink, 20, 'left', 1);
        dot(c, cx, cy, r, '#070506'); c.lineWidth = 3; c.strokeStyle = '#5a4c4c'; c.beginPath(); c.arc(cx, cy, r - 1, 0, 7); c.stroke(); const A = v => (-225 + v / 300 * 270) * R; for (let v = 0; v <= 300; v += 10) { const a = A(v), M = v % 50 === 0; line(c, [[cx + Math.cos(a) * r * (M ? .76 : .83), cy + Math.sin(a) * r * (M ? .76 : .83)], [cx + Math.cos(a) * r * .9, cy + Math.sin(a) * r * .9]], C.ink, M ? 3 : 1.3); if (M) text(c, v, cx + Math.cos(a) * r * .58, cy + Math.sin(a) * r * .58, C.ink, r * .19, 'center', 1) }
        const a1 = A(s.v), a2 = A(calc.ias(s.v, s.h)); line(c, [[cx + Math.cos(a1) * r * .7, cy + Math.sin(a1) * r * .7], [cx + Math.cos(a1) * r * .98, cy + Math.sin(a1) * r * .98]], C.sand, 5); line(c, [[cx, cy], [cx + Math.cos(a2) * r * .84, cy + Math.sin(a2) * r * .84]], C.ink, 4.5); dot(c, cx, cy, r * .09, C.act); text(c, n0(calc.ias(s.v, s.h)), cx, cy + r * .52, C.ink, r * .32, 'center', 1); text(c, 'Real speed', cx, cy - r - 16, C.sand, 15, 'center') } },

    { id: 'tas', chip: 4, h: 'True airspeed', say: 'How fast the aircraft really moves through the air. Add the wind to it and you get the speed over the ground.',
      more: ['The rule: true speed is 1.75 % more than the dial for every 1,000 ft.', 'It sets the dispersion of the stick and the forward throw. TAS is the short form.'],
      k: { i: ['Speed on the dial', 100, 250, 5, 140, kh], h: ['Height', 0, 30, .5, 5, kf], w: ['Wind along the run', -40, 40, 5, -20, v => v ? `${Math.abs(v)} kt ${v < 0 ? 'headwind' : 'from behind'}` : 'None'] }, st: {},
      read(s) { const v = calc.tas(s.i, s.h), G = Math.max(0, v + s.w * 1.852); return [[kh(v), 'true'], [`${calc.ms(v)} m/s`, 'the same, for the dispersion'], [kh(G), 'over the ground']] },
      task: ['The dial shows 140 km/h. Find the height where the true speed is 170.', s => s.i === 140 && Math.abs(calc.tas(140, s.h) - 170) <= 1, s => `Right. At ${kf(s.h)}, 140 on the dial means ${kh(calc.tas(140, s.h))} true.`],
      form: 'TAS = IAS + (IAS × 1.75 ÷ 100) × A, with A in thousands of feet, rounded up to a whole km/h. Meters per second = km/h × 5 ÷ 18. Speed over the ground = TAS + wind along the run. The rule is from the class notes and is close to the standard atmosphere. On a hot day the true speed is a little higher.',
      draw(c, W, H, s, t, still) {
        const v = calc.tas(s.i, s.h), G = Math.max(0, v + s.w * 1.852), R3 = [['On the dial', s.i, C.soft, '#191415'], ['True, through the air', v, C.sand, '#231a1b'], ['Over the ground', G, C.go, '#191415']], h = H / 3, m = 460;
        R3.forEach(([n, x, col, bg], i) => { const y = h * i, L = W - 24, b = y + h - 22; c.fillStyle = bg; c.fillRect(0, y, W, h); text(c, n, 12, y + 22, col, 17); text(c, kh(x), W - 12, y + 25, col, 34, 'right', 1); c.fillStyle = '#000'; c.fillRect(12, b, L, 9); c.fillStyle = col; c.fillRect(12, b, L * x / m, 9);
          for (let q = 0; q < 14; q++) { const X = W - ((q * 61.8 % 100) / 100 * W + (still ? 0 : t * x * .9)) % W; line(c, [[X, y + h * .42 + q * 29 % (h * .3)], [X + x * .12, y + h * .42 + q * 29 % (h * .3)]], '#ffffff1c', 2) } side(c, 12 + L * x / m, b - 13, 1, .62) });
        if (s.w) { const y = h * 2 + 46, x = W * .42, l = 12 + Math.abs(s.w); s.w < 0 ? arrow(c, x + l, y, x, y, C.sky, 4) : arrow(c, x, y, x + l, y, C.sky, 4) } } },

    { id: 'disp', chip: 5, h: 'Dispersion', say: 'The length of the stick: how far the aircraft flies between the first and the last jumper.',
      more: ['Ten jumpers make nine gaps, so count one less than the number of jumpers.', 'The seconds between jumpers keep them apart in the air. The jumpmaster sets them. Do not shorten them to fit a DZ.', 'The notes leave the wind out. Into the wind, the stick is a little shorter over the ground.'],
      k: { n: ['Jumpers', 1, 20, 1, 10, v => v], s: ['Seconds between jumpers', 1, 10, 1, 5, v => `${v} s`], v: ['True speed', 100, 300, 5, 170, kh] }, st: {},
      read(s) { return [[m0(calc.disp(s.v, s.n, s.s)), 'dispersion'], [`${(s.n - 1) * s.s} s`, 'from first to last'], [m0(calc.ms(s.v) * s.s), 'between two jumpers']] },
      task: ['The DZ allows a stick of 1,500 m. Keep 5 seconds and 170 km/h. How many jumpers fit in one pass?', s => s.s === 5 && s.v === 170 && s.n === 7, () => `Right. 7 jumpers make 6 gaps: ${m0(calc.disp(170, 7, 5))}. One more would make it ${m0(calc.disp(170, 8, 5))}.`],
      form: 'Dispersion = true speed in m/s × (jumpers − 1) × seconds between jumpers. Example from the notes: 170 km/h = 47.2 m/s, 9 gaps of 5 seconds = 45 s, 47.2 × 45 = 2,124 m.',
      draw(c, W, H, s, t, still) {
        fields(c, W, H); const D = calc.disp(s.v, s.n, s.s), x0 = 34, L = W - 80, k = L / Math.max(2400, D), y = H * .44, T = still ? 1 : Math.min(1, t % 9 / 7), p = D * T; line(c, [[0, y], [W, y]], C.sand, 2.5, [12, 8]); text(c, 'Line of run', W - 12, y - 46, C.sand, 15, 'right');
        for (let i = 0; i < s.n; i++) { const e = s.n > 1 ? D * i / (s.n - 1) : 0; line(c, [[x0 + e * k, y - 9], [x0 + e * k, y + 9]], '#f4ede366', 2); if (e <= p + 1) dot(c, x0 + e * k, y, 6, i ? C.ink : C.go) }
        top(c, x0 + p * k + 12, y, 0, .75); text(c, '1st', x0, y - 24, C.go, 15, 'center'); if (D) dim(c, x0, x0 + D * k, H - 58, m0(D), 'Dispersion'); text(c, `${n0(s.s * (s.n - 1) * T)} s`, 12, 24, C.ink, 26, 'left', 1) } },

    { id: 'thr', chip: 6, h: 'Forward throw', say: 'You leave with the speed of the aircraft. So you first travel forward along the line of run, and only then fall straight down.',
      more: ['A faster aircraft throws you farther.', 'Throw-off is another word for it. So the exit comes earlier than the point you want to fall over.'],
      k: { v: ['True speed', 100, 250, 5, 170, kh], e: ['Exit this far before the point', 0, 500, 25, 0, m0] }, st: {},
      read(s) { const f = calc.thr(s.v), o = f - s.e; return [[m0(f), 'forward throw'], [s.v <= 150 ? '150 or less' : 'Over 150', 'km/h true'], [o ? m0(Math.abs(o)) : 'On it', o ? o > 0 ? 'past the point' : 'before the point' : 'over the point']] },
      task: ['Move the exit back until the jumper falls over the point.', s => s.e === calc.thr(s.v), s => `Right. At ${kh(s.v)} true the throw is ${m0(calc.thr(s.v))}, so you exit ${m0(s.e)} early.`],
      form: 'Forward throw = 150 m when the true speed is 150 km/h or less, and 300 m when it is more. From the class notes. Wind is left out here.',
      draw(c, W, H, s, t, still) {
        const g = H - 46, y = 62; dusk(c, W, H, g); const f = calc.thr(s.v), Z = W * .66, k = W * .56 / 500, x0 = Z - s.e * k, ok = f === s.e, T = still ? 1 : Math.min(1, t % 6 / 4.6), P2 = u => [x0 + f * k * (1 - Math.exp(-4.2 * u)) / (1 - Math.exp(-4.2)), y + (g - y) * Math.pow(u, 1.35)], Q = [];
        line(c, [[0, y - 12], [W, y - 12]], C.sand, 2, [12, 8]); line(c, [[Z, y], [Z, g]], '#f4ede333', 1.5, [4, 6]); for (let u = 0; u <= T + .001; u += .02) Q.push(P2(u)); line(c, Q, ok ? C.go : C.sand, 3); const j = P2(T); dot(c, j[0], j[1], 6, C.ink); side(c, x0 + (still ? 50 : t % 6 * 46), y - 14, 1, .75); line(c, [[x0, y - 5], [x0, y + 8]], C.ink, 2); text(c, 'Exit', x0, y + 22, C.ink, 15, 'center');
        dim(c, x0, x0 + f * k, g - 44, m0(f), 'Throw'); c.beginPath(); c.arc(Z, g, 7, 0, 7); c.fillStyle = C.sand; c.fill(); text(c, 'The point', Z, g + 24, C.sand, 16, 'center') } },

    { id: 'rel', chip: 7, h: 'Release point', say: 'Where the 1st jumper exits. The last one must still open inside the standoff, so you take the dispersion and the throw off it.',
      more: ['In the notes the aircraft flies away from the DZ, into the wind. The 1st jumper is nearest the DZ, the last one farthest.', 'If the run goes another way, the picture changes. Work it again with the jumpmaster.'],
      k: { d: ['Standoff', 5, 30, 1, 18, v => `${v} km`], n: ['Jumpers', 1, 20, 1, 10, v => v], e: ['1st exit, from the DZ', 1, 30, .1, 18, v => `${(+v).toFixed(1)} km`] }, st: { v: 170, s: 5 },
      far: s => s.e + (calc.disp(s.v, s.n, s.s) + calc.thr(s.v)) / 1000,
      read(s) { const l = this.far(s), o = s.d - l; return [[m0(calc.disp(s.v, s.n, s.s) + calc.thr(s.v)), 'dispersion and throw'], [`${l.toFixed(1)} km`, 'where the last one opens'], [m0(Math.abs(o) * 1000), o >= 0 ? 'to spare' : 'too far to reach the DZ']] },
      task: ['Bring the 1st exit closer until the last jumper opens just inside the standoff.', s => { const o = s.d - s.e - (calc.disp(s.v, s.n, s.s) + calc.thr(s.v)) / 1000; return o >= 0 && o < .25 }, s => `Right. ${s.d} km less dispersion and throw is ${m0(s.d * 1000 - calc.disp(s.v, s.n, s.s) - calc.thr(s.v))}. That is the farthest the 1st jumper may exit.`],
      form: 'Release point = standoff − (dispersion + forward throw). Example from the notes: 18,000 − (2,124 + 300) = 15,576 m. This page starts with 170 km/h true, 5 seconds and 300 m of throw.',
      draw(c, W, H, s, t, still) {
        const g = H - 62, y = 58; dusk(c, W, H, g); const Z = W - 30, mx = Math.max(s.d * 1.12, this.far(s) * 1.03), k = (W - 50) / mx, X = v => Z - v * k, D = calc.disp(s.v, s.n, s.s) / 1000, f = calc.thr(s.v) / 1000, T = still ? .5 : Math.min(1, t % 8 / 6.6);
        c.fillStyle = '#5bcb8814'; c.fillRect(X(s.d), y, Z - X(s.d), g - y); line(c, [[X(s.d), y - 26], [X(s.d), g]], C.go, 2, [6, 5]); text(c, 'Standoff', X(s.d) + 7, y - 24, C.go, 15); line(c, [[0, y], [W, y]], C.sand, 2, [10, 7]);
        for (let i = 0; i < s.n; i++) { const e = s.e + (s.n > 1 ? D * i / (s.n - 1) : 0), o = e + f, ok = o <= s.d + 1e-9, col = ok ? C.go : C.stop, r = ok ? 0 : (o - s.d) * k; line(c, [[X(e), y], [X(o), y + 14], [Z - r, g]], col + (i && i < s.n - 1 ? '33' : 'cc'), i && i < s.n - 1 ? 1.2 : 2.2); dot(c, X(e), y, i ? 3 : 5, i ? C.ink : C.sand); if (!i || i === s.n - 1) canopy(c, X(o) + (Z - r - X(o)) * T, y + 14 + (g - y - 14) * T, .7, col) }
        side(c, X(s.e + D) - 16, y - 13, -1, .55); text(c, '1st', X(s.e) + 9, y + (X(s.e) - X(s.d) < 70 ? 14 : -13), C.sand, 15); c.fillStyle = C.sand; c.fillRect(Z - 13, g - 3, 26, 7); text(c, 'DZ', Z, g - 16, C.sand, 16, 'center'); dim(c, X(s.e), Z, g + 18, `${(+s.e).toFixed(1)} km`, '1st exit to the DZ') } }
  ];
  const CH = ['Line of run', 'Drift', 'Standoff', 'Indicated speed', 'True speed', 'Dispersion', 'Forward throw', 'Release point'];

  const CSS = `.ri{display:grid;gap:14px}.ri-p{position:sticky;top:var(--rt,0px);z-index:2;padding-bottom:12px;background:linear-gradient(var(--bg) 94%,transparent)}.ri canvas{display:block;width:100%;height:clamp(200px,32vh,270px);border-radius:4px;background:#17120f}
.ri-c{display:grid;gap:14px;align-content:start}.ri h2{font-size:clamp(36px,5vw,58px);outline:0}.ri .say{font-size:19px;line-height:1.42}.ri ul{margin:0;padding-left:20px;display:grid;gap:6px;color:var(--soft)}
.ri-f{display:flex;flex-wrap:wrap;gap:10px 24px;border-block:1px solid var(--line);padding:12px 0}.ri-f div{flex:1 1 92px;min-height:62px}.ri-f b{display:block;font:800 clamp(28px,7.8vw,34px)/1 var(--disp);font-variant-numeric:tabular-nums;white-space:nowrap}.ri-f span{display:block;font-size:15px;line-height:1.25;color:var(--soft);margin-top:3px}
.ri-s{display:grid;gap:6px}.ri-s label>span{display:flex;justify-content:space-between;gap:12px;align-items:baseline}.ri-s output{font:800 25px/1 var(--disp);color:var(--sand);white-space:nowrap}
.ri-t{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px;align-items:start;background:var(--plate);border-radius:4px;padding:14px 16px;transition:background .3s}.ri-t .lamp{margin-top:6px}.ri-t b{display:block;font:800 23px/1 var(--disp);margin-bottom:4px}.ri-t.ok{background:var(--gobg)}
.ri-b{display:flex;gap:9px;flex-wrap:wrap}.ri-b .go{flex:1 1 150px}.ri .note{font-size:15px;line-height:1.4}.ri .seg i{width:8px;height:8px;border-radius:50%;background:var(--go);flex:none}
@media(min-width:900px){.ri-g{display:grid;grid-template-columns:minmax(0,1.2fr) minmax(330px,1fr);gap:28px}.ri-p{align-self:start}.ri canvas{height:min(62vh,560px)}.ri-n{justify-self:start}}`;

  function mount(el, o = {}) {
    if (!document.getElementById('ri-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'ri-css', textContent: CSS }));
    let ok; try { ok = new Set(JSON.parse(localStorage.getItem('scrop-runin')) || []) } catch { ok = new Set } ok.delete(undefined);
    const S = P.map(p => ({ ...p.st, ...Object.fromEntries(Object.entries(p.k).map(([k, v]) => [k, v[4]])) }));
    el.innerHTML = `<div class="ri"><div class="seg ri-n" role="group" aria-label="Subjects"></div><div class="ri-g"><div class="ri-p"><canvas role="img"></canvas></div><div class="ri-c"></div></div><p class="note">The formulas are from handwritten class notes and are not checked against an official RA-1 manual. Your unit SOP, the aircrew and the jumpmaster come first.</p></div>`;
    const cv = el.querySelector('canvas'), box = el.querySelector('.ri-c'), nav = el.querySelector('.ri-n'), c = cv.getContext('2d'); let i = 0, raf = 0, vis = false, t0 = performance.now(), solved = false;
    const chips = () => { nav.querySelectorAll('button').forEach(b => b.remove()); CH.forEach((n, k) => { const b = document.createElement('button'), all = P.filter(p => p.chip === k).every(p => ok.has(p.id)); b.type = 'button'; b.setAttribute('aria-pressed', P[i].chip === k); b.innerHTML = n + (all ? ' <i role="img" aria-label="solved"></i>' : ''); b.onclick = () => show(P.findIndex(p => p.chip === k)); nav.append(b) }) };
    const paint = t => { raf = 0; const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(2, devicePixelRatio || 1); if (!W) return; if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d) } c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W + 2, H + 2); P[i].draw(c, W, H, S[i], (t - t0) / 1000, UI.still); if (vis && !document.hidden && !UI.still) wake() };
    const wake = () => { if (!raf) raf = requestAnimationFrame(paint) };
    function upd(quiet) {
      const p = P[i], s = S[i]; box.querySelector('.ri-f').innerHTML = p.read(s).map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join('');
      for (const k in p.k) box.querySelector(`[data-ri="${k}"]`).closest('label').querySelector('output').textContent = p.k[k][5](s[k]);
      const y = p.task[1](s), T = box.querySelector('.ri-t'); T.classList.toggle('ok', y); T.querySelector('.lamp').classList.toggle('g', y); T.querySelector('b').textContent = y ? 'Solved' : 'Your turn'; const w = y ? p.task[2](s) : p.task[0], q = T.querySelector('p'); if (q.textContent !== w) q.textContent = w;
      if (y && !solved && !quiet) { UI.sfx('done'); if (!UI.still) UI.bump(T); if (!ok.has(p.id)) { ok.add(p.id); try { localStorage.setItem('scrop-runin', JSON.stringify([...ok])) } catch { } chips(); if (P.every(p => ok.has(p.id))) o.done?.() } } solved = y;
      cv.setAttribute('aria-label', p.h + '. ' + p.read(s).map(x => x.join(' ')).join(', ')); wake();
    }
    function show(n, focus) {
      i = Math.max(0, Math.min(P.length - 1, n)); t0 = performance.now(); const p = P[i], s = S[i], twin = P.map((x, k) => [x, k]).filter(([x]) => x.chip === p.chip), pl = o.plan && 1; chips();
      box.innerHTML = `${twin.length > 1 ? `<div class="seg" role="group" aria-label="Drift of" style="justify-self:start">${twin.map(([x, k]) => `<button type="button" data-rp="${k}" aria-pressed="${k === i}">${x.sub}</button>`).join('')}</div>` : ''}<h2 tabindex="-1">${p.h}</h2><p class="say">${p.say}</p>
        <div class="ri-t" role="status"><span class="lamp" aria-hidden="true"></span><div><b></b><p></p></div></div><div class="ri-f" aria-live="off"></div>
        <div class="ri-s">${Object.entries(p.k).map(([k, v]) => `<label><span>${v[0]}<output></output></span><input type="range" data-ri="${k}" min="${v[1]}" max="${v[2]}" step="${v[3]}" value="${s[k]}"></label>`).join('')}</div>
        <div class="ri-b">${pl ? '<button type="button" data-rl>Use my plan’s numbers</button>' : ''}<button type="button" data-rr>Reset</button><button type="button" class="go" data-rn>${i < P.length - 1 ? 'Next: ' + (P[i + 1].h[0].toLowerCase() + P[i + 1].h.slice(1)) : o.next ? o.next[0] : 'Start again'}</button></div>
        <ul>${p.more.map(x => `<li>${x}</li>`).join('')}</ul><details><summary>The formula</summary><p class="note">${p.form}</p></details>`;
      box.querySelectorAll('[data-ri]').forEach(e => e.oninput = () => { s[e.dataset.ri] = +e.value; UI.sfx('detent'); upd() });
      box.querySelectorAll('[data-rp]').forEach(e => e.onclick = () => show(+e.dataset.rp));
      box.querySelector('[data-rn]').onclick = () => { if (i < P.length - 1) show(i + 1, 1); else o.next ? o.next[1]() : show(0, 1) };
      box.querySelector('[data-rr]').onclick = () => { for (const k in p.k) s[k] = p.k[k][4]; Object.assign(s, p.st); sync(); t0 = performance.now() };
      const L = box.querySelector('[data-rl]'); if (L) L.onclick = () => use(o.plan());
      solved = p.task[1](s); upd(1); if (focus) { box.querySelector('h2').focus({ preventScroll: true }); let q = el; while (q && q.scrollHeight <= q.clientHeight + 4) q = q.parentElement; q?.scrollTo?.({ top: 0 }) }
    }
    const sync = () => { box.querySelectorAll('[data-ri]').forEach(e => e.value = S[i][e.dataset.ri]); solved = P[i].task[1](S[i]); upd(1) };
    // take what fits from the jump plan, within the range of each slider
    function use(q) {
      if (!q) return UI.toast('The plan has no numbers yet. Fill in Jump and Winds first.', { bad: 1 });
      const s = S[i], id = P[i].id, al = calc.along(q.wv || 0, q.wd || 0, q.run || 0), ac = calc.across(q.wv || 0, q.wd || 0, q.run || 0), W = q.wv != null, got = [], set = (k, v, n) => { if (v == null || !Number.isFinite(v)) return; const [, a, b, st] = P[i].k[k], r = Math.round(Math.max(a, Math.min(b, v)) / st) * st; s[k] = +r.toFixed(2); got.push(n + (v > b || v < a ? ' (nearest this class can show)' : '')) };
      if (id === 'run') { set('run', q.run, 'run'); if (W) { s.wv = Math.round(q.wv); s.wd = Math.round(q.wd); got.push('average wind') } }
      if (id === 'nose' && W) set('w', Math.abs(ac), 'crosswind');
      if (id === 'fall') { set('a', q.open / 1000, 'opening height'); if (W) set('v', q.wv, 'average wind') }
      if (id === 'stand') set('a', q.open / 1000, 'opening height');
      if (id === 'ias') set('h', q.exit / 1000, 'exit height');
      if (id === 'tas') { set('i', q.ias, 'speed on the dial'); set('h', q.exit / 1000, 'exit height'); if (W) set('w', al, 'wind along the run') }
      if (id === 'disp') { set('n', q.n, 'jumpers'); set('s', q.gap, 'seconds'); set('v', q.T, 'true speed') }
      if (id === 'thr') set('v', q.T, 'true speed');
      if (id === 'rel') { if (!q.sod) return UI.toast('Your plan has no standoff. Choose HAHO on the Result screen first.', { bad: 1 }); set('d', q.sod / 1000, 'standoff'); set('n', q.n, 'jumpers'); s.v = q.T; s.s = q.gap; got.push('true speed', 'seconds') }
      sync(); UI.toast(got.length ? `Taken from your plan: ${got.join(', ')}.` : 'The plan has no winds yet. Add them under Winds.', got.length ? {} : { bad: 1 });
    }
    new IntersectionObserver(e => { vis = e[e.length - 1].isIntersecting; if (vis) wake() }).observe(cv); new ResizeObserver(wake).observe(cv); document.addEventListener('visibilitychange', wake); document.fonts?.ready.then(wake);
    show(0); return { show, get all() { return P.every(p => ok.has(p.id)) }, state: S, get i() { return i } };
  }
  return { mount, calc, strip, words, live, parts: P.length };
})();
