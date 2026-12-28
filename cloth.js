// Cloth simulation for the canopy. For the eye only: it never changes the flight, a landing or a score.
// The canopy is a net of points with weight. Threads between them can bend and bunch up but hardly stretch, suspension lines can only pull,
// air pushes, the ground stops. The page still says where the canopy should be ("the target"), and the net is drawn there by a spring:
// a hard spring while the wing is full of air, a weak one when it opens or falls down. So the timeline can be moved freely.
window.Cloth = (() => {
  const cl = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

  class Sheet {
    // nu points across, nh along the chord. rest: x, y, z of every point of the full wing. seam: which columns carry lines (stiffer)
    constructor(nu, nh, rest, seam = () => true) {
      const n = this.n = nu * nh; this.nu = nu; this.nh = nh;
      for (const k of ['p', 'q', 'T', 'T0', 'off']) this[k] = new Float32Array(n * 3);
      this.s = new Float32Array(n); this.fresh = true; this.t = 0; this.ties = [];
      const A = [], B = [], L = [], at = (j, i) => j * nh + i;
      const add = (a, b, k) => { A.push(a); B.push(b); L.push(Math.hypot(rest[a * 3] - rest[b * 3], rest[a * 3 + 1] - rest[b * 3 + 1], rest[a * 3 + 2] - rest[b * 3 + 2])); K.push(k) }, K = [];
      for (let j = 0; j < nu; j++) for (let i = 0; i < nh; i++) {
        const a = at(j, i);
        this.s[a] = (seam(j) ? 1 : .74) * (1 - .34 * (i / (nh - 1)) ** 2);                       // softer between the seams and at the back edge
        if (i + 1 < nh) add(a, at(j, i + 1), 1);
        if (j + 1 < nu) add(a, at(j + 1, i), 1);
        if (j + 1 < nu && i + 1 < nh) { add(a, at(j + 1, i + 1), .5); add(at(j, i + 1), at(j + 1, i), .5) }
        if (j + 2 < nu) add(a, at(j + 2, i), .12);                                                // against sharp folds
        if (i + 2 < nh) add(a, at(j, i + 2), .12);
      }
      this.A = Uint16Array.from(A); this.B = Uint16Array.from(B); this.L = Float32Array.from(L); this.K = Float32Array.from(K);
    }
    // a line from point i to an anchor. It holds when tight and hangs loose otherwise. len is set by the page
    tie(i) { const t = { i, x: 0, y: 0, z: 0, len: 1e9 }; this.ties.push(t); return t }
    reset() { this.fresh = true }
    // dt in seconds. T must hold the new target. o: hold (how hard the air shapes the wing, 1/s), calm (1 = no overshoot), g (weight),
    // gust (push of the air), c (center of the wing), wind, air (drag), floor (height of the ground or null), far (most distance from the target), squash
    step(dt, o) {
      const { p, q, T, T0, s, n, A, B, L, K, nh } = this;
      let jump = this.fresh;
      if (!jump) { let d = 0; for (let k = 0; k < 8; k++) { const i = ((k + .5) / 8 * n | 0) * 3; d += Math.hypot(T[i] - T0[i], T[i + 1] - T0[i + 1], T[i + 2] - T0[i + 2]) } jump = d / 8 > 1.6 }
      if (jump) { p.set(T); q.set(T); T0.set(T); this.fresh = false; this.off.fill(0); return }
      if (!(dt > 0)) { this.out(o); T0.set(T); return }
      dt = Math.min(dt, .05);
      const m = Math.max(1, Math.min(4, Math.ceil(dt * (o.lite ? 50 : 84)))), h = dt / m, w = o.hold, z = 2 * (o.calm ?? .25), g = o.g || 0, air = o.air || 0, W = o.wind || [0, 0, 0], c = o.c || [0, 0, 0];
      const sq = o.squash ?? .2, fl = o.floor ?? null, it = o.lite ? 3 : 6;
      for (let r = 0; r < m; r++) {
        const f = (r + 1) / m; this.t += h; const t = this.t;
        for (let i = 0, k = 0; i < n; i++, k += 3) {
          const wi = w * s[i], w2 = wi * wi, d = z * wi, j = i / nh | 0, e = i % nh / (nh - 1), u = j / (this.nu - 1);
          let ax = T0[k] + (T[k] - T0[k]) * f, ay = T0[k + 1] + (T[k + 1] - T0[k + 1]) * f, az = T0[k + 2] + (T[k + 2] - T0[k + 2]) * f;
          // the air: waves that run from the nose to the back edge, stronger there, and slower swells across the wing
          let nx = ax - c[0], ny = ay - c[1], nz = az - c[2]; const nl = 1 / Math.max(.2, Math.hypot(nx, ny, nz));
          const a = o.gust * (.3 + .9 * e * e) * (Math.sin(e * 9 - t * 15 + u * 21) * .5 + Math.sin(e * 15 - t * 23.7 - u * 43) * .35 + Math.sin(u * 12.6 + t * 3.1) * .55 + Math.sin(u * 27 - t * 5.3 + e * 4) * .3) * nl;
          const vx = (p[k] - q[k]) / h, vy = (p[k + 1] - q[k + 1]) / h, vz = (p[k + 2] - q[k + 2]) / h;
          const tx = (T[k] - T0[k]) / dt, ty = (T[k + 1] - T0[k + 1]) / dt, tz = (T[k + 2] - T0[k + 2]) / dt;
          ax = w2 * (ax - p[k]) + d * (tx - vx) + a * nx + air * (W[0] - vx);
          ay = w2 * (ay - p[k + 1]) + d * (ty - vy) + a * ny + air * (W[1] - vy) - g;
          az = w2 * (az - p[k + 2]) + d * (tz - vz) + a * nz + air * (W[2] - vz);
          q[k] = p[k]; q[k + 1] = p[k + 1]; q[k + 2] = p[k + 2];
          p[k] += (vx + ax * h) * h; p[k + 1] += (vy + ay * h) * h; p[k + 2] += (vz + az * h) * h;
        }
        for (let y = 0; y < it; y++) {
          for (let k = 0, N = A.length; k < N; k++) {
            const a = A[k] * 3, b = B[k] * 3, x = p[b] - p[a], yy = p[b + 1] - p[a + 1], zz = p[b + 2] - p[a + 2], l = Math.sqrt(x * x + yy * yy + zz * zz) || 1e-6;
            let v = (l - L[k]) / l * .5 * K[k]; if (v < 0) v *= sq;                              // cloth resists a pull, and gives way to a push
            p[a] += x * v; p[a + 1] += yy * v; p[a + 2] += zz * v; p[b] -= x * v; p[b + 1] -= yy * v; p[b + 2] -= zz * v;
          }
          for (const b of this.ties) { const k = b.i * 3, x = p[k] - b.x, yy = p[k + 1] - b.y, zz = p[k + 2] - b.z, l = Math.hypot(x, yy, zz); if (l > b.len) { const v = 1 - b.len / l; p[k] -= x * v; p[k + 1] -= yy * v; p[k + 2] -= zz * v } }
        }
        const far = o.far ?? .3;
        for (let i = 0, k = 0; i < n; i++, k += 3) {
          const x = p[k] - T[k], y = p[k + 1] - T[k + 1], zz = p[k + 2] - T[k + 2], l = Math.hypot(x, y, zz);
          if (l > far) { const v = far / l; p[k] = T[k] + x * v; p[k + 1] = T[k + 1] + y * v; p[k + 2] = T[k + 2] + zz * v }
          if (fl !== null && p[k + 1] < fl) { p[k + 1] = fl; q[k + 1] = fl; q[k] += (p[k] - q[k]) * .6; q[k + 2] += (p[k + 2] - q[k + 2]) * .6 }      // the grass holds the cloth
        }
      }
      T0.set(T); this.out(o);
    }
    out() { const { p, T, off } = this; for (let k = 0; k < p.length; k++) off[k] = p[k] - T[k] }
  }

  // ---- the canopy of the light models (class/a/ra1*.json), which bend on the graphics chip: the net goes there as a small picture
  const NU = 33, NH = 9, CY = .6, ANG = .92, X0 = -2.1, X1 = 1.35;
  // the shader code. It looks up a point by its angle across the wing and its place along the chord, so lines and cloth stay together
  const HEAD = `uniform highp sampler2D uNet;uniform vec4 uNetK;vec3 netP;
    vec3 netT(float a,float b){return texture2D(uNet,vec2((clamp(a,0.,${NU - 1}.)+.5)/${NU}.,(clamp(b,0.,${NH - 1}.)+.5)/${NH}.)).xyz;}
    vec3 net(vec2 g){vec2 i=floor(g),f=g-i;f=f*f*(3.-2.*f);return mix(mix(netT(i.x,i.y),netT(i.x+1.,i.y),f.x),mix(netT(i.x,i.y+1.),netT(i.x+1.,i.y+1.),f.x),f.y);}
    vec2 netG(vec3 q){return vec2((atan(q.z,max(.5,q.y-${CY}))/${ANG}*.5+.5)*${NU - 1}.,(${X1}-q.x)/${(X1 - X0).toFixed(2)}*${NH - 1}.);}`;
  const NORMAL = `if(uNetK.x>.5){float k=smoothstep(3.4,5.,length(vec2(position.y-${CY},position.z)));if(k>.01&&length(objectNormal)>.0){vec2 g=netG(position);vec3 N=normalize(objectNormal),
    H=vec3(uNetK.y,uNetK.z,0.),U=cross(N,H),dh=net(g+vec2(0.,.6))-net(g-vec2(0.,.6)),du=net(g+vec2(.6,0.))-net(g-vec2(.6,0.));if(dot(U,vec3(0.,0.,1.))<0.)U=-U;
    objectNormal=normalize(N+k*(H*dot(dh,N)*${((NH - 1) / (X1 - X0) / 1.2).toFixed(2)}-U*dot(du,N)*2.2));}}`;
  const MOVE = `if(uNetK.x>.5){float k=smoothstep(3.4,5.,length(vec2(netP.y-${CY},netP.z)));if(k>0.)transformed+=net(netG(netP))*k;}`;
  const uniforms = () => ({ uNet: { value: blank() }, uNetK: { value: new THREE.Vector4(0, 1, 0, 0) } });
  let none = null; const blank = () => none || (none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat));
  const can = R => R.capabilities.vertexTextures && (R.capabilities.isWebGL2 || !!R.extensions.get('OES_texture_float'));

  class Wing {
    // geos: the cloth of the model. u: the uniforms of its materials
    constructor(geos, u) {
      const S = new Float32Array(NU * NH * 4);
      for (const G of geos) { const a = G.attributes.position.array; for (let i = 0; i < a.length; i += 3) { const y = a[i + 1] - CY, z = a[i + 2]; if (y < 2 || y > 7.3) continue; const j = Math.round((Math.atan2(z, y) / ANG * .5 + .5) * (NU - 1)), e = Math.round((X1 - a[i]) / (X1 - X0) * (NH - 1)); if (j < 0 || j >= NU || e < 0 || e >= NH) continue; const k = (j * NH + e) * 4; S[k] += a[i]; S[k + 1] += a[i + 1]; S[k + 2] += z; S[k + 3]++ } }
      let all = [0, 0]; for (let k = 0; k < S.length; k += 4) if (S[k + 3]) { all[0] += Math.hypot(S[k + 1] / S[k + 3] - CY, S[k + 2] / S[k + 3]); all[1]++ }
      const r0 = all[0] / Math.max(1, all[1]), P = this.rest = new Float32Array(NU * NH * 3);
      for (let j = 0; j < NU; j++) for (let e = 0; e < NH; e++) { const k = j * NH + e, a = (j / (NU - 1) * 2 - 1) * ANG, x = X1 - e / (NH - 1) * (X1 - X0), s = S[k * 4 + 3], r = s ? Math.hypot(S[k * 4 + 1] / s - CY, S[k * 4 + 2] / s) : r0; P.set([x, CY + r * Math.cos(a), r * Math.sin(a)], k * 3) }
      this.net = new Sheet(NU, NH, P, j => j % 4 === 0); this.u = u; this.data = new Float32Array(NU * NH * 4);
      const t = this.tex = new THREE.DataTexture(this.data, NU, NH, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false;
      u.uNet.value = t; this.v = new THREE.Vector3; this.m = new THREE.Matrix3;
    }
    // M: place of the model in the world. fall: how far the canopy has come down (0 up, 1 tipped, 1.7 lying), side: 1 or -1, bend(p, fall, side) the page's own path
    step(dt, M, o, bend) {
      const { net, rest, v, data } = this, T = net.T;
      for (let k = 0; k < T.length; k += 3) { v.set(rest[k], rest[k + 1], rest[k + 2]); if (bend) bend(v); v.applyMatrix4(M); T[k] = v.x; T[k + 1] = v.y; T[k + 2] = v.z }
      v.set(0, CY, 0).applyMatrix4(M); net.step(dt, { ...o, c: [v.x, v.y, v.z] });
      const e = this.m.setFromMatrix4(M).transpose().elements, f = net.off;                      // back into the frame of the model (it is only turned, never stretched)
      for (let j = 0; j < NU; j++) for (let i = 0; i < NH; i++) { const k = (j * NH + i) * 3, d = (i * NU + j) * 4, x = f[k], y = f[k + 1], z = f[k + 2]; data[d] = e[0] * x + e[3] * y + e[6] * z; data[d + 1] = e[1] * x + e[4] * y + e[7] * z; data[d + 2] = e[2] * x + e[5] * y + e[8] * z }
      this.tex.needsUpdate = true; this.u.uNetK.value.x = 1;
    }
    rest0() { this.net.reset(); this.u.uNetK.value.x = 0 }
  }
  return { Sheet, Wing, can, uniforms, HEAD, NORMAL, MOVE, cl };
})();
