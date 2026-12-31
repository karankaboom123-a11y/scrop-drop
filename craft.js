// Things made by rules instead of drawn by hand, shared by the 3D scenes. Load after three.js and film.js.
//   shapes     Craft.broadleaf, conifer, rock, tuft, ridge, plane, house. Edges are never quite sharp: Craft.bevel, rod
//   materials  Craft.detail(material, kind)   fine relief and changing roughness on fabric, webbing, metal, paint,
//                                             and wear: dust on top, dirt, faded cloth, dull patches, oil streaks
//              Craft.earth(material)          the same for ground, and it takes the shadows of Craft.field
//              Craft.leaf(), Craft.grass()    leaves with gaps, grass that moves in the wind
//   shadows    Craft.field(renderer, scene)   one large shadow map for things that stand still, worked out once
// Everything is a drawing aid. The aircraft is a general twin-engine transport, not one certain type.
window.Craft = (() => {
  const T = window.THREE; if (!T) return null;
  const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), lin = c => new T.Color(c).convertSRGBToLinear(), cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), sm = u => { u = cl(u); return u * u * (3 - 2 * u) };
  const dice = s => () => (s = s * 16807 % 2147483647) / 2147483647;

  // ---- noise that repeats without a seam
  function noise(per, seed) {
    const r = dice(seed), G = Array.from({ length: per * per }, () => { const a = r() * 6.2832; return [Math.cos(a), Math.sin(a)] });
    return (x, y) => {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, m = k => ((k % per) + per) % per, g = (a, b) => { const q = G[m(j + b) * per + m(i + a)]; return q[0] * (u - a) + q[1] * (v - b) };
      const f = u * u * u * (u * (u * 6 - 15) + 10), h = v * v * v * (v * (v * 6 - 15) + 10), a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1);
      return a + (b - a) * f + (c - a) * h + (a - b - c + d) * f * h;
    };
  }
  // octaves of it, 0 to 1. bill: rounded heaps instead of waves
  function heap(n, per, oct, seed, bill) {
    const o = new Float32Array(n * n); let amp = 1, all = 0;
    for (let k = 0; k < oct; k++) { const p = per << k, f = noise(p, seed + k * 131); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = f(x / n * p, y / n * p) * 1.5; o[y * n + x] += amp * (bill ? 1 - Math.abs(v) * 1.7 : v * .5 + .5) } all += amp; amp *= .5 }
    for (let i = 0; i < o.length; i++) o[i] /= all; return o;
  }
  const made = {}, once = (k, f) => made[k] ||= f();
  function texture(n, px) { const t = new T.DataTexture(px, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t }
  // slope in red and green, height in blue, roughness in alpha
  function relief(n, h, k, rough) {
    const p = new Uint8Array(n * n * 4), w = i => (i + n) % n;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x, a = (h[y * n + w(x - 1)] - h[y * n + w(x + 1)]) * k, b = (h[w(y - 1) * n + x] - h[w(y + 1) * n + x]) * k; p[i * 4] = cl(a * .5 + .5) * 255; p[i * 4 + 1] = cl(b * .5 + .5) * 255; p[i * 4 + 2] = cl(h[i]) * 255; p[i * 4 + 3] = cl(rough ? rough[i] : h[i]) * 255 }
    return texture(n, p);
  }
  const N = 256, KIND = {
    // ripstop: a fine grid of thicker threads over cloth with soft creases
    cloth: () => { const a = heap(N, 3, 4, 5), b = heap(N, 6, 3, 9, 1), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] = a[i] * .62 + b[i] * .30 + (x % 16 < 2 || y % 16 < 2 ? .05 : 0) + ((x + y) % 2) * .012 } return relief(N, h, 7, a) },
    // heavy woven nylon of rucksacks and webbing
    cordura: () => { const a = heap(N, 4, 4, 15), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] = a[i] * .55 + .10 * Math.abs(Math.sin(x * Math.PI / 4)) * ((y >> 2) % 2) + .10 * Math.abs(Math.sin(y * Math.PI / 4)) * ((x >> 2) % 2) } return relief(N, h, 5, a) },
    // handled metal: long scratches and dull patches
    metal: () => { const a = heap(N, 4, 4, 25), h = Float32Array.from(a, v => v * .3), r = dice(8); for (let k = 0; k < 150; k++) { let x = r() * N, y = r() * N; const d = r() * 6.28, L = 10 + r() * 60; for (let i = 0; i < L; i++) { x += Math.cos(d); y += Math.sin(d); h[((y | 0) + N * 9) % N * N + ((x | 0) + N * 9) % N] -= .07 } } return relief(N, h, 3, a) },
    // painted sheet: seams between panels and rows of rivets
    panel: () => { const a = heap(N, 3, 4, 35), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, sx = x % 128, sy = (y + (x > 127 ? 64 : 0)) % 128; h[i] = .5 + a[i] * .10 - (sx < 2 || sy < 2 ? .22 : 0) + ((sx === 6 || sx === 122) && y % 8 < 2 || (sy === 6 || sy === 122) && x % 8 < 2 ? .12 : 0) } return relief(N, h, 4, a) },
    soil: () => { const a = heap(N, 4, 6, 45), b = heap(N, 12, 3, 55, 1), h = new Float32Array(N * N); for (let i = 0; i < h.length; i++) h[i] = a[i] * .72 + b[i] ** 3 * .30; return relief(N, h, 6, a) },
    leaf: () => { const r = dice(12), h = new Float32Array(N * N).fill(.12); for (let k = 0; k < 620; k++) { const x = r() * N, y = r() * N, d = r() * 6.28, c = Math.cos(d), s = Math.sin(d), L = 9 + r() * 7, w = L * .42, z = .45 + r() * .55; for (let j = -16; j <= 16; j++) for (let i = -16; i <= 16; i++) { const u = (i * c + j * s) / L, v = (-i * s + j * c) / w, q = u * u + v * v; if (q < 1) { const t = (((y + j) | 0) + N) % N * N + (((x + i) | 0) + N) % N; h[t] = Math.max(h[t], z * (1 - q * .35) - (Math.abs(v) < .1 ? .06 : 0)) } } } return relief(N, h, 3) },
    // brick courses and roof tiles, for the house
    brick: () => { const a = heap(N, 4, 4, 65), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x, row = y >> 4, q = (x + (row % 2) * 16) % 32; h[i] = (y % 16 < 2 || q < 2 ? .3 : .75) + a[i] * .2 } return relief(N, h, 3, a) },
    tile: () => { const a = heap(N, 4, 4, 75), h = new Float32Array(N * N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = y * N + x; h[i] = .25 + .35 * Math.abs(Math.sin(x / 16 * Math.PI)) + .3 * (y % 32) / 32 + a[i] * .1 } return relief(N, h, 3, a) },
    // for clouds: broad shapes in red, heaps in green, fine heaps in blue
    cloud: () => { const a = heap(N, 4, 5, 85), b = heap(N, 8, 4, 95, 1), c = heap(N, 24, 3, 99, 1), p = new Uint8Array(N * N * 4); for (let i = 0; i < a.length; i++) { p[i * 4] = cl((a[i] - .5) * 1.7 + .5) * 255; p[i * 4 + 1] = cl(b[i]) * 255; p[i * 4 + 2] = cl(c[i]) * 255; p[i * 4 + 3] = 255 } return texture(N, p) }
  };
  const map = k => once(k, KIND[k]);

  // ---- materials. chain() adds shader code without losing what is already there
  function chain(m, key, f) {
    const was = m.onBeforeCompile, k0 = m.customProgramCacheKey;
    m.onBeforeCompile = function (s, r) { was?.call(this, s, r); f(s) };
    m.customProgramCacheKey = function () { return key + '|' + was + '|' + k0.call(this) }; return m;
  }
  const put = (s, where, code) => s.replace(`#include <${where}>`, `#include <${where}>\n${code}`);
  // The living part of the jumper model (class/a/ra1*.json: feet at y -1.5, canopy at 5 to 7, pilot chute above): ripples in the fabric,
  // a dancing pilot chute, legs that swing, knees that bend on landing. Everything is a function of the place in the model, so the
  // lines stay fixed to the cloth. uLive: time, ripple size in meters, feet forward, feet sideways. uBody: knee bend, step, collapse, breathing
  // Head, arms, trunk and legs turn on joints. aRig: which part (0 trunk, 1 head, 2 left arm, 3 right arm, 4 left leg, 5 right leg),
  // share of the forearm or shin, share of the hand or foot.
  // uRig: 0 head, 1 to 3 and 4 to 6 upper arm, forearm and hand (left, right), 7 trunk, 8 to 10 and 11 to 13 thigh, shin and foot (left, right)
  const RIG = `uniform vec4 uLive,uBody;uniform mat4 uRig[14];attribute vec3 aRig;
    mat4 rig(float y){ float a=aRig.x,f=aRig.y,h=aRig.z,w=1.-smoothstep(.8,1.9,y); mat4 I=mat4(1.),B=uRig[7]*w+I*(1.-w);   // the trunk also takes the risers along, less and less toward the lines
      if(a<.5)return B; if(a<1.5)return B*(I*(1.-f)+uRig[0]*f);
      float s=(a<2.5?a-2.:a<3.5?a-3.:a<4.5?a-4.:a-5.)*2.5,r=1.-s;   // what is left with the trunk, so sleeves and trousers stay sewn on
      if(a<2.5)return B*(I*s+(uRig[1]*(1.-f)+uRig[2]*(f-h)+uRig[3]*h)*r); if(a<3.5)return B*(I*s+(uRig[4]*(1.-f)+uRig[5]*(f-h)+uRig[6]*h)*r);
      if(a<4.5)return B*s+(uRig[8]*(1.-f)+uRig[9]*(f-h)+uRig[10]*h)*r; return B*s+(uRig[11]*(1.-f)+uRig[12]*(f-h)+uRig[13]*h)*r; }`;
  const LIVE = `{ transformed=(rig(position.y)*vec4(transformed,1.)).xyz; vec3 q=transformed; float k=smoothstep(3.4,5.,length(vec2(q.y-.6,q.z))),t=uLive.x,e=uLive.y*k;
    float tail=1.-smoothstep(-1.9,.6,q.x),r=sin(q.z*2.6+q.x*1.7-t*6.5)*.6+sin(q.z*5.3-q.x*3.1-t*11.)*.4;
    transformed.y+=e*r*(.35+tail)-uBody.z*k*abs(q.z)*.22;
    transformed.x-=uBody.z*k*abs(q.z)*.26;
    transformed.z*=1.+k*(uBody.w*.012-uBody.z*.18);
    float p=smoothstep(7.4,9.6,q.y); transformed.xz+=p*vec2(.10*sin(t*2.7),.22*sin(t*2.1)+.07*sin(t*5.3))*min(1.,uLive.y*60.);
    float l=1.-smoothstep(-1.5,-.5,q.y); l*=l;
    transformed.x+=l*(uLive.z+clamp(q.z*9.,-1.,1.)*smoothstep(-.2,0.,q.x)*uBody.y); transformed.z+=l*uLive.w;
    transformed.y-=uBody.x*smoothstep(-1.42,-.72,q.y); transformed.x+=uBody.x*.75*exp(-pow((q.y+1.02)/.24,2.)); }`;
  const RIPPLE = `{ float k=smoothstep(3.4,5.,length(vec2(position.y-.6,position.z)))*uLive.y,t=uLive.x;
    float a=cos(position.z*2.6+position.x*1.7-t*6.5)*.6,b=cos(position.z*5.3-position.x*3.1-t*11.)*.4; objectNormal-=k*3.2*vec3(1.7*a-3.1*b,0.,2.6*a+5.3*b); mat4 rm=rig(position.y); objectNormal=mat3(rm[0].xyz,rm[1].xyz,rm[2].xyz)*objectNormal; }`;
  const still = () => ({ uLive: { value: new T.Vector4(0, 0, 0, 0) }, uBody: { value: new T.Vector4(0, 0, 0, 0) }, uRig: { value: Array.from({ length: 14 }, () => new T.Matrix4) }, ...window.Cloth?.uniforms() });
  const alive = (m, u) => chain(m, 'alive', s => {
    Object.assign(s.uniforms, u); const N = window.Cloth && u.uNet ? window.Cloth : null;      // the cloth net (cloth.js) comes last, on top of everything else
    s.vertexShader = put(put(put(s.vertexShader, 'common', RIG + (N ? '\n' + N.HEAD : '')), 'beginnormal_vertex', RIPPLE), 'morphtarget_vertex', (N ? 'netP=transformed;\n' : '') + LIVE);
    if (N) s.vertexShader = put(put(s.vertexShader, 'skinnormal_vertex', N.NORMAL), 'skinning_vertex', N.MOVE);
  });
  // the net for one jumper model, or null when this device cannot do it. geos: its cloth, u: the values of its materials
  const wing = (R, geos, u) => window.Cloth && u.uNet && window.Cloth.can(R) ? new window.Cloth.Wing(geos, u) : null;

  // Find the head and the arms in the detailed model (ra1.json) by looking at its loose pieces, and mark them for the joints.
  // z is the side: right is +. The orange toggle rings and the lines keep their own shapes from the file.
  function joints(parts) {
    const st = (a, b, x) => { x = Math.max(0, Math.min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x) };
    for (const { G, tag } of parts) {
      if (G.attributes.aRig) continue;                                                      // the sculpted jumper brings its own joints
      const p = G.attributes.position, n = p.count, rig = new Float32Array(n * 3);
      G.setAttribute('aRig', new T.BufferAttribute(rig, 3));
      if (tag !== 'st' && tag !== 'mv') continue;
      const up = new Int32Array(n), at = new Map, ix = G.index, box = {}, mo = G.morphAttributes.position;
      for (let i = 0; i < n; i++) up[i] = i;
      const top = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i };
      for (let i = 0; i < n; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 3000)).join(); at.has(k) ? up[top(i)] = top(at.get(k)) : at.set(k, i) }
      for (let i = 0; i < ix.count; i += 3) { const a = top(ix.getX(i)); up[top(ix.getX(i + 1))] = a; up[top(ix.getX(i + 2))] = a }
      for (let i = 0; i < n; i++) {
        const b = box[top(i)] ??= { y0: 9, y1: -9, z0: 9, z1: -9 }, y = p.getY(i), z = p.getZ(i);
        b.y0 = Math.min(b.y0, y); b.y1 = Math.max(b.y1, y); b.z0 = Math.min(b.z0, z); b.z1 = Math.max(b.z1, z);
      }
      for (let i = 0; i < n; i++) {
        const b = box[top(i)], y = p.getY(i), wide = Math.max(-b.z0, b.z1);
        if (tag === 'mv') {
          if (b.y0 > .6) continue;                                                     // the toggle ring
          rig.set([b.z0 + b.z1 > 0 ? 3 : 2, st(.15, .29, y), st(.42, .46, y)], i * 3);
          for (const m of mo) m.setXYZ(i, 0, 0, 0);
        } else if (b.y0 >= .02 && b.y1 < .42 && wide < .152 && !(b.y0 < .1 && wide > .12)) rig.set([1, b.y0 > .085 ? 1 : st(.04, .13, y), 0], i * 3);
        else if (b.z0 >= 0 && b.z0 < .05 && b.z1 > .2 && b.y0 < -.1 && b.y1 > .1 && b.y1 < .2) rig.set([1, st(-.12, .14, y), 0], i * 3);     // the oxygen hose bends with the mask
      }
    }
  }
  // Put the head and the arms in place. o: yaw (right is +), nod (down is +), tip, and for each hand [left, right]:
  // pull (0 to 1, as the ring is drawn) and hold (0 hand on the riser, 1 hand in the ring). at: [{p, k}, ...] another place to reach for, k from 0 to 1
  const reach = (() => {
    const v = (x, y, z) => new T.Vector3(x, y, z), S0 = v(), E0 = v(), W0 = v(), S1 = v(), E1 = v(), W1 = v(), G1 = v(), d = v(), pole = v(), f0 = v(), f1 = v(), t = v(), q = new T.Quaternion, qf = new T.Quaternion, qh = new T.Quaternion, I = new T.Quaternion, eu = new T.Euler;
    const set = (m, from, to, q) => m.makeRotationFromQuaternion(q).setPosition(t.copy(from).applyQuaternion(q).negate().add(to));
    return (u, o) => {
      const M = u.uRig.value; q.setFromEuler(eu.set(o.tip || 0, -o.yaw, -o.nod, 'YXZ')); S0.set(0, .09, 0); set(M[0], S0, S0, q);
      for (let i = 0; i < 2; i++) {
        const s = i ? 1 : -1, p = o.pull[i], h = o.hold[i], e = h * h * (3 - 2 * h), bow = Math.sin(Math.PI * e);
        S0.set(-.005, -.07, .205 * s); E0.set(-.036, .22, .252 * s); W0.set(-.046, .43, .253 * s);
        const a = E0.distanceTo(S0), b = W0.distanceTo(E0);
        G1.set(-.07 + .12 * p, .632 - .78 * p, (.27 + .10 * p) * s).lerp(t.set(.085, .30, .2 * s), 1 - e).add(t.set(.05 * bow, 0, .06 * bow * s));
        const go = o.at?.[i]; if (go?.k > 0) window.Gait.warp(G1, go.p, go.k, [.12, .02, .05], s);
        qh.copy(I);
        for (let k = 0; k < 4; k++) {
          W1.set(-.045, .14, -.005 * s).applyQuaternion(qh).negate().add(G1); S1.copy(S0); S1.y += .03 * e;
          d.copy(W1).sub(S1); let L = d.length(); const far = (a + b) * .999;
          if (L > far) { S1.addScaledVector(d, Math.min(.07, L - far) / L); d.copy(W1).sub(S1); L = d.length() }                         // the shoulder follows a long reach
          d.divideScalar(L); L = Math.max(Math.abs(a - b) * 1.02, Math.min(far, L)); W1.copy(S1).addScaledVector(d, L);
          const c = Math.max(-1, Math.min(1, (a * a + L * L - b * b) / (2 * a * L)));
          pole.set(-.25, -.55, .75 * s).addScaledVector(d, -pole.dot(d)).normalize();
          E1.copy(S1).addScaledVector(d, a * c).addScaledVector(pole, a * Math.sqrt(1 - c * c));
          qf.setFromUnitVectors(f0.copy(W0).sub(E0).normalize(), f1.copy(W1).sub(E1).normalize()); qh.copy(I).slerp(qf, .5);
        }
        q.setFromUnitVectors(f0.copy(E0).sub(S0).normalize(), f1.copy(E1).sub(S1).normalize());
        set(M[1 + i * 3], S0, S1, q); set(M[2 + i * 3], E0, E1, qf); set(M[3 + i * 3], W0, W1, qh);
      }
    };
  })();
  // Put the trunk and the legs in place. o: trunk (matrix), hip (turn of the hips against the trunk), pole (where the knees point),
  // foot: for left and right the place p and the turn q of the ankle, in the space of the model. The knees are found from the hips and the
  // ankles, so a planted foot stays where it is whatever the body does. Gives the two knees back
  const legs = (() => {
    const v = (x, y, z) => new T.Vector3(x, y, z), Q = () => new T.Quaternion, TH = .42, SH = .39, m = new T.Matrix4, d = v(), k = v(), c = v(), t = v(), a = v(), b = v(), n = v(), S = v(), J = [v(), v()], q = Q(), Z = v(0, 0, 1), Y = v(0, 1, 0);
    const turn = (q, d, n) => q.setFromRotationMatrix(m.makeBasis(d, n, c.crossVectors(d, n)));
    const solve = (S, E, pole, J, a, b, n) => { d.copy(E).sub(S); const D = Math.max(.12, Math.min((TH + SH) * .997, d.length())); d.normalize(); const x = (TH * TH - SH * SH + D * D) / (2 * D), h = Math.sqrt(Math.max(0, TH * TH - x * x));
      k.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); J.copy(S).addScaledVector(d, x).addScaledVector(k, h); E.copy(S).addScaledVector(d, D); a.copy(J).sub(S).normalize(); b.copy(E).sub(J).normalize(); n.crossVectors(k, d).normalize() };
    const R = [-1, 1].map(s => { const S = v(-.005, -.66, s * .1), E = v(.1, -1.4, s * .13), J = v(); solve(S, E, v(1, 0, s * .12), J, a, b, n); return { S, J, E, u: turn(Q(), a, n).invert(), f: turn(Q(), b, n).invert(), t: Q().setFromAxisAngle(Y, -s * .12).multiply(q.setFromAxisAngle(Z, -.25)).invert() } });
    const set = (M, from, to, q) => M.makeRotationFromQuaternion(q).setPosition(t.copy(from).applyQuaternion(q).negate().add(to));
    return (u, o) => {
      const M = u.uRig.value; M[7].copy(o.trunk); const cs = Math.cos(o.hip || 0), sn = Math.sin(o.hip || 0);
      for (let i = 0; i < 2; i++) {
        const r = R[i], F = o.foot[i], z = r.S.z; S.set(-.005 + z * sn, -.66, z * cs).applyMatrix4(o.trunk); solve(S, F.p, o.pole[i], J[i], a, b, n);
        set(M[8 + i * 3], r.S, S, turn(q, a, n).multiply(r.u)); set(M[9 + i * 3], r.J, J[i], turn(q, b, n).multiply(r.f)); set(M[10 + i * 3], r.E, F.p, q.copy(F.q).multiply(r.t));
      }
      return J;
    };
  })();
  // relief seen from three sides, so it needs no unwrapped model. size: meters for one repeat
  const DET = { cloth: [1.1, .55, .30], cordura: [.16, .50, .22], metal: [.14, .30, .50], panel: [3.2, .40, .35], soil: [.9, .8, .2] };
  // wear: uneven color, dust that settles on top, dull or dirty patches, streaks along the airflow
  const WEAR = { cloth: [.16, .05, .10, 0], cordura: [.34, .22, .14, 0], metal: [.42, .10, .42, 0], panel: [.30, .10, .22, .55], soil: [.30, .12, .1, 0] };
  function detail(m, kind, o = {}) {
    const d = DET[kind], k = o.wear ?? 1, u = { uDt: { value: map(kind) }, uDw: { value: map('cloud') }, uDk: { value: V(1 / (o.size || d[0]), o.depth ?? d[1], o.rough ?? d[2]) }, uWr: { value: new T.Vector4(...WEAR[kind].map(v => v * k)) } };
    return chain(m, 'detail' + (o.rest ? 'R' : ''), s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = put(put(s.vertexShader, 'common', (o.rest ? REST : '') + 'varying vec3 vCp,vCn;'), 'begin_vertex', o.rest ? 'vCp=rest;vCn=restN;' : 'vCp=position;vCn=normal;');
      s.fragmentShader = put(put(s.fragmentShader, 'common', 'varying vec3 vCp,vCn;uniform sampler2D uDt,uDw;uniform vec3 uDk;uniform vec4 uWr;uniform mat3 normalMatrix;'), 'normal_fragment_maps', `{
        vec3 w=pow(abs(normalize(vCn)),vec3(4.));w/=w.x+w.y+w.z;
        vec4 X=texture2D(uDt,vCp.zy*uDk.x),Y=texture2D(uDt,vCp.xz*uDk.x),Z=texture2D(uDt,vCp.xy*uDk.x);
        vec3 g=vec3(0.,X.y-.5,X.x-.5)*w.x+vec3(Y.x-.5,0.,Y.y-.5)*w.y+vec3(Z.x-.5,Z.y-.5,0.)*w.z;
        normal=normalize(normal+normalMatrix*g*uDk.y*2.);
        roughnessFactor=roughnessFactor+(dot(vec3(X.a,Y.a,Z.a),w)-.5)*uDk.z*2.;
        // wear, at two sizes, so no surface is the same all over
        vec2 q=w.x>max(w.y,w.z)?vCp.zy:w.y>w.z?vCp.xz:vCp.xy;vec3 A=texture2D(uDw,q*uDk.x*.055+.13).rgb,B=texture2D(uDw,q.yx*uDk.x*.21).rgb;
        float dirt=clamp((A.r*.6+B.g*.55-.42)*1.9,0.,1.),dust=smoothstep(-.1,.9,normalize(vCn).y)*smoothstep(.25,.75,B.r);
        if(uWr.w>0.){float s=texture2D(uDw,vec2((vCp.y+vCp.x)*.55,vCp.z*.035)).g;dirt=max(dirt*.7,smoothstep(.42,.75,s)*uWr.w*1.6);}
        diffuseColor.rgb*=1.+uWr.x*(.35-dirt);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.27,.19)*(.35+dot(diffuseColor.rgb,vec3(.8))),dust*uWr.y);
        roughnessFactor=clamp(roughnessFactor+uWr.z*(dirt-.3)+dust*uWr.y,.06,1.); }`);
    });
  }
  // a picture laid on from three sides, so a sculpted shape needs no unwrapping. size: meters for one repeat.
  // rest: the shape bends, so go by where each point was before (attributes rest and restN), or the pattern would swim
  const REST = '\n#ifndef REST_AT\n#define REST_AT\nattribute vec3 rest,restN;\n#endif\n';
  function wrap(m, tex, size, rest) {
    const u = { uWt: { value: tex }, uWs: { value: 1 / size } };
    return chain(m, 'wrap' + (rest ? 'R' : ''), s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = put(put(s.vertexShader, 'common', (rest ? REST : '') + 'varying vec3 vWp,vWn;'), 'begin_vertex', rest ? 'vWp=rest;vWn=restN;' : 'vWp=position;vWn=normal;');
      s.fragmentShader = put(put(s.fragmentShader, 'common', 'varying vec3 vWp,vWn;uniform sampler2D uWt;uniform float uWs;'), 'map_fragment', `{ vec3 w=pow(abs(normalize(vWn)),vec3(6.));w/=w.x+w.y+w.z;
        diffuseColor.rgb*=pow(texture2D(uWt,vWp.zy*uWs).rgb*w.x+texture2D(uWt,vWp.xz*uWs+.31).rgb*w.y+texture2D(uWt,vWp.xy*uWs+.57).rgb*w.z,vec3(2.2)); }`);
    });
  }
  // the large shadow map is light number 1. It gives no light of its own, it only takes the sun away.
  // three.js would still look up its shadow for every point, so lights without light are skipped
  T.ShaderChunk.lights_fragment_begin = T.ShaderChunk.lights_fragment_begin.replace('directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap', 'if ( directLight.color.r > 0. ) directLight.color *= all( bvec2( directLight.visible, receiveShadow ) ) ? getShadow( directionalShadowMap');
  const FIELD = `#if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 1
    if(receiveShadow){ vec3 q=vDirectionalShadowCoord[1].xyz/vDirectionalShadowCoord[1].w;
      if(all(greaterThan(q,vec3(.002)))&&all(lessThan(q,vec3(.998)))){
        vec2 z=directionalLightShadows[1].shadowMapSize,u=q.xy*z-.5,f=fract(u),b=(floor(u)+.5)/z,e=1./z;float d=q.z+directionalLightShadows[1].shadowBias;
        float f1=mix(mix(texture2DCompare(directionalShadowMap[1],b,d),texture2DCompare(directionalShadowMap[1],b+vec2(e.x,0.),d),f.x),mix(texture2DCompare(directionalShadowMap[1],b+vec2(0.,e.y),d),texture2DCompare(directionalShadowMap[1],b+e,d),f.x),f.y);
        reflectedLight.directDiffuse*=f1;reflectedLight.directSpecular*=f1; } }
    #endif`;
  const shade = m => chain(m, 'field', s => { s.fragmentShader = put(s.fragmentShader, 'lights_fragment_begin', FIELD) });
  function earth(m, k = 1, shine = 1) {
    const u = { uEt: { value: map('soil') }, uEk: { value: k }, uEs: { value: shine } };
    return shade(chain(m, 'earth', s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = put(put(s.vertexShader, 'common', 'varying vec3 vCw;'), 'begin_vertex', 'vCw=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = put(put(put(s.fragmentShader, 'common', 'varying vec3 vCw;uniform sampler2D uEt;uniform float uEk,uEs;'), 'lights_fragment_end', 'reflectedLight.directSpecular*=uEs;reflectedLight.indirectSpecular*=uEs;'), 'normal_fragment_maps', `{
        vec2 p=vCw.xz;float r=length(vCw-cameraPosition);
        // three sizes, each turned another way, so the pattern does not show
        vec4 k1=vec4(.8,.6,-.6,.8),k2=vec4(.39,-.92,.92,.39);
        vec4 a=texture2D(uEt,p/3.1),b=texture2D(uEt,vec2(dot(p,k1.xy),dot(p,k1.zw))/23.+.37),c=texture2D(uEt,vec2(dot(p,k2.xy),dot(p,k2.zw))/170.+.61);float n1=smoothstep(90.,8.,r),n2=smoothstep(1100.,60.,r);
        vec2 g=((a.xy-.5)*n1*.75+((b.x-.5)*k1.xy+(b.y-.5)*k1.zw)*n2*.55+((c.x-.5)*k2.xy+(c.y-.5)*k2.zw)*.7)*uEk;
        normal=normalize(normal+(viewMatrix*vec4(g.x,0.,g.y,0.)).xyz);
        diffuseColor.rgb*=mix(1.,.62+.76*a.z,n1*.8)*mix(1.,.72+.56*b.z,n2*.7)*(.80+.40*c.z);
        roughnessFactor=clamp(.99-.16*(b.a-.4)*n2,.86,1.); }`);
    }));
  }
  // leaves: gaps between them close up, a full crown from far away
  function leaf(o = {}) {
    const m = new T.MeshStandardMaterial({ vertexColors: true, roughness: .78, side: T.DoubleSide, ...o }); window.Film?.glow(m, { through: .04, wrap: .06 });
    return shade(chain(m, 'leaf', s => {
      s.uniforms.uLt = { value: map('leaf') };
      s.vertexShader = put(put(s.vertexShader, 'common', 'attribute float lf;varying vec4 vLf;varying vec3 vLn;'), 'begin_vertex', 'vLf=vec4(position,lf);vLn=normal;');
      s.fragmentShader = put(put(s.fragmentShader, 'common', 'varying vec4 vLf;varying vec3 vLn;uniform sampler2D uLt;'), 'alphatest_fragment', `if(vLf.w>.5){vec3 w=abs(vLn);vec2 q=w.x>max(w.y,w.z)?vLf.zy:w.y>w.z?vLf.xz:vLf.xy;float l=texture2D(uLt,q*.36).z;if(l<.34)discard;diffuseColor.rgb*=.42+l*1.05;}`);
    }));
  }

  // ---- shapes. join() makes one mesh out of many, so a whole tree is one draw call
  function join(parts) {
    const P = [], Q = [], C = [], L = [], I = [], v = V(), n = V(), nm = new T.Matrix3;
    for (const { g, m = new T.Matrix4, c, lf = 0 } of parts) {
      const b = P.length / 3, p = g.attributes.position, q = g.attributes.normal; nm.getNormalMatrix(m);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m); n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); P.push(v.x, v.y, v.z); Q.push(n.x, n.y, n.z); const k = typeof c === 'function' ? c(v, i, g) : c; C.push(k.r, k.g, k.b); L.push(lf) }
      if (g.index) for (let i = 0; i < g.index.count; i++) I.push(b + g.index.getX(i)); else for (let i = 0; i < p.count; i++) I.push(b + i);
    }
    const o = new T.BufferGeometry; for (const [k, a, s] of [['position', P, 3], ['normal', Q, 3], ['color', C, 3], ['lf', L, 1]]) o.setAttribute(k, new T.Float32BufferAttribute(a, s)); o.setIndex(I); return o;
  }
  // a box with rounded edges, so every edge catches a line of light
  function bevel(w, h, d, r = .03) {
    r = Math.min(r, w / 2.1, h / 2.1, d / 2.1); const g = new T.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal, L = (u, s) => { const k = Math.round((u + .5) * 5); return [-s / 2, -s / 2 + r * .3, -s / 2 + r, s / 2 - r, s / 2 - r * .3, s / 2][k] };
    for (let i = 0; i < p.count; i++) { const a = V(L(p.getX(i), w), L(p.getY(i), h), L(p.getZ(i), d)), c = V(cl(a.x, r - w / 2, w / 2 - r), cl(a.y, r - h / 2, h / 2 - r), cl(a.z, r - d / 2, d / 2 - r)), e = a.sub(c); e.normalize(); n.setXYZ(i, e.x, e.y, e.z); c.addScaledVector(e, r); p.setXYZ(i, c.x, c.y, c.z) }
    return g;
  }
  // a round bar or disc, a at the top and b at the bottom, with a chamfer round both ends
  function rod(a, b, h, s = 20) {
    const c = Math.min(a, b, h / 2) * .22, q = h / 2, P = [[0, -q], [b - c, -q], [b - c, -q], [b, c - q], [b, c - q], [a, q - c], [a, q - c], [a - c, q], [a - c, q], [0, q]]; return new T.LatheGeometry(P.map(([x, y]) => new T.Vector2(Math.max(0, x), y)), s);
  }
  const at = (x, y, z, sx = 1, sy = sx, sz = sx, e) => new T.Matrix4().compose(V(x, y, z), new T.Quaternion().setFromEuler(e || new T.Euler), V(sx, sy, sz));
  const limb = (a, b, r0, r1, s = 5) => { const d = b.clone().sub(a), g = new T.CylinderGeometry(r1, r0, d.length(), s, 1, true); return { g, m: new T.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new T.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1)) } };

  // about 7 m high: a trunk that forks, and a crown of uneven clumps, darker underneath
  function broadleaf(seed = 1) {
    const r = dice(seed * 7919 + 3), bark = lin(0x4d3f2e), parts = [], fork = V((r() - .5) * .5, 2.3, (r() - .5) * .5), f = noise(16, seed + 5), clumps = [[0, 5.3, 0, 1.75]];
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283 + r() * .8, d = 1.25 + r() * .75; clumps.push([Math.cos(a) * d, 3.5 + r() * 1.7, Math.sin(a) * d, 1.15 + r() * .55]) }
    parts.push({ ...limb(V(), fork, .30, .19, 6), c: bark }); for (const [x, y, z] of clumps.slice(0, 5)) parts.push({ ...limb(fork, V(x, y, z), .14, .04, 4), c: bark });
    const top = lin(0x6c7448), low = lin(0x2c3a1c), k = new T.Color;
    for (const [x, y, z, s] of clumps) {
      const g = new T.SphereGeometry(1, 10, 7), p = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getY(i), c = p.getZ(i), q = 1 + .42 * f(a * 1.7 + x + 8, c * 1.7 + b * 1.9 + z + 8); p.setXYZ(i, a * q, b * q * .82, c * q); n.setXYZ(i, a + x * .35, b + .25, c + z * .35) }
      parts.push({ g, m: at(x, y, z, s), lf: 1, c: v => k.copy(low).lerp(top, sm((v.y - 2.4) / 4.4) * (.55 + .45 * sm(Math.hypot(v.x, v.z) / 2.6 + .1))) });
    }
    return join(parts);
  }
  // about 9 m high: tiers of drooping branches with ragged tips
  function conifer(seed = 1) {
    const r = dice(seed * 6271 + 9), parts = [{ ...limb(V(), V(0, 8.6, 0), .24, .03, 6), c: lin(0x46382a) }], P = [], Q = [], I = [], tip = lin(0x5c7047), inn = lin(0x1a2616), k = new T.Color, n = V();
    for (let t = 0; t < 9; t++) {
      const y = 1.3 + t * .84, R = 2.15 * (1 - t / 9.6) ** .85, S = 11, b = P.length / 3, h = 1.25 - t * .05, a0 = r() * 6; P.push(0, y + h, 0); Q.push(0, 1, 0);
      for (let i = 0; i <= S * 2; i++) { const a = a0 + i / (S * 2) * 6.2832, q = R * (i % 2 ? .52 : .9 + r() * .25); P.push(Math.cos(a) * q, y - (i % 2 ? -.18 : .22 + r() * .2), Math.sin(a) * q); n.set(Math.cos(a), .75, Math.sin(a)).normalize(); Q.push(n.x, n.y, n.z) }
      for (let i = 0; i < S * 2; i++) I.push(b, b + i + 2, b + i + 1);
    }
    const g = new T.BufferGeometry; g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(Q, 3)); g.setIndex(I);
    parts.push({ g, lf: 1, c: v => k.copy(inn).lerp(tip, sm(Math.hypot(v.x, v.z) / (2.3 * (1 - v.y / 11)))) }); return join(parts);
  }
  // a weathered stone, about 1 m
  function rock(seed = 1) {
    const r = dice(seed * 3571 + 1), g = new T.SphereGeometry(.6, 11, 8), p = g.attributes.position, f = noise(16, seed), cuts = Array.from({ length: 7 }, () => [V(r() - .5, r() - .3, r() - .5).normalize(), .34 + r() * .18]), v = V(), k = new T.Color, a = lin(0x5d5850), b = lin(0x8b8474);
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const q = v.dot(n) - d; if (q > 0) v.addScaledVector(n, -q * .9) } v.multiplyScalar(1 + .16 * f(v.x * 4 + 8, v.y * 4 + v.z * 3 + 8)); p.setXYZ(i, v.x * 1.25, v.y * .8, v.z) }
    g.computeVertexNormals(); return join([{ g, c: q => k.copy(a).lerp(b, sm(q.y * 1.4 + .5)) }]);
  }
  // nine bent blades of grass
  function tuft(seed = 1) {
    const r = dice(seed * 877 + 5), P = [], Q = [], C = [], I = [], a0 = lin(0x3b4122), a1 = lin(0x8f8a52);
    for (let i = 0; i < 9; i++) { const a = r() * 6.283, q = r() * .16, x = Math.cos(a) * q, z = Math.sin(a) * q, d = r() * 6.283, h = .16 + r() * .22, w = .009 + r() * .008, l = .04 + r() * .12, dx = Math.cos(d), dz = Math.sin(d), b = P.length / 3; P.push(x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w, x + dx * l * .35 - dz * w * .7, h * .6, z + dz * l * .35 + dx * w * .7, x + dx * l * .35 + dz * w * .7, h * .6, z + dz * l * .35 - dx * w * .7, x + dx * l, h, z + dz * l); for (let j = 0; j < 5; j++) { Q.push(dx * .3, .95, dz * .3); const c = j < 2 ? a0 : a1; C.push(c.r, c.g, c.b) } I.push(b, b + 1, b + 2, b + 2, b + 1, b + 3, b + 2, b + 3, b + 4) }
    const g = new T.BufferGeometry; for (const [k, a] of [['position', P], ['normal', Q], ['color', C]]) g.setAttribute(k, new T.Float32BufferAttribute(a, 3)); g.setIndex(I); return g;
  }
  // u: {uGt: {value: seconds}, uGw: {value: Vector2 wind}}
  function grass(u) {
    return shade(chain(new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: T.DoubleSide }), 'grass', s => { Object.assign(s.uniforms, u); s.vertexShader = put(put(s.vertexShader, 'common', 'uniform float uGt;uniform vec2 uGw;'), 'begin_vertex', `
      #ifdef USE_INSTANCING
      { vec2 o=instanceMatrix[3].xz;float b=position.y*position.y*6.;transformed.xz+=(uGw*.05+vec2(sin(uGt*2.1+o.x*.7+o.y*.4),cos(uGt*1.7+o.y*.6))*.045*(.4+length(uGw)*.16))*b; }
      #endif`) }));
  }
  // many copies of one shape. place(i, random) gives [x, y, z, size, height factor, color]
  function many(geo, mat, n, place, seed = 11) {
    const im = new T.InstancedMesh(geo, mat, n), r = dice(seed), m = new T.Matrix4, q = new T.Quaternion, up = V(0, 1, 0), list = []; let c;
    for (let i = 0; i < n; i++) { const [x, y, z, k, h = 1, col] = place(i, r); q.setFromAxisAngle(up, r() * 6.283); m.compose(V(x, y, z), q, V(k, k * h, k)); im.setMatrixAt(i, m); if (col) im.setColorAt(i, (c ||= new T.Color).set(col).convertSRGBToLinear()); list.push([x, z, k]) }
    im.frustumCulled = false; im.userData.list = list; return im;
  }
  // a ring of hills on the horizon. Returns the shape only, height in meters
  function ridge(r = 4200, high = 420, seed = 3) {
    const S = 220, R = 7, P = [], I = [], f = noise(32, seed), g = noise(64, seed + 1), wrap = (h, a, k) => h(Math.cos(a) * k + 16, Math.sin(a) * k + 16);
    for (let j = 0; j <= R; j++) for (let i = 0; i <= S; i++) { const a = i / S * 6.28319, u = j / R, top = .45 + .75 * (wrap(f, a, 3.1) + .5) * .8 + .28 * wrap(g, a, 9) + .12 * wrap(g, a, 23), d = r + u * 900 + wrap(g, a + j, 6) * 160; P.push(Math.cos(a) * d, high * Math.max(0, top) * Math.sin(u * 1.5708) ** 1.2 * (1 + .12 * wrap(g, a * 1.0 + j * .37, 17)), Math.sin(a) * d) }
    for (let j = 0; j < R; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; I.push(a, a + 1, b, b, a + 1, b + 1) }
    const o = new T.BufferGeometry; o.setAttribute('position', new T.Float32BufferAttribute(P, 3)); o.setIndex(I); o.computeVertexNormals(); return o;
  }

  // skin over a row of closed rings
  function loft(rings, cap) {
    const n = rings[0].length, P = [], I = []; for (const r of rings) { for (const p of r) P.push(...p); P.push(...r[0]) }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + n + 1; I.push(a, b, a + 1, b, b + 1, a + 1) }
    if (cap) for (const [j, w] of [[0, 1], [rings.length - 1, 0]]) { const b = j * (n + 1); for (let i = 1; i < n - 1; i++) w ? I.push(b, b + i, b + i + 1) : I.push(b, b + i + 1, b + i) }
    const g = new T.BufferGeometry; g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); return g;
  }
  const foil = (n = 9) => { const o = []; for (let i = 0; i <= n; i++) { const x = (1 + Math.cos(i / n * Math.PI)) / 2; o.push([x, 1.45 * (.2969 * Math.sqrt(x) - .126 * x - .3516 * x * x + .2843 * x ** 3 - .1036 * x ** 4)]) } for (let i = n - 1; i > 0; i--) o.push([o[i][0], -o[i][1] * .7]); return o };
  // twin-engine transport, nose toward -z, about 24 m long, ramp open at the back
  function plane() {
    const G = new T.Group, F = foil(), body = lin(0x59605a), belly = lin(0x7a7f7c), glass = lin(0x07090c), k = new T.Color;
    const st = [[-12.1, -.35, .06, .06], [-11.7, -.33, .52, .50], [-10.9, -.22, .92, .92], [-9.6, -.05, 1.28, 1.36], [-8, 0, 1.46, 1.58], [-5, 0, 1.5, 1.62], [3.5, 0, 1.5, 1.62], [5.6, .14, 1.44, 1.46], [8, .62, 1.12, 1.06], [10.4, 1.08, .66, .66], [12.4, 1.38, .22, .30]];
    const rings = []; for (let i = 0; i <= 64; i++) { const z = -12.1 + 24.5 * i / 64; let j = 0; while (j < st.length - 2 && st[j + 1][0] < z) j++; const a = st[j], b = st[j + 1], u = sm((z - a[0]) / (b[0] - a[0])) * .5 + cl((z - a[0]) / (b[0] - a[0])) * .5, m = q => a[q] + (b[q] - a[q]) * u, r = []; for (let s = 0; s < 32; s++) { const t = s / 32 * 6.28319, c = Math.cos(t), n = Math.sin(t), e = 2 / 2.4; r.push([Math.sign(c) * Math.abs(c) ** e * m(2), m(1) + Math.sign(n) * Math.abs(n) ** e * m(3), z]) } rings.push(r) }
    const paint = detail(new T.MeshStandardMaterial({ vertexColors: true, metalness: .38, roughness: .46, side: T.DoubleSide }), 'panel'), skin = v => v.z > -10.75 && v.z < -9.7 && v.y > .32 && v.y < 1.02 ? glass : v.z > -7.5 && v.z < 5 && Math.abs(v.y - .45) < .16 && Math.abs(v.x) > 1 && Math.abs(v.z % 1.6) < .3 ? glass : k.copy(belly).lerp(body, sm(v.y * .8 + .7));
    const span = (secs, up) => loft(secs.map(([s, y, z, c, t]) => F.map(([x, h]) => up ? [h * c * t, y, z + x * c] : [s, y + h * c * t, z + x * c])), 1);
    const parts = [{ g: loft(rings, 1), c: skin }, { g: span([[-13, 1.95, -1.9, 1.55, .8], [-12.6, 1.94, -2.1, 1.75, 1], [-4.2, 1.72, -2.9, 2.9, 1.15], [0, 1.68, -2.9, 2.95, 1.15], [4.2, 1.72, -2.9, 2.9, 1.15], [12.6, 1.94, -2.1, 1.75, 1], [13, 1.95, -1.9, 1.55, .8]]), c: body },
      { g: span([[0, .9, 6.6, 5.4, .7], [0, 2.2, 8.3, 3.8, .8], [0, 5.9, 10.6, 2.1, .8], [0, 6.2, 11, 1.6, .5]], 1), c: body }, { g: span([[-5.1, 1.6, 10.9, 1.2, .8], [0, 1.45, 9.7, 2.4, .9], [5.1, 1.6, 10.9, 1.2, .8]]), c: body }];
    for (const s of [-1, 1]) { const r = [[-5.9, .30], [-5.6, .46], [-4.6, .62], [-3, .66], [-1.4, .56], [.4, .24]].map(([z, q]) => Array.from({ length: 16 }, (_, i) => { const t = i / 16 * 6.28319; return [s * 4.2 + Math.cos(t) * q * .92, 1.55 + Math.sin(t) * q * 1.08, z] })); parts.push({ g: loft(r, 1), c: body }) }
    const hull = new T.Mesh(join(parts), paint); G.add(hull);
    const dark = new T.MeshStandardMaterial({ color: lin(0x0b0b0c), roughness: .9, side: T.DoubleSide }), ramp = new T.Mesh(bevel(2, .1, 3.2, .04), paint), hold = new T.Mesh(new T.PlaneGeometry(2.1, 3), dark); ramp.geometry.setAttribute('color', new T.Float32BufferAttribute(new Float32Array(ramp.geometry.attributes.position.count * 3).fill(.12), 3)); ramp.position.set(0, -1.62, 6.6); ramp.rotation.x = .12; hold.position.set(0, -.92, 6.3); hold.rotation.x = 1.25; G.add(ramp, hold);
    // six blades each, and a faint disc where they blur
    const bl = join([0, 1, 2, 3, 4, 5].map(i => ({ g: loft([[.25, .16], [.9, .2], [1.7, .14], [1.95, .05]].map(([q, w]) => [[-w, q, -.03], [0, q, .02], [w, q, .03], [0, q, -.02]]), 1), m: new T.Matrix4().makeRotationZ(i * Math.PI / 3), c: lin(0x121212) }))), pm = new T.MeshStandardMaterial({ vertexColors: true, roughness: .5, side: T.DoubleSide, transparent: true, opacity: .5 }), dm = new T.MeshBasicMaterial({ color: 0xcbb9a8, transparent: true, opacity: .07, side: T.DoubleSide, depthWrite: false });
    G.userData.props = [-1, 1].map(s => { const p = new T.Group; p.add(new T.Mesh(bl, pm), new T.Mesh(new T.CircleGeometry(1.98, 32), dm)); p.position.set(s * 4.2, 1.55, -5.98); G.add(p); return p });
    G.userData.lamps = [[-13, 1.96, -1.4, 0xff2a1c], [13, 1.96, -1.4, 0x2cff7a], [0, 1.4, 12.5, 0xffffff]].map(([x, y, z, c]) => { const b = new T.Mesh(new T.SphereGeometry(.14, 8, 6), new T.MeshBasicMaterial({ color: c, toneMapped: false })); b.position.set(x, y, z); G.add(b); return b });
    G.userData.fly = t => { G.userData.props.forEach((p, i) => { p.rotation.z = t * 19 * (i ? 1 : -1) }); G.userData.lamps[2].visible = t % 1.2 < .12 || t % 1.2 > .28 && t % 1.2 < .36 };
    return G;
  }

  // plaster and brick house, tiled roof with eaves, 12 x 9 m
  function house() {
    const G = new T.Group, B = (w, h, d, x, y, z, m) => { const q = new T.Mesh(bevel(w, h, d, Math.min(.07, w * .3, h * .3, d * .3)), m); q.position.set(x, y, z); q.castShadow = q.receiveShadow = true; G.add(q); return q }, M = (c, o) => new T.MeshStandardMaterial({ color: lin(c), roughness: .9, ...o });
    const rep = (k, x, y) => { const t = map(k).clone(); t.needsUpdate = true; t.repeat.set(x, y); return t }, bump = (c, k, x, y, s) => { const t = rep(k, x, y); return shade(chain(new T.MeshStandardMaterial({ color: lin(c), roughness: .92, map: t, side: T.DoubleSide }), 'bump', q => { q.fragmentShader = q.fragmentShader.replace('#include <map_fragment>', 'vec4 bt=texture2D(map,vUv);diffuseColor.rgb*=.45+bt.z*.85;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{vec3 e1=dFdx(vViewPosition),e2=dFdy(vViewPosition);vec2 u1=dFdx(vUv),u2=dFdy(vUv);vec3 tx=normalize(e1*u2.y-e2*u1.y+vec3(1e-6)),ty=normalize(e2*u1.x-e1*u2.x+vec3(1e-6));normal=normalize(normal-(tx*(bt.x-.5)+ty*(bt.y-.5))*${s});}`) })) };
    const wall = shade(detail(M(0xa0947c), 'soil', { size: 2.6, depth: .35 })), stone = bump(0x8a5a44, 'brick', 6, .8, '1.4'), wood = M(0x5d4329, { roughness: .7 }), white = M(0xc4bdac, { roughness: .6 }), pane = new T.MeshStandardMaterial({ color: lin(0x5a4020), roughness: .12, metalness: .1, emissive: lin(0xffb45e), emissiveIntensity: .75 });
    B(12, 5.2, 9, 0, 3.4, 0, wall); B(12.3, .9, 9.3, 0, .45, 0, stone);
    // roof: two slopes that stand out over the walls, and the walls closed up to the ridge
    const rf = bump(0x642b1e, 'tile', 5, 2.4, '2.'), L = Math.hypot(5.5, 3.5); for (const s of [1, -1]) { const q = new T.Mesh(new T.PlaneGeometry(13.6, L), rf); q.rotation.set(s * -(Math.PI / 2 - Math.atan2(3.5, 5.5)), 0, 0); if (s < 0) { q.rotation.set(Math.PI / 2 - Math.atan2(3.5, 5.5), Math.PI, 0, 'YXZ'); q.rotation.set(-(Math.PI / 2 - Math.atan2(3.5, 5.5)), Math.PI, 0, 'YXZ') } q.position.set(0, 7.55, s * 2.7); q.castShadow = q.receiveShadow = true; G.add(q) }
    for (const s of [1, -1]) { const g = new T.BufferGeometry; g.setAttribute('position', new T.Float32BufferAttribute([s * 6, 6, -4.5, s * 6, 6, 4.5, s * 6, 8.9, 0], 3)); g.setAttribute('normal', new T.Float32BufferAttribute([s, 0, 0, s, 0, 0, s, 0, 0], 3)); const q = new T.Mesh(g, shade(detail(M(0xa0947c, { side: T.DoubleSide }), 'soil', { size: 2.6, depth: .35 }))); q.castShadow = true; G.add(q) }
    B(13.7, .16, .22, 0, 9.28, 0, wood); B(.9, 2.6, .9, 3.4, 9, -1.6, stone); B(1.1, .14, 1.1, 3.4, 10.35, -1.6, white);
    for (const s of [1, -1]) for (const x of [-3.9, 0, 3.9]) { const z = s * 4.5; if (!x && s > 0) { B(1.5, 2.7, .14, 0, 1.45, z + .04, white); B(1.24, 2.44, .1, 0, 1.36, z + .1, wood); B(2.4, .12, 1, 0, 3, z + .5, wood); B(1.9, .18, .9, 0, .09, z + .5, stone); continue } B(1.76, 1.76, .12, x, 3.5, z + s * .03, white); B(1.5, 1.5, .08, x, 3.5, z + s * .07, pane); B(.07, 1.5, .1, x, 3.5, z + s * .09, white); B(1.5, .07, .1, x, 3.5, z + s * .09, white); B(1.96, .1, .3, x, 2.58, z + s * .14, white) }
    return fuse(G);
  }
  // put all parts of one material into one mesh, so the graphics chip gets few orders
  function fuse(G) {
    const by = new Map, v = V(); G.updateMatrixWorld(true);
    for (const o of G.children) { if (!by.has(o.material)) by.set(o.material, [[], [], [], []]); const [P, Q, U, I] = by.get(o.material), g = o.geometry, p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, b = P.length / 3, nm = new T.Matrix3().getNormalMatrix(o.matrix);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); Q.push(v.x, v.y, v.z); U.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0) }
      for (let i = 0; i < (g.index ? g.index.count : p.count); i++) I.push(b + (g.index ? g.index.getX(i) : i)) }
    const H = new T.Group; for (const [m, [P, Q, U, I]] of by) { const g = new T.BufferGeometry; for (const [k, a, s] of [['position', P, 3], ['normal', Q, 3], ['uv', U, 2]]) g.setAttribute(k, new T.Float32BufferAttribute(a, s)); g.setIndex(I); const o = new T.Mesh(g, m); o.castShadow = o.receiveShadow = true; H.add(o) }
    return H;
  }

  // ---- one large shadow map for trees, stones and houses. They stand still, so it is worked out only when the sun moves
  function field(R, S, C, { size = 700, map: px = 2048 } = {}) {
    const L = new T.DirectionalLight(0x000000, 0), q = L.shadow, base = new T.Matrix4, mv = new T.Matrix4, tiny = new T.WebGLRenderTarget(4, 4), D = size * 1.6; L.castShadow = true; q.mapSize.set(px, px); q.bias = -.0012; q.normalBias = size / px * 1.6; q.radius = 1.4; q.autoUpdate = false;
    Object.assign(q.camera, { left: -size, right: size, top: size, bottom: -size, near: 10, far: D * 2.2 }); q.camera.updateProjectionMatrix(); S.add(L, L.target);
    return { L, casters: [],
      bake(dir, c = V()) {
        L.target.position.copy(c); L.position.copy(c).addScaledVector(dir, D); const off = [], keep = [];
        S.traverse(o => { if (o.castShadow && !o.isLight) { off.push(o); o.castShadow = false } if (o.isLight && o !== L && o.castShadow) { keep.push([o, o.shadow.autoUpdate]); o.shadow.autoUpdate = false } });
        for (const o of this.casters) o.castShadow = true; q.needsUpdate = true; const was = R.getRenderTarget(); R.setRenderTarget(tiny); R.render(S, C); R.setRenderTarget(was);
        for (const o of this.casters) o.castShadow = false; for (const o of off) o.castShadow = true; for (const [o, a] of keep) o.shadow.autoUpdate = a; base.copy(q.matrix);
      },
      // the ground moved up or down by dy since the map was made: move the map with it
      shift(dy) { q.matrix.copy(base).multiply(mv.makeTranslation(0, -dy, 0)) }
    };
  }

  return { alive, wing, still, joints, reach, legs, map, bevel, rod, detail, wrap, earth, shade, leaf, grass, broadleaf, conifer, rock, tuft, many, ridge, plane, house, field, loft, join, noise, dice };
})();
