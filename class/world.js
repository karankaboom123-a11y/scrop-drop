// The 3D world of the class: low evening sun, jumper models, field, trees, target, camera.
// The scenes in scenes.js use: jumper, dot, arrow, label, setWind, cam, clear, house, target, shz, tg.
const T = window.THREE, V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
const lin = c => new T.Color(c).convertSRGBToLinear();

const SUN_EL = .37;                       // sun height angle, about 21 degrees: long shadows, still enough light
const sunDir = az => V(Math.cos(SUN_EL) * Math.sin(az), Math.sin(SUN_EL), -Math.cos(SUN_EL) * Math.cos(az));

// sky colours in screen values. The tail decides how the colour is written out
const skyShader = tail => `
varying vec3 d; uniform vec3 s; uniform sampler2D p; uniform float pk;
void main(){
  vec3 n = normalize(d);
  float h = max(n.y, 0.);
  float toSun = max(dot(normalize(n.xz + 1e-5), normalize(s.xz)), 0.);
  vec3 c = mix(vec3(.47,.37,.36), vec3(.235,.225,.30), smoothstep(0., .2, h));
  c = mix(c, vec3(.075,.095,.17), smoothstep(.08, .8, h));
  c += vec3(.40,.17,.03) * pow(toSun, 3.) * exp(-h * 5.);
  c = mix(c, vec3(.27,.23,.23), smoothstep(.01, -.14, n.y));
  float q = max(dot(n, s), 0.);
  c += vec3(1.,.72,.42) * (pow(q, 1600.) * 3. + pow(q, 90.) * .28 + pow(q, 9.) * .1);
  if (pk > 0.) {                                             // the photo sky, turned so that its sun stands where ours does
    float u = .5 + (atan(n.x, -n.z) - atan(s.x, -s.z) + 2.235) * .15915494;
    vec3 w = texture2D(p, vec2(fract(u), .5 + asin(clamp(max(n.y, .006), -1., 1.)) * .31830989)).rgb;
    w = mix(w, vec3(.735,.690,.665), smoothstep(.05, -.01, n.y));
    c = mix(c, w + vec3(1.,.78,.5) * (pow(q, 1600.) * 1.6 + pow(q, 90.) * .12), pk);
  }
  ${tail}
}`;
const skyVertex = 'varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';

// after landing the canopy loses its air: every point above the shoulders tips over (0 to 1), then the cloth settles in folds (1 to 1.7)
const FALL = `
{ float up = smoothstep(.5, 1.7, transformed.y) * min(uFall.x, 1.), a = up * 1.75 * uFall.y, cA = cos(a), sA = sin(a);
  vec2 r = vec2(transformed.x, transformed.y - .55);
  transformed.x = r.x * cA - r.y * sA;
  transformed.y = .55 + r.x * sA + r.y * cA;
  transformed.z *= 1. - .3 * up;
  if (uFall.x > 0.) {
    float sag = up * smoothstep(.72, 1.7, uFall.x), x = transformed.x, z = transformed.z;
    float fold = .05 + .15 * (1. + sin(x * 2.7 + z * 1.9) * cos(z * 3.1 - x * 1.3)) + .07 * (1. + sin(x * 6. + z * 4.3) * sin(z * 5. - x * 2.));
    transformed.x -= uFall.y * max(0., transformed.y + 1.46) * .8 * sag;                       // the upright cloth lies down outward
    transformed.y = max(-1.40 + (transformed.y + 1.46) * (1. - .88 * sag), -1.40 + fold * up);
  } }`;
const FALLN = `
{ float up = smoothstep(.5, 1.7, position.y) * min(uFall.x, 1.), a = up * 1.75 * uFall.y, cA = cos(a), sA = sin(a), fl = up * smoothstep(.72, 1.7, uFall.x);
  objectNormal = vec3(objectNormal.x * cA - objectNormal.y * sA, (objectNormal.x * sA + objectNormal.y * cA) / (1. - .85 * fl), objectNormal.z); }`;
const bendable = (m, u) => {
  m.onBeforeCompile = q => {
    q.uniforms.uFall = u;
    q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nuniform vec2 uFall;').replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + FALLN).replace('#include <morphtarget_vertex>', '#include <morphtarget_vertex>\n' + FALL);
  };
  return m;
};

// the same path as FALL, for one point of the cloth net: this is where the falling canopy is drawn to
const tip = (v, f, s) => {
  const S = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) }, up = S(.5, 1.7, v.y) * Math.min(f, 1), a = up * 1.75 * s, c = Math.cos(a), n = Math.sin(a), x = v.x, y = v.y - .55;
  v.x = x * c - y * n; v.y = .55 + x * n + y * c; v.z *= 1 - .3 * up;
  if (f > 0) { const g = up * S(.72, 1.7, f), X = v.x, z = v.z, w = .05 + .15 * (1 + Math.sin(X * 2.7 + z * 1.9) * Math.cos(z * 3.1 - X * 1.3)) + .07 * (1 + Math.sin(X * 6 + z * 4.3) * Math.sin(z * 5 - X * 2)); v.x -= s * Math.max(0, v.y + 1.46) * .8 * g; v.y = Math.max(-1.40 + (v.y + 1.46) * (1 - .88 * g), -1.40 + w * up) }
};

// How things move. This is for the eye only: the flight itself is worked out in sim.js and does not change.
// Every number is free to tune. swing: how fast a swing goes (larger is quicker), calm: how soon it dies out (1 = no overshoot)
const MOVE = {
  roll: { swing: 2.7, calm: .36 },          // the jumper swings out under the canopy in a turn
  pitch: { swing: 2.3, calm: .34, k: 1.25 },// brakes: the jumper swings forward. Let up: the canopy dives ahead
  legs: { swing: 4.6, calm: .3, k: .34, max: .3 },
  pivot: 2.3,                               // meters above the shoulders round which everything swings
  air: .55, windAir: .16,                   // bumps in the air: always, and more for each m/s of wind
  ripple: [.016, .026, .15],                // fabric ripples in meters: full speed, deep brakes, stalled
  drag: .075,                               // air drag on the lowered rucksack: it trails a little behind
  land: { keep: .9, most: 3.6 },            // walking out the landing (steps, knees and recovery are in ../gait.js): share of the speed that is left, and the most, in m/s
  lean: { swing: 4.2, calm: .5, roll: .30, cmd: .10, yaw: .20, back: .09 },   // leaning into a turn, on top of the pose: for the bank, for the toggles, shoulders into the turn, back on both brakes
  late: [1.08, .92],                        // the left and right leg swing at slightly different speeds, so they never move as one piece
  look: { swing: 8.5, calm: .8, side: .7, most: 1.15 },   // the head turns before the canopy does. side, most: how far, in radians
  reach: .45,                               // seconds for a hand to go from the riser into the toggle
  cloth: { full: 13, fallen: 2.4, gust: 3.6, brakes: 4, wind: .35, stall: 12 },   // how hard the air shapes the canopy, up and fallen. How much it is shaken: always, on the brakes, for each m/s of wind, stalled
  view: { side: 1.15, el: .12, di: 9, low: 1.4 },    // the camera after touchdown: how far round to the side, height angle, distance, height it looks at
  slack: .06,                               // how far a hand in the toggle draws it down by itself
};
// a swing: s = [place, speed], pulled toward `to`
const swing = (s, to, o, dt) => { const w = o.swing; s[1] += ((to - s[0]) * w * w - 2 * o.calm * w * s[1]) * dt; s[0] += s[1] * dt };
let folds = null; const FOLDS = () => folds || (folds = new T.TextureLoader().load('../ra1-folds.jpg'), folds.wrapS = folds.wrapT = T.RepeatWrapping, folds.anisotropy = 4, folds);
const UP = V(0, 1, 0), HOOK = V(-.3, -.7, 0), HIP = V(-.005, -.66, 0);        // HOOK: where the rucksack hangs

class World {
  constructor(cv) {
    this.cv = cv;
    const R = this.R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    R.outputEncoding = T.sRGBEncoding;
    R.toneMapping = T.ACESFilmicToneMapping;
    R.toneMappingExposure = 1.05;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFSoftShadowMap;

    this.film = window.Film?.on(R);
    this.snowU = { value: 0 };                   // 1 when snow lies on the field
    const s = this.S = new T.Scene();
    s.fog = new T.Fog(lin(0x86706c), 420, 5600);
    this.C = new T.PerspectiveCamera(42, 1, .1, 9000);
    this.az = 0; this.el = .2; this.di = 20; this.tg = V();
    this.user = { az: 0, el: 0, di: 1 };
    this.view = 'behind';                        // 'behind', 'wide' or 'first', used only while flying yourself
    this.pad = { t: 0, r: 0, b: 0, l: 0 };       // screen edges covered by panels: the action moves clear of them
    this.pa = { t: 0, r: 0, b: 0, l: 0 };
    this.touch = { l: 0, r: 0 };                 // a finger is on this toggle: the hand goes up for it
    this.shake = 0; this.clock = 0;
    this.still = matchMedia('(prefers-reduced-motion:reduce)').matches;

    this.sunV = sunDir(2.2);
    const uniforms = this.skyU = { s: { value: this.sunV }, p: { value: null }, pk: { value: 0 } };
    const sky = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms, vertexShader: skyVertex,
      fragmentShader: skyShader('c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233))) * 43758.5453) - .5) / 200.; gl_FragColor = vec4(c, 1.);') });
    this.sky = new T.Mesh(new T.SphereGeometry(8000, 32, 20), sky);
    s.add(this.sky);

    // soft light from the sky, worked out once
    const pm = new T.PMREMGenerator(R), es = new T.Scene();
    const dim = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, uniforms, vertexShader: skyVertex,
      fragmentShader: skyShader('gl_FragColor = vec4(pow(min(c, vec3(1.4)), vec3(1.8)) * (pk > 0. ? .95 : 2.1), 1.);\n#include <encodings_fragment>\n') });
    es.add(new T.Mesh(new T.SphereGeometry(4000, 24, 16), dim));
    const eg = new T.Mesh(new T.CircleGeometry(3000, 20), new T.MeshBasicMaterial({ color: lin(0x4a4a3a) }));
    eg.rotation.x = -Math.PI / 2; eg.position.y = -60; es.add(eg);
    s.environment = pm.fromScene(es, .02, 1, 9000).texture;
    // the photo sky (../sky-low.jpg, rendered in Blender). Until it is there, or if it cannot load, the painted one stays
    new T.TextureLoader().load('../sky-low.jpg', t => {
      t.generateMipmaps = false; t.minFilter = t.magFilter = T.LinearFilter;
      uniforms.p.value = t; uniforms.pk.value = 1;
      s.fog.color.copy(lin(0xbcb0aa)); s.fog.near = 500; s.fog.far = 6800;
      s.environment = pm.fromScene(es, .02, 1, 9000).texture;
      this.sun.color.setHex(0xffd9ab); this.sun.intensity = 2.35;
    }, undefined, () => {});

    this.sun = new T.DirectionalLight(0xffc999, 3.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.bias = -.0008;
    this.sun.shadow.normalBias = .03;
    s.add(this.sun, this.sun.target);
    this.field = Craft.field(R, s, this.C, { size: 520, map: innerWidth < 760 ? 1024 : 2048 });   // shadows of trees, stones and the house
    s.add(new T.HemisphereLight(0xa9b9dc, 0x4b4334, .5));

    this.dots = {}; this.labs = []; this.arrows = {}; this.js = [];
    this.input();
    this.particles();
  }

  // turn the sun round the sky. The large shadow map follows in shades()
  setSun(az) { this.sunV.copy(sunDir(az)) }

  // work out the large shadow map again when the sun or the house has moved
  shades() {
    const h = this.house, k = [this.sunV.x, this.sunV.z, h?.visible && [h.position.x, h.position.z]].join();
    if (!this.trees || !this.R.shadowMap.enabled || k === this.shKey) return;
    this.shKey = k;
    this.field.casters = [...this.trees, ...(h.visible ? h.children : [])];
    this.field.bake(this.sunV);
  }

  async load(prog) {
    const L = new T.TextureLoader();
    const tx = (f, rep, srgb = 1) => new Promise((y, n) => L.load('a/' + f, t => {
      if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
      if (srgb) t.encoding = T.sRGBEncoding;
      t.anisotropy = Math.min(8, this.R.capabilities.getMaxAnisotropy());
      y(t);
    }, undefined, n));
    let got = 0;
    const bin = async f => {
      const r = await fetch('a/' + f);
      if (!r.ok) throw Error(f);
      const s = atob(await r.json()), o = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) o[i] = s.charCodeAt(i);
      got += s.length;
      prog?.(Math.min(1, got / 1.6e6));
      return o.buffer;
    };
    const [a, b, h, t0, t1, t2, t3, t5, nr, ld, c0, c3] = await Promise.all([bin('ra1.json'), bin('ra1-far.json'), bin('h.json'), tx('t0.jpg', 1), tx('t1.jpg', 1), tx('t2.jpg', 1), tx('t3.jpg', 1), tx('t5.jpg', 1), tx('near.jpg'), tx('land.jpg'), tx('cl0.png'), tx('cl3.png')]);
    this.tex = { 0: t0, 1: t1, 2: t2, 3: t3, 5: t5 };
    this.near = this.parse(a, 1);
    this.far = this.parse(b);
    this.ground(new Int16Array(h), nr, ld);
    this.clouds([c0, c3]);
    this.props();
    this.setSun(2.2);
  }

  // unpack a model file: meshes with left and right toggle shapes, and the lines
  parse(buf, near) {
    const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
    const f3 = (k, q) => {
      const a = new Int16Array(buf, o + k, q * 3), r = new Float32Array(q * 3);
      for (let i = 0; i < r.length; i++) r[i] = a[i] / 3000;
      return new T.BufferAttribute(r, 3);
    };
    const fall = { value: new T.Vector2(0, 1) }, live = Craft.still(), rest = Craft.still();        // the rucksack moves as one piece
    const g = H.g.map(e => {
      const G = new T.BufferGeometry;
      G.setAttribute('position', f3(e.p, e.n));
      const c = new Uint8Array(buf, o + e.c, e.n * 3), cc = new Float32Array(e.n * 3);
      for (let i = 0; i < cc.length; i++) cc[i] = (c[i] / 255) ** 2;
      G.setAttribute('color', new T.BufferAttribute(cc, 3));
      if (e.uv !== undefined) {
        const u = new Int16Array(buf, o + e.uv, e.n * 2), q = new Float32Array(e.n * 2);
        for (let i = 0; i < q.length; i++) q[i] = u[i] / 1000;
        G.setAttribute('uv', new T.BufferAttribute(q, 2));
      }
      G.setIndex(new T.BufferAttribute(e.wide ? new Uint32Array(buf, o + e.i, e.t * 3) : new Uint16Array(buf, o + e.i, e.t * 3), 1));
      G.computeVertexNormals();
      if (e.l !== undefined) { G.morphAttributes.position = [f3(e.l, e.n), f3(e.r, e.n)]; G.morphTargetsRelative = true }
      if (e.rg !== undefined) { const u = new Uint8Array(buf, o + e.rg, e.n * 3); G.setAttribute('aRig', new T.BufferAttribute(Float32Array.from(u, (v, i) => i % 3 ? v / 255 : v / 45), 3)) }
      const m = new T.MeshStandardMaterial({ vertexColors: true, map: e.tex >= 0 && !e.tri ? this.tex[e.tex] : null, roughness: e.metal ? .34 : e.tag === 'cl' ? .62 : .86, metalness: e.metal ? .75 : 0, side: e.tag === 'cl' ? T.DoubleSide : T.FrontSide, morphTargets: e.l !== undefined });
      if (e.tag === 'cl' && e.tex >= 0) { m.emissive = lin(0x7a7440); m.emissiveIntensity = .07 }
      const u = e.tag === 'ruck' ? rest : live;
      Craft.alive(bendable(m, fall), u);
      const dm = near ? Craft.alive(bendable(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, morphTargets: e.l !== undefined }), fall), u) : null;
      if (!e.metal) window.Film?.glow(m, e.tag === 'cl' ? { through: .34, wrap: .14 } : { through: 0, wrap: .10 });   // sunlight comes through the fabric
      if (e.tri) Craft.wrap(m, this.tex[e.tex], .52);                                       // sculpted cloth: the pattern comes from three sides
      if (near && !e.metal && e.tag !== 'cl' && e.tex >= 0 && !e.tri) { m.normalMap = FOLDS(); m.normalScale.set(.6, .6) }   // folds in the uniform and rucksack
      Craft.detail(m, e.metal ? 'metal' : e.tag === 'cl' ? 'cloth' : 'cordura');
      return { G, m, dm, tag: e.tag };
    });
    const l = H.lines.map(e => {
      const G = new T.BufferGeometry;
      G.setAttribute('position', f3(e.p, e.n));
      G.morphAttributes.position = [f3(e.l, e.n), f3(e.r, e.n)];
      G.morphTargetsRelative = true;
      return G;
    });
    if (near) Craft.joints(g);
    return { g, l, fall, live };
  }

  jumper(near, tint) {
    const M = near ? this.near : this.far, g = new T.Group, b = new T.Group, mo = [], rk = new T.Group;
    b.rotation.order = 'YXZ';
    g.add(b); b.add(rk);
    for (const q of M.g) {
      let mt = q.m;
      if (tint && q.tag === 'cl' && q.m.map) { mt = q.m.clone(); mt.color = lin(tint); mt.emissive = lin(tint); mt.emissiveIntensity = .08; Craft.alive(bendable(mt, M.fall), M.live); window.Film?.glow(mt, { through: .34, wrap: .14 }); Craft.detail(mt, 'cloth') }
      const m = new T.Mesh(q.G, mt);
      m.castShadow = true;
      m.receiveShadow = near;
      m.frustumCulled = false;
      if (q.dm) m.customDepthMaterial = q.dm;
      (q.tag === 'ruck' ? rk : b).add(m);
      if (q.G.morphAttributes.position) mo.push(m);
    }
    const lm = new T.LineBasicMaterial({ color: lin(0xd6c9a8), morphTargets: true, transparent: true, opacity: .72 });
    Craft.alive(bendable(lm, M.fall), M.live);
    for (const G of M.l) { const m = new T.LineSegments(G, lm); m.frustumCulled = false; b.add(m); mo.push(m) }
    const rope = new T.Mesh(new T.CylinderGeometry(.012, .012, 1, 5), new T.MeshStandardMaterial({ color: lin(0x8a8468) }));
    rope.visible = false;
    g.add(rope);
    this.S.add(g);
    const W = this;
    const ph = this.js.length * 2.1, ro = [0, 0], pi = [0, 0], lf = [0, 0], ls = [0, 0];      // swings: roll, pitch, legs forward, legs sideways
    const P0 = V(), P = V(), vel = V(), A = V(), dir = V(), old = V(), q1 = new T.Quaternion, q2 = new T.Quaternion, e1 = new T.Euler, m4 = new T.Matrix4;
    let len = 0, tl = 0, was = null, hung = 0;
    // near jumper: trunk (place and turn), hips against the trunk, both feet. legs: two swings each, forward, and the foot that follows its leg
    const TM = new T.Matrix4, tp = V(), tq = new T.Quaternion, gq = new T.Quaternion, bq = new T.Quaternion, ln = [[0, 0], [0, 0], [0, 0]], lg = [[0, 0], [0, 0]], toe = [[0, 0], [0, 0]], feet = [0, 1].map(() => ({ p: V(), q: new T.Quaternion })), pole = [-1, 1].map(s => V(1, 0, s * .12)), at = [0, 1].map(() => ({ p: V(), k: 0 })), mw = new T.Matrix4, mb = new T.Matrix4, ONE = V(1, 1, 1);
    let G = null, st = null;      // the landing (gait.js) and its state now
    const yaw = [0, 0], nod = [0, 0], hold = [0, 0], pull = [0, 0], got = [0, 0]; let since = 0;      // head, hands (0 on the riser, 1 in the toggle)
    const J = { g, b, rk, rope, low: 0, near, down: 0, f: null, tm: TM, get gait() { return G }, get tl() { return tl }, feet,
      // the flight has moved the jumper to f. live() adds the swinging, once per picture
      set(f) {
        const jump = !was || Math.hypot(f.x - was[0], f.z - was[1]) > 6 || Math.abs(f.h - was[2]) > 5;      // a new start, not a movement
        was = [f.x, f.z, f.h]; J.f = f;
        g.position.set(f.x, f.h + 1.5, f.z);
        if (!near) for (const m of mo) { m.morphTargetInfluences[0] = f.l; m.morphTargetInfluences[1] = f.r }
        if (jump) {
          if (J.down && !f.land) { J.down = 0; M.fall.value.x = 0 }                                  // a new flight after a landing: stand the canopy up before posing
          since = yaw[0] = yaw[1] = nod[0] = nod[1] = 0;
          for (let i = 0; i < 2; i++) got[i] = hold[i] = f.h < 60 || Math.max(f.l, f.r, f.cl || 0, f.cr || 0) > .05 ? 1 : 0;       // low, or already braking: the hands are in the toggles
          ro[0] = f.bank || 0; pi[0] = -(f.pit || 0) * MOVE.pitch.k; ro[1] = pi[1] = lf[0] = lf[1] = ls[0] = ls[1] = 0; for (const q of [...ln, ...lg, ...toe]) q[0] = q[1] = 0; len = J.low; hung = 0; tl = 0; J.pose(0) }
        if (near) {
          W.lead = f; W.leadJ = J;
          if (f.land && !J.down) {
            J.down = 1; W.touchdown(f); tl = 0;
            const v = f.vx === undefined ? f.hit.gs : f.vx * Math.sin(f.hd) - f.vz * Math.cos(f.hd);                  // backward in a strong wind
            G = window.Gait ? Gait.land({ v: Math.min(MOVE.land.most, v * MOVE.land.keep), vs: f.hit.vs, kneel: 1, lead: f.r > f.l + .02 ? 1 : 0 }) : null;
          }
          else if (!f.land && J.down) { J.down = 0; M.fall.value.x = 0; tl = 0 }
        }
      },
      live(dt) {
        const f = J.f;
        if (!f || dt <= 0) return;
        const d = Math.min(dt, .05), dead = f.land;
        if (W.still) { ro[0] = f.bank || 0; pi[0] = -(f.pit || 0) * MOVE.pitch.k; ro[1] = pi[1] = 0 }
        else {
          const rest = { swing: 3.4, calm: .8 };
          swing(ro, dead ? 0 : f.bank || 0, dead ? rest : MOVE.roll, d);
          swing(pi, dead ? 0 : -(f.pit || 0) * MOVE.pitch.k, dead ? rest : MOVE.pitch, d);
          const c = v => Math.max(-MOVE.legs.max, Math.min(MOVE.legs.max, v)), k = MOVE.legs.k;
          swing(lf, dead ? 0 : c(-pi[1] * k - pi[0] * .7 + (f.h < 12 ? .1 : .02)), MOVE.legs, d);                  // feet come forward for the landing
          swing(ls, dead ? 0 : c(ro[1] * k), MOVE.legs, d);
          if (near) {
            const l = MOVE.lean, cmd = f.r - f.l, both = Math.min(f.l, f.r);                                        // the lean is a layer on top: shoulders first, hips and legs after them
            swing(ln[0], dead ? 0 : Math.max(-.24, Math.min(.24, (f.bank || 0) * l.roll + cmd * l.cmd)), l, d);
            swing(ln[1], dead ? 0 : cmd * l.yaw, { swing: l.swing * 1.5, calm: l.calm }, d);
            swing(ln[2], dead ? 0 : -both * l.back, l, d);
            for (let i = 0; i < 2; i++) { swing(lg[i], lf[0], { swing: 7 * MOVE.late[i], calm: .3 }, d); swing(toe[i], -lg[i][1] * .35, { swing: 9, calm: .35 }, d) }
          }
        }
        if (J.down) tl += dt;
        if (near) J.look(d);
        J.pose(d);
      },
      // where the head looks and what the hands do. f.look: -1 left, 1 right, set by a lesson before a turn. f.eye: [x, y, z] something to watch
      look(dt) {
        const f = J.f, cmd = (f.cr || 0) - (f.cl || 0), tc = W.touch, both = Math.min(f.l, f.r); since += dt;
        const fallen = J.down && M.fall.value.x > .45;
        for (let i = 0; i < 2; i++) {
          if ((i ? f.cr : f.cl) > .02 || (i ? tc.r : tc.l) || since > 3.5 || f.h < 60) got[i] = 1;
          if (fallen) got[i] = 0;
          hold[i] = W.still ? got[i] : Math.max(0, Math.min(1, hold[i] + (got[i] ? 1 : -1) * dt / MOVE.reach));
        }
        const o = MOVE.look; let y = 0, n = .1;
        const side = Math.abs(cmd) > .12 ? Math.sign(cmd) : tc.l !== tc.r ? (tc.r ? 1 : -1) : f.look || 0;
        if (J.down) { if (tl > (G ? G.stop + .3 : 1.3)) { y = .95; n = -.05 } else n = tl < .5 ? .45 : .22 }          // down at the feet, ahead while walking, then round to the falling canopy
        else if (f.h < 9 && both > .25) n = .3;                                                          // flare: eyes ahead, a little down
        else if (side) { y = side * Math.min(o.most, o.side + Math.abs(cmd) * .5); n = .14 }
        else if (Math.max(got[0] - hold[0], got[1] - hold[1]) > .05) n = -.4;                              // up at the toggle it reaches for
        else {
          const c = (W.clock * .12 + ph) % 1;                                                             // keep a lookout: ahead, left, right, and back to what matters
          if (f.h > 25 && c > .62 && c < .74) y = -.8; else if (f.h > 25 && c > .78 && c < .9) y = .8;
          else if (f.eye) {
            const ex = f.eye[0] - f.x, ez = f.eye[2] - f.z, sn = Math.sin(f.hd), cs = Math.cos(f.hd), fw = ex * sn - ez * cs, rt = ex * cs + ez * sn;
            y = Math.atan2(rt, fw); if (Math.abs(y) > 2) y = 0; y = Math.max(-o.most, Math.min(o.most, y));
            n = Math.max(-.45, Math.min(.7, Math.atan2(f.h + 1.7 - f.eye[1], Math.hypot(ex, ez))));
          }
        }
        if (W.still) { yaw[0] = y; nod[0] = n } else { swing(yaw, y, o, dt); swing(nod, n, o, dt) }
      },
      pose(dt) {
        const f = J.f, t = W.clock + ph, on = W.still ? 0 : 1, fly = f.land ? 0 : on, w = W.wind || [0, 0], br = (f.l + f.r) / 2;
        const a = fly * (MOVE.air + MOVE.windAir * Math.hypot(w[0], w[1])) * Math.min(1, .35 + f.h / 14);      // softer air close to the ground
        b.rotation.set(ro[0] + a * (.013 * Math.sin(t * 1.1) + .008 * Math.sin(t * 2.7 + 1)), Math.PI / 2 - f.hd + a * .012 * Math.sin(t * .8 + 2), pi[0] + a * (.012 * Math.sin(t * .9 + 3) + .007 * Math.sin(t * 3.1)));
        // swing round a point above the shoulders, so the jumper moves one way and the canopy the other
        const pv = MOVE.pivot * on * Math.max(0, Math.min(1, f.h / 4));
        b.position.set(0, -pv, 0).applyEuler(b.rotation); b.position.y += pv + a * .05 * Math.sin(t * 1.7);
        // the landing: knees take the shock, steps lose the speed that is left, then down on one knee by the canopy
        st = J.down && on && G ? G.at(tl) : null;
        if (st) { b.position.x += Math.sin(f.hd) * st.x; b.position.z -= Math.cos(f.hd) * st.x }
        b.updateMatrix();
        if (near) J.stand(f, on);
        if (near || J === W.js.find(j => !j.near)) {                                       // the light models share one set of values
          const R = MOVE.ripple, up = near ? 1 - Math.min(1, M.fall.value.x * 1.4) : 1, sl = f.st || 0;
          M.live.uLive.value.set(W.clock % 1000, on * up * (R[0] + (R[1] - R[0]) * br + (R[2] - R[1]) * sl), near ? 0 : lf[0], near ? 0 : ls[0]);      // the legs of the near jumper have joints
          M.live.uBody.value.set(0, 0, on * up * sl, on * up * Math.sin(t * 1.9));
        }
        if (near) {
          for (let i = 0; i < 2; i++) { const h = hold[i], k = Math.max(0, Math.min(1, (h - .5) / .5)); pull[i] = MOVE.slack * h + (1 - MOVE.slack) * k * (i ? f.r : f.l); if (st) pull[i] -= .16 * h * Math.max(0, (i ? 1 : -1) * st.arm) }      // the arms swing against the legs, and the toggles go with the hands
          for (const m of mo) { m.morphTargetInfluences[0] = pull[0]; m.morphTargetInfluences[1] = pull[1] }
          Craft.reach(M.live, { yaw: yaw[0] - (st ? st.chest : ln[1][0]), nod: nod[0] - (st ? st.head * .75 : -ln[2][0]), tip: -ro[0] * .45 - ln[0][0], pull, hold, at });      // the head stays level and looks where it wants to
        }
        if (near) J.drape(dt, br);
        J.hang(dt);
      },
      // trunk, hips and feet of the near jumper. In the air the lean goes on top of the pose and the legs hang late. On the ground each foot is
      // held at its place in the world, so it cannot slide, whatever the body above it does
      stand(f, on) {
        const near0 = on * Math.max(0, Math.min(1, (12 - f.h) / 9)), pre = near0 * near0 * (3 - 2 * near0); let hip = -ln[1][0] * .5;
        tq.setFromEuler(e1.set(ln[0][0], -ln[1][0], -ln[2][0], 'YXZ')); tp.set(0, 0, 0);
        TM.compose(tp, tq, ONE);
        for (let i = 0; i < 2; i++) {
          const s = i ? 1 : -1, a = lg[i][0] * 1.3 + pre * .10, c = Math.cos(a), n = Math.sin(a), F = feet[i], x = .105, y = -.74 + pre * .05;           // for the landing: feet together, a little ahead, knees soft, toes up
          F.p.copy(HIP).applyMatrix4(TM); F.p.x += x * c - y * n; F.p.y += x * n + y * c; F.p.z += s * (.13 - .03 * pre) + ls[0] * MOVE.late[i];
          F.q.setFromEuler(e1.set(ls[0] * .5, -s * .12, -.25 + a * .8 + toe[i][0] + pre * .34, 'YZX'));
        }
        at[0].k = at[1].k = 0;
        if (st) {
          const e = Math.min(1, tl / .15), k = e * e * (3 - 2 * e);
          mw.makeRotationY(Math.PI / 2 - f.hd).setPosition(f.x, 0, f.z); g.updateMatrix(); mb.multiplyMatrices(g.matrix, b.matrix).invert().multiply(mw); bq.setFromRotationMatrix(mb);      // from the ground into the model
          gq.setFromEuler(e1.set(st.roll, -st.chest, -st.lean, 'YXZ')); P0.copy(HIP).applyQuaternion(gq); P0.set(st.x - .005 - P0.x, st.H - P0.y, st.z - P0.z).applyMatrix4(mb); gq.premultiply(bq);
          tp.lerp(P0, k); tq.slerp(gq, k); TM.compose(tp, tq, ONE); hip += (-(st.pel - st.chest) - hip) * k;
          for (let i = 0; i < 2; i++) { const q = st.f[i], s = i ? 1 : -1, F = feet[i]; F.p.lerp(P0.set(q[0], q[1], q[2]).applyMatrix4(mb), k); F.q.slerp(gq.setFromEuler(e1.set(0, -s * .12 - q[4], q[3], 'YZX')).premultiply(bq), k) }
        }
        const J2 = Craft.legs(M.live, { trunk: TM, hip, pole, foot: feet });
        if (st && st.kn > 0) {                                                               // kneeling: the hand on the side of the upright knee rests on it
          const i = 1 - G.rear, k = Math.max(0, Math.min(1, st.kn * 2.2 - 1.2)); at[i].k = k * k * (3 - 2 * k); at[i].p.copy(J2[i]); at[i].p.x += .02; at[i].p.y += .125; at[i].p.applyMatrix4(mb.copy(TM).invert());
        }
      },
      // the canopy as real cloth (cloth.js): the flight says where it should be, the net gets there with weight, stretch, wind and ground
      drape(dt, br) {
        const net = M.wing === undefined ? M.wing = Craft.wing(W.R, M.g.filter(q => q.tag === 'cl').map(q => q.G), M.live) : M.wing; if (!net) return;
        if (W.still) return net.rest0(); if (!dt) net.net.reset();
        const f = J.f, F = M.fall.value, k = Math.min(1, F.x * 1.6), o = MOVE.cloth, w = W.wind || [0, 0], a = Math.min(1, F.x) * 1.75 * F.y, mx = (p, q) => p + (q - p) * k, rest = Math.max(0, (F.x - 1) / .7);
        M.live.uNetK.value.set(1, Math.cos(a), Math.sin(a), 0); g.updateMatrix(); m4.multiplyMatrices(g.matrix, b.matrix);
        net.step(dt, m4, { lite: W.plain || W.low, hold: mx(o.full, o.fallen + rest), calm: mx(.2, .9), gust: mx(o.gust + o.brakes * br + o.wind * Math.hypot(w[0], w[1]) + o.stall * (f.st || 0), 1.6 * (1 - rest)), g: 5 * k, air: 1.6 * k * (1 - .6 * rest), wind: [w[0] * .5, 0, w[1] * .5], far: mx(.32, 1.1), squash: mx(.2, .45), floor: J.down ? .12 : null }, J.down ? v => tip(v, F.x, F.y) : null);
      },
      // the lowered rucksack: a weight on a line. It swings, trails, touches down first and is dragged along
      hang(dt) {
        const f = J.f;
        len = J.low < .05 ? 0 : Math.max(Math.min(J.low, 4.3), Math.min(len, 4.3));
        A.copy(HOOK).applyMatrix4(TM).applyMatrix4(b.matrix).add(g.position);
        rope.visible = len > .2;
        if (!len) { hung = 0; q1.setFromEuler(e1.set(-ls[0] * .6, 0, lf[0] * .6)); rk.quaternion.copy(q1); rk.position.copy(HOOK).sub(dir.copy(HOOK).applyQuaternion(q1)).applyMatrix4(TM); if (near) rk.quaternion.premultiply(tq); return }
        if (!hung || W.still) { P.copy(A); P.y -= W.still ? Math.max(0, Math.min(len, A.y - .25)) : Math.min(len, Math.max(0, A.y - .25)); vel.set(0, 0, 0); if (!hung) vel.set(f.vx || 0, 0, f.vz || 0); hung = 1 }
        else if (dt > 0) {
          for (let i = 0; i < 2; i++) {
            const h = dt / 2; old.copy(P);
            const c = MOVE.drag * h, wx = W.wind?.[0] || 0, wz = W.wind?.[1] || 0;
            vel.x -= (vel.x - wx) * c; vel.z -= (vel.z - wz) * c; vel.y -= 9.8 * h + vel.y * c;
            P.addScaledVector(vel, h);
            dir.copy(P).sub(A); const L = dir.length(); if (L > len) P.copy(A).addScaledVector(dir, len / L);
            dir.copy(A).sub(P).normalize(); const gy = .24 + .28 * Math.max(0, dir.y), low = P.y < gy;
            if (low) P.y = gy;
            vel.copy(P).sub(old).divideScalar(h); if (low) { vel.multiplyScalar(Math.exp(-h * 9)); vel.y = 0 }
            if (vel.length() > 40) vel.setLength(40);
          }
        }
        dir.copy(A).sub(P); const L = Math.max(.01, dir.length()); dir.divideScalar(L);
        // turn the rucksack along its line, then express it in the frame of the jumper
        q2.setFromUnitVectors(UP, dir.y < .15 ? old.set(dir.x, .15, dir.z).normalize() : dir).multiply(q1.setFromAxisAngle(UP, Math.PI / 2 - f.hd));
        rk.quaternion.copy(b.quaternion).conjugate().multiply(q2);
        rk.position.copy(P).sub(g.position).sub(b.position).applyQuaternion(q1.copy(b.quaternion).conjugate()).sub(old.copy(HOOK).applyQuaternion(rk.quaternion));
        rope.scale.y = L; rope.position.copy(A).add(P).multiplyScalar(.5).sub(g.position); rope.quaternion.setFromUnitVectors(UP, dir);
      },
      kill: () => this.S.remove(g) };
    if (near) M.fall.value.x = 0;
    this.js.push(J);
    return J;
  }

  // feet on the ground: dust, a knock of the camera, and the canopy starts to come down
  touchdown(f) {
    const w = f.wind || [0, 0], head = w[0] * Math.sin(f.hd) - w[1] * Math.cos(f.hd);
    this.near.fall.value.set(0, head > .6 ? -1 : 1);
    this.puff(f.x, f.z, Math.min(1, .35 + f.hit.vs / 6), Math.sin(f.hd) * f.hit.gs, -Math.cos(f.hd) * f.hit.gs);
    this.shake = this.still ? 0 : Math.min(1, f.hit.vs / 5);
    this.onland?.(f);
  }

  ground(h, nr, ld) {
    const N = 128, W = 12000, g = new T.PlaneGeometry(W, W, N - 1, N - 1);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z); p.setY(i, Math.max(0, h[i]) * ss(900, 1700, r) - 1.2) }
    g.computeVertexNormals();
    const m = new T.Mesh(g, new T.MeshStandardMaterial({ map: ld, roughness: 1, color: lin(0xd8cbb8) }));
    m.receiveShadow = true;
    // the near ground covers the middle, so leave that part out
    const ix = [];
    for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(j => g.index.getX(i + j)); if (t.some(k => Math.max(Math.abs(p.getX(k)), Math.abs(p.getZ(k))) > 490)) ix.push(...t) }
    g.setIndex(ix);
    window.Film?.lay(m.material, this.snowU);
    Craft.earth(m.material, .8);
    this.S.add(m);
    const fade = document.createElement('canvas');
    fade.width = fade.height = 256;
    const fx = fade.getContext('2d'), fq = fx.createRadialGradient(128, 128, 90, 128, 128, 127);
    fq.addColorStop(0, '#fff'); fq.addColorStop(1, '#000');
    fx.fillStyle = fq; fx.fillRect(0, 0, 256, 256);
    const n = new T.Mesh(new T.PlaneGeometry(2000, 2000, 1, 1), new T.MeshStandardMaterial({ map: nr, roughness: 1, transparent: true, color: lin(0xd8cbb8), alphaMap: new T.CanvasTexture(fade) }));
    n.rotation.x = -Math.PI / 2;
    n.receiveShadow = true;
    window.Film?.lay(n.material, this.snowU);
    Craft.earth(n.material, .8);
    this.S.add(n);

    // short grass disc round the target so the ground has detail close up
    const c = document.createElement('canvas');
    c.width = c.height = 512;
    const x = c.getContext('2d');
    x.fillStyle = '#66683f'; x.fillRect(0, 0, 512, 512);
    let s = 7;
    const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 15000; i++) { x.fillStyle = ['#77774a', '#545a34', '#857e50', '#5e643a', '#8a7a4e'][rn() * 5 | 0]; x.globalAlpha = .55; x.fillRect(rn() * 512, rn() * 512, 1 + rn() * 2, 2 + rn() * 5) }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(45, 45); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
    const gr = new T.Mesh(new T.CircleGeometry(190, 48), new T.MeshStandardMaterial({ map: t, roughness: 1, transparent: true, color: lin(0xd6cdb6) }));
    gr.material.onBeforeCompile = q => {
      q.vertexShader = q.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP=position.xy;');
      q.fragmentShader = q.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vP;').replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.a*=smoothstep(188.,90.,length(vP));');
    };
    gr.rotation.x = -Math.PI / 2;
    gr.material.polygonOffset = true; gr.material.polygonOffsetFactor = -2; gr.material.polygonOffsetUnits = -4;
    gr.renderOrder = 1;
    gr.position.y = .04;
    gr.receiveShadow = true;
    window.Film?.lay(gr.material, this.snowU);
    Craft.earth(gr.material);
    this.S.add(gr);

    // real blades of grass round the landing point, bending with the wind
    this.gu = { uGt: { value: 0 }, uGw: { value: new T.Vector2 } };
    this.grass = Craft.many(Craft.tuft(3), Craft.grass(this.gu), 5200, (i, r) => { const a = r() * 6.283, q = 3 + 62 * r() ** .75; return [Math.cos(a) * q, .02, Math.sin(a) * q, .8 + r() * 1.1, .7 + r() * .7, ['#ffffff', '#e8d9a8', '#cfd8a0'][r() * 3 | 0]] }, 5);
    this.grass.receiveShadow = true; this.grass.userData.deep = false;
    this.S.add(this.grass);
  }

  // winter field for the mountain wind: snow on the ground and drifts round the landing area
  snow(on) {
    this.snowU.value = on ? 1 : 0;
    if (this.grass) this.grass.visible = !on && !this.low;
    if (on && !this.banks && window.Film) {
      let s = 21;
      const rn = () => (s = s * 16807 % 2147483647) / 2147483647, at = [];
      for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283 + rn() * .2, r = 72 + rn() * 95; at.push([Math.cos(a) * r, Math.sin(a) * r, a + Math.PI / 2 + (rn() - .5) * .9, 30 + rn() * 34, 3.2 + rn() * 2.8]) }
      this.banks = Film.snow(T, { at, y: -.1, sun: this.sunV, sunC: [.62, .42, .33], skyC: [.09, .125, .225], hazeC: [.16, .11, .11], haze: 3200 });
      this.S.add(this.banks);
    }
    if (this.banks) this.banks.visible = !!on;
  }

  clouds(t) {
    let s = 3;
    const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    this.cl = [];
    for (let i = 0; i < 26; i++) {
      const m = new T.Sprite(new T.SpriteMaterial({ map: t[i % 2], fog: false, transparent: true, depthWrite: false, opacity: .62, color: lin([0xa98478, 0x8d7680, 0xc2957c][i % 3]) }));
      const a = rn() * 6.283, r = 2600 + rn() * 3600, k = 700 + rn() * 900;
      m.position.set(Math.cos(a) * r, 650 + rn() * 900, Math.sin(a) * r);
      m.scale.set(k * (rn() < .5 ? -1 : 1), k * .42, 1);
      this.S.add(m);
    }
  }

  props() {
    // target cross, lit a little by itself so it can be found from 1,000 ft
    const O = new T.MeshStandardMaterial({ color: lin(0xe04a08), roughness: .9, side: T.DoubleSide, emissive: lin(0xf04400), emissiveIntensity: .4, transparent: true, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -12 });
    const t = this.target = new T.Group;
    for (const [a, b] of [[9, 1.6], [1.6, 9]]) {
      const q = new T.Mesh(new T.PlaneGeometry(a, b), O);
      q.rotation.x = -Math.PI / 2; q.position.y = .14; q.receiveShadow = true; q.renderOrder = 3;
      t.add(q);
    }
    const ring = new T.Mesh(new T.RingGeometry(24, 24.7, 64), new T.MeshBasicMaterial({ color: 0xfff1dc, transparent: true, opacity: .75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = .08; ring.renderOrder = 3;
    t.add(ring);
    this.S.add(t);

    // windsock
    const sockO = new T.MeshStandardMaterial({ color: lin(0xe8590c), roughness: .8, side: T.DoubleSide, emissive: lin(0xe8590c), emissiveIntensity: .2 });
    const w = this.sock = new T.Group, pl = new T.Mesh(new T.CylinderGeometry(.07, .09, 7, 8), new T.MeshStandardMaterial({ color: lin(0xb8bcbc), metalness: .5, roughness: .4 }));
    pl.position.y = 3.5; pl.castShadow = true; w.add(pl);
    this.sk = new T.Group;
    this.sk.position.y = 6.9;
    for (let i = 0; i < 5; i++) {
      const q = new T.Mesh(new T.CylinderGeometry(.52 - i * .07, .45 - i * .07, .8, 14, 1, true), i % 2 ? new T.MeshStandardMaterial({ color: 0xf2f2ee, side: T.DoubleSide }) : sockO);
      q.rotation.z = Math.PI / 2; q.position.x = .45 + i * .8; q.castShadow = true;
      this.sk.add(q);
    }
    w.add(this.sk);
    w.position.set(26, 0, -14);
    this.S.add(w);

    // trees and stones round the field. Their long evening shadows are real, see shades()
    const leaf = Craft.leaf(), tints = ['#c3c8b0', '#b0b596', '#a3b38c', '#b8a880'];
    window.Film?.lay(leaf, this.snowU, 1);
    const spot = (i, r) => { const a = r() * 6.283, d = 215 + 45 * Math.sin(a * 3) + r() ** 2 * 420; return [Math.cos(a) * d, -.1, Math.sin(a) * d, .8 + r() * 1.05, .85 + r() * .4, tints[r() * 4 | 0]] };
    const stone = Craft.shade(Craft.detail(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92 }), 'soil', { size: .8 }));
    this.trees = [Craft.many(Craft.broadleaf(1), leaf, 120, spot, 11), Craft.many(Craft.broadleaf(4), leaf, 110, spot, 29), Craft.many(Craft.conifer(3), leaf, 150, spot, 47),
      Craft.many(Craft.rock(2), stone, 60, (i, r) => { const a = r() * 6.283, d = 95 + r() * 240; return [Math.cos(a) * d, .05, Math.sin(a) * d, .6 + r() ** 3 * 2.6, .75] }, 61)];
    for (const o of this.trees) { o.receiveShadow = true; o.userData.deep = false; this.S.add(o) }

    // the house of the low drill
    const hs = this.house = Craft.house();
    hs.visible = false;
    this.S.add(hs);
  }

  // specks in the air (show speed), signal smoke by the target (shows wind), dust at touchdown. Three small point clouds
  particles() {
    const cloud = (n, at, uniforms, vertex, fragment) => {
      const g = new T.BufferGeometry;
      for (const k in at) { const a = new Float32Array(n * at[k][0]); for (let i = 0; i < a.length; i++) a[i] = at[k][1](i); g.setAttribute(k, new T.BufferAttribute(a, at[k][0])) }
      const m = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: { value: 1 }, ...uniforms }, vertexShader: 'uniform float px;varying float al;' + vertex, fragmentShader: 'varying float al;' + fragment }));
      m.frustumCulled = false; m.visible = false; m.renderOrder = 5;
      this.S.add(m);
      return m;
    };
    const rnd = () => Math.random();
    this.motes = cloud(200, { position: [3, rnd] }, { cam: { value: V() }, drift: { value: V() } }, `
      uniform vec3 cam, drift;
      void main(){
        vec3 p = mod(position * 46. + drift - cam, 46.) - 23.;
        vec4 v = viewMatrix * vec4(p + cam, 1.);
        float r = length(p);
        al = smoothstep(23., 9., r) * smoothstep(2., 5., r) * .6;
        gl_PointSize = clamp(px * .045 / -v.z, 1., 5.);
        gl_Position = projectionMatrix * v;
      }`, 'void main(){float r=length(gl_PointCoord-.5);if(r>.5)discard;gl_FragColor=vec4(.96,.86,.72,al);}');
    this.smoke = cloud(110, { position: [3, () => rnd() - .5], ph: [1, i => i / 110] }, { t: { value: 0 }, w: { value: new T.Vector2 } }, `
      attribute float ph; uniform float t; uniform vec2 w;
      void main(){
        float a = fract(ph + t / 13.), s = a * 13.;
        vec3 p = vec3(-17., .4, 13.) + position * (.6 + s * 1.15);
        p.xz += w * s * .75; p.y = max(.3, p.y + 7. * (1. - exp(-s * .2)));
        vec4 v = viewMatrix * vec4(p, 1.);
        al = smoothstep(0., .04, a) * pow(1. - a, 1.2) * .42;
        gl_PointSize = clamp(px * (1.5 + s * .95) / -v.z, 2., 110.);
        gl_Position = projectionMatrix * v;
      }`, 'void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.87,.76,.66,al*smoothstep(1.,.1,r));}');
    this.dust = cloud(46, { position: [3, () => rnd() - .5] }, { t: { value: 9 }, at: { value: V() }, go: { value: new T.Vector2 }, k: { value: 1 } }, `
      uniform float t, k; uniform vec3 at; uniform vec2 go;
      void main(){
        float e = 1. - exp(-t * 2.2);
        vec3 p = at + vec3(position.x * 7., 0., position.z * 7.) * e * k;
        p.xz += go * e * .28;
        p.y = .15 + (position.y + .5) * 2. * e * k;
        vec4 v = viewMatrix * vec4(p, 1.);
        al = .5 * k * smoothstep(0., .08, t) * exp(-t * 1.25);
        gl_PointSize = clamp(px * (.5 + 1.9 * e) / -v.z, 2., 150.);
        gl_Position = projectionMatrix * v;
      }`, 'void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(.76,.62,.46,al*smoothstep(1.,.05,r));}');
  }

  puff(x, z, k, gx, gz) {
    const u = this.dust.material.uniforms;
    u.t.value = 0; u.at.value.set(x, 0, z); u.go.value.set(gx, gz); u.k.value = k;
    this.dust.visible = true;
  }

  // everything that moves by itself, once per drawn frame
  fx(dt) {
    this.clock += dt;
    const D = this.dust.material.uniforms, S = this.smoke.material.uniforms, w = this.wind || [0, 0];
    if (this.dust.visible) { D.t.value += dt; if (D.t.value > 4) this.dust.visible = false }
    S.t.value = this.clock; S.w.value.set(w[0], w[1]);
    this.gu.uGt.value = this.still ? 0 : this.clock; this.gu.uGw.value.set(w[0], w[1]);
    const d = this.motes.material.uniforms.drift.value;
    d.x += w[0] * dt; d.z += w[1] * dt;
    this.motes.visible = !!this.lead && !this.lead.land && !this.low && !this.still;
    if (this.leadJ?.down) { const f = this.near.fall.value; f.x = this.still ? 0 : Math.min(1.7, f.x + dt / 1.9 * (.25 + Math.min(1, f.x) * 1.6 - Math.max(0, f.x - 1) * 1.6)) }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    for (const J of this.js) J.live(dt);
    this.fxPads(dt);
    this.sk.rotation.y = -Math.atan2(w[1], w[0]) + .09 * Math.sin(this.clock * 1.7) + .05 * Math.sin(this.clock * 4.1);
  }

  // move the picture clear of panels
  fxPads(dt) {
    const k = this.still ? 1 : 1 - Math.exp(-dt * 9);
    for (const e in this.pa) this.pa[e] += (this.pad[e] - this.pa[e]) * k;
  }

  setWind(w) {
    this.wind = w;
    const s = Math.hypot(...w);
    this.sk.rotation.y = -Math.atan2(w[1], w[0]);
    this.sk.rotation.z = -(1.35 - 1.3 * Math.min(1, s / 7));
  }

  dot(k, c, n = 260, r = .45) {
    const mt = new T.MeshBasicMaterial({ color: lin(c), toneMapped: false });
    // dots right in front of the camera shrink away, so the trail never hides the view
    mt.onBeforeCompile = q => { q.vertexShader = q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed *= smoothstep(5., 15., length((modelViewMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz));') };
    const m = new T.InstancedMesh(new T.SphereGeometry(r, 8, 6), mt, n);
    m.count = 0;
    m.frustumCulled = false;
    this.S.add(m);
    const M = new T.Matrix4;
    let i = 0;
    return this.dots[k] = { m,
      add(x, y, z) { M.setPosition(x, y, z); m.setMatrixAt(i % n, M); i++; m.count = Math.min(i, n); m.instanceMatrix.needsUpdate = true },
      clear() { i = 0; m.count = 0 } };
  }

  arrow(k, c) {
    const g = new T.Group, m = new T.MeshBasicMaterial({ color: lin(c), toneMapped: false });
    const a = new T.Mesh(new T.CylinderGeometry(.11, .11, 1, 10), m), b = new T.Mesh(new T.ConeGeometry(.42, 2, 14), m);
    g.add(a, b);
    this.S.add(g);
    return this.arrows[k] = { g,
      set(p, d) {
        const L = d.length();
        g.visible = L > .6;
        if (!g.visible) return;
        g.position.copy(p);
        g.quaternion.setFromUnitVectors(V(0, 1, 0), d.clone().normalize());
        a.scale.y = Math.max(.01, L - 1.9); a.position.y = (L - 1.9) / 2; b.position.y = L - 1;
      } };
  }

  clear() {
    for (const k in this.dots) this.S.remove(this.dots[k].m);
    for (const k in this.arrows) this.S.remove(this.arrows[k].g);
    this.dots = {}; this.arrows = {};
    this.house.visible = false;
    this.target.position.set(0, 0, 0);
    this.target.scale.setScalar(1);
    for (const l of this.labs) l.e.remove();
    this.labs = [];
    this.lead = this.leadJ = null; this.js = [];
    this.dust.visible = false;
    this.shake = 0;
    this.near.fall.value.x = 0;
    this.snow(0);
  }

  label(t, cls = '') {
    const e = document.createElement('div');
    e.className = 'lb ' + cls;
    e.textContent = t;
    this.box.append(e);
    const l = { e, p: V(), on: true, w: 0,
      set(p, t) { l.p.copy(p); l.on = true; if (t !== undefined && e.textContent !== t) { e.textContent = t; l.w = 0 } } };
    this.labs.push(l);
    return l;
  }

  // drag to look round, two fingers or Ctrl + wheel to zoom
  input() {
    const P = new Map, c = this.cv;
    let d = 0;
    c.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); c.setPointerCapture(e.pointerId) });
    c.addEventListener('pointermove', e => {
      const o = P.get(e.pointerId);
      if (!o) return;
      if (P.size === 1) { this.user.az -= (e.clientX - o[0]) * .006; this.user.el = Math.max(-1.2, Math.min(1.2, this.user.el + (e.clientY - o[1]) * .005)) }
      P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 2) {
        const [a, b] = [...P.values()], n = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d) this.user.di = Math.max(.35, Math.min(3, this.user.di * d / n));
        d = n;
      }
    });
    const u = e => { P.delete(e.pointerId); d = 0 };
    c.addEventListener('pointerup', u);
    c.addEventListener('pointercancel', u);
    c.addEventListener('dblclick', () => { this.user = { az: 0, el: 0, di: 1 } });
    c.addEventListener('wheel', e => { e.preventDefault(); this.user.di = Math.max(.35, Math.min(3, this.user.di * Math.exp(e.deltaY * .001))) }, { passive: false });
  }

  // camera: angle round the target (0 looks at the front), height angle and distance, eased
  cam(p, az, el, di, dt, snap) {
    if (this.view === 'wide') { di *= 2.5; el += .2 }
    // on the ground there is nothing left to steer: go along with the steps and round to the side, or the falling canopy hides the jumper
    const J = this.leadJ;
    if (J?.down && J.gait && !this.still) {
      const s = J.gait.at(J.tl), e = ss(.3, 2.3, J.tl), h = J.f.hd, m = MOVE.view;
      p = p.clone(); p.x += Math.sin(h) * s.x; p.z -= Math.cos(h) * s.x; p.y += (m.low - p.y) * e; az += m.side * e; el += (m.el - el) * e; di += (m.di - di) * e * (di < 30 ? 1 : 0);
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * 3.2);
    this.az += wrap(az - this.az) * k;
    this.el += (el - this.el) * k;
    this.di += (di - this.di) * k;
    if (snap) this.tg.copy(p); else this.tg.lerp(p, 1 - Math.exp(-dt * 9));
  }

  draw() {
    const c = this.cv, w = c.clientWidth, h = c.clientHeight, C = this.C;
    if (!w || !h) return;
    // at most 1.75 pixels per point, and never more than about 2.6 million in all
    const cap = Math.max(.75, Math.sqrt(2.6e6 / (w * h)));
    const D = Math.min(cap, this.low ? Math.min(1, devicePixelRatio || 1) : Math.min(devicePixelRatio || 1, w < 700 ? 1.75 : 1.5));
    if (this.pw !== w || this.ph !== h) {
      this.R.setPixelRatio(D); this.R.setSize(w, h, false);
      C.aspect = w / h;
      this.pw = w; this.ph = h;
    }
    const p = this.pa, fw = Math.max(200, w - p.l - p.r), fh = Math.max(160, h - p.t - p.b);
    const first = this.view === 'first' && this.leadJ;
    C.fov = first ? (w < h ? 74 : 62) : 42;
    if (first) {
      // eyes of the jumper: the hands and lines stay in the picture
      const f = this.lead, b = this.leadJ.b;
      b.updateWorldMatrix(true, false);
      C.position.copy(b.localToWorld(V(.02, .5, 0).applyMatrix4(this.leadJ.tm)));
      C.position.y = Math.max(1.1, C.position.y);
      C.near = .12;
      C.rotation.order = 'YXZ';
      C.rotation.set(Math.max(-1.3, Math.min(1.2, -.3 - this.user.el)), -f.hd + this.user.az, -f.bank * .55);
    } else {
      const hand = this.still || this.di > 60 ? 0 : 1, ct = this.clock;                      // a camera held by a person is never quite still
      const a = this.az + this.user.az + hand * (.006 * Math.sin(ct * .53) + .003 * Math.sin(ct * 1.31)), e = Math.max(-.6, Math.min(1.5, this.el + this.user.el + hand * .004 * Math.sin(ct * .71 + 1)));
      const d = this.di * this.user.di * Math.max(1.08, h / Math.min(fh, fw * (this.fit || 1)));
      C.position.set(this.tg.x + Math.sin(a) * Math.cos(e) * d, Math.max(.5, this.tg.y + Math.sin(e) * d), this.tg.z - Math.cos(a) * Math.cos(e) * d);
      C.near = Math.max(.15, d * .03);
      if (this.shake) C.position.y += Math.sin(this.shake * 21) * this.shake * .22;
      C.lookAt(this.tg);
    }
    C.setViewOffset(w, h, (p.r - p.l) / 2, (p.b - p.t) / 2, w, h);   // also updates the projection
    this.sky.position.copy(C.position);
    C.updateMatrixWorld();

    const px = h * D / (2 * Math.tan(C.fov * Math.PI / 360));
    for (const m of [this.motes, this.smoke, this.dust]) m.material.uniforms.px.value = px;
    this.motes.material.uniforms.cam.value.copy(C.position);

    // shadow box: round the jumper, and out to the long shadow on the ground when close to it
    const f = V().copy(this.focus || this.tg), s = this.sun;
    let z = this.shz || 9;
    const hgt = this.lead?.h;
    if (hgt < 26 && z < 20) {
      const L = (hgt + 4) / Math.tan(SUN_EL);
      f.x -= this.sunV.x / Math.cos(SUN_EL) * L / 2; f.z -= this.sunV.z / Math.cos(SUN_EL) * L / 2; f.y = this.lead.h / 2;
      z = L / 2 + 9;
    }
    s.target.position.copy(f);
    s.position.copy(f).addScaledVector(this.sunV, 60 + z);
    const q = s.shadow.camera;
    if (Math.abs(q.right - z) > .2) { q.left = q.bottom = -z; q.right = q.top = z; q.near = 5; q.far = 130 + 2 * z; q.updateProjectionMatrix() }

    this.shades();
    const hm = first && this.near.live.uRig.value[0], keep = hm && hm.clone();           // through the jumper's own eyes: without the helmet, or it fills the picture when the head nods
    if (hm) hm.scale(V(0, 0, 0));
    this.R.render(this.S, C);
    if (this.film) {
      const m = this.film;
      m.lite = !!this.low; m.plain = !!this.plain || !!first; m.look = this.snowU.value ? 'snow' : 'field';
      m.see(this.S, C); Object.assign(m.dof, { f: C.position.distanceTo(this.tg), a: .3, from: 320 });   // only the far background goes soft: field, target and jumpers stay sharp
      m.draw(this.clock);
    }
    if (hm) hm.copy(keep);

    // name tags, kept inside the free part of the screen
    const v = V();
    for (const l of this.labs) {
      v.copy(l.p).project(C);
      const on = l.on && v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1;
      l.e.style.display = on ? '' : 'none';
      if (!on) continue;
      if (!l.w) l.w = l.e.offsetWidth;
      const g = this.edge || 6, x = Math.max(p.l + l.w / 2 + g, Math.min(w - p.r - l.w / 2 - g, (v.x + 1) * w / 2)), y = Math.max(p.t + 34, (1 - v.y) * h / 2);
      l.e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-100%)`;
    }
  }
}
