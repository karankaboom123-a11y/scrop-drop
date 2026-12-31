// Live scene behind the main menu. Scrolling the menu brings the jumper down:
// 0 exit height with the stick, 1 the route from above, 2 close to the harness, 3 below the clouds over the landing area.
// new Menu3D(canvas).load(progress), then .go(0..3, now) from the scroll position and .run(true|false)
class Menu3D {
  constructor(cv) {
    const T = window.THREE;
    Object.assign(this, { cv, on: false, t: 0, last: 0, steer: 0, want: 0, kick: 0, slow: 16, n: 0, up: 0, J: [], s: 0, to: 0 });
    const R = this.R = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
    R.outputEncoding = T.sRGBEncoding; R.toneMapping = T.ACESFilmicToneMapping; R.toneMappingExposure = 1.0;
    R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
    this.film = window.Film?.on(R);
    this.S = new T.Scene(); this.C = new T.PerspectiveCamera(38, 1, .1, 9000);
    this.pos = new T.Vector3(); this.tgt = new T.Vector3();
    // one row per stop: camera, what it looks at, lens, scene height in meters
    this.stops = [
      { p: [-47, 21, 80], l: [3, 10, 20], f: 40, h: 900 },
      { p: [-13, 43, 11], l: [1, 0, -3], f: 36, h: 760 },
      { p: [-2.5, .9, -3.5], l: [0, -.15, .1], f: 37, h: 655 },
      { p: [-3.4, 9.5, 24], l: [.5, -1.5, -24], f: 46, h: 84 }
    ];
    this.DECK = 560;
    this.sky(); this.deck(); this.lights(); this.carrier();
  }

  // colors of the sky, shared by the dome, the cloud deck, the ground haze and the reflections
  static SKY = `
    const vec3 SUN = vec3(.4200, .0450, -.9064);
    vec3 skyc(vec3 n) {
      float h = max(n.y, 0.), a = max(dot(normalize(vec3(n.x, 0., n.z)), normalize(vec3(SUN.x, 0., SUN.z))), 0.);
      vec3 c = mix(vec3(.052, .018, .030), vec3(.0035, .0035, .009), smoothstep(0., .42, h));
      c = mix(c, vec3(.080, .016, .026), exp(-h * 8.) * (.12 + .88 * a * a));
      c += vec3(.86, .27, .10) * exp(-h * 27.) * pow(a, 9.) * .38;
      return c;
    }`;

  sky() {
    const T = window.THREE;
    const m = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: Menu3D.SKY + 'varying vec3 d;void main(){vec3 n=normalize(d),c=skyc(n);c+=vec3(1.,.55,.28)*(smoothstep(.99985,.99993,dot(n,SUN))*.9+pow(max(dot(n,SUN),0.),2600.)*.45);gl_FragColor=vec4(pow(c,vec3(.62)),1.);}' });
    this.dome = new T.Mesh(new T.SphereGeometry(6000, 32, 20), m); this.dome.renderOrder = -3; this.S.add(this.dome);
    // stars, thinning out toward the glow
    let s = 5; const rn = () => (s = s * 16807 % 2147483647) / 2147483647, p = [], c = [];
    for (let i = 0; i < 900; i++) { const a = rn() * 6.283, h = .12 + .88 * rn(), r = Math.sqrt(1 - h * h); p.push(Math.cos(a) * r * 5000, h * 5000, Math.sin(a) * r * 5000); const b = (.25 + .75 * rn() ** 3) * Math.min(1, h * 1.8); c.push(b, b * .95, b * .9) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    this.stars = new T.Points(g, new T.PointsMaterial({ size: 2.4, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false })); this.stars.renderOrder = -2; this.S.add(this.stars);
    const e = new T.Scene(), em = m.clone(); em.fragmentShader = Menu3D.SKY + 'varying vec3 d;void main(){vec3 n=normalize(d);vec3 c=skyc(n)*2.2;if(n.y<0.)c=mix(c,vec3(.10,.06,.075),min(1.,-n.y*5.));gl_FragColor=vec4(c,1.);\n#include <encodings_fragment>\n}';
    e.add(new T.Mesh(new T.SphereGeometry(100, 24, 16), em)); this.S.environment = new T.PMREMGenerator(this.R).fromScene(e, .02, 1, 200).texture;
  }

  // the cloud deck is one flat plane. The shader walks along the line of sight through a height map of cloud
  // heaps, so they stand up, hide each other and take light on the sun side. Seen from below it is a dark ceiling
  deck() {
    const T = window.THREE;
    this.dm = new T.ShaderMaterial({ side: T.DoubleSide, depthWrite: false, uniforms: { o: { value: new T.Vector2() }, m: { value: Craft.map('cloud') } },
      vertexShader: 'varying vec3 w;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: Menu3D.SKY + `varying vec3 w;uniform vec2 o;uniform sampler2D m;
        vec2 gx,gy;
        #if __VERSION__ >= 300
        #define TX(q,k) textureGrad(m,(q)*k,gx*k,gy*k)
        #else
        #define TX(q,k) texture2D(m,(q)*k)
        #endif
        float H(vec2 p){p+=o*190.;float a=TX(p,.00062).r,b=TX(p.yx*vec2(1.,-1.),.0013).g,c=TX(p,.0037).g;return clamp((a*.66+b*.31+c*.045-.40)*1.75,0.,1.);}
        void main(){ gx=dFdx(w.xz);gy=dFdy(w.xz);
          vec3 v=w-cameraPosition,dir=normalize(v);float far=smoothstep(300.,2900.,length(v)),n,dn;
          vec3 c;
          if(v.y<0.){
            // from the top of the heaps down to the flat deck
            float up=62.,cot=min(length(dir.xz)/max(-dir.y,.02),4.);vec2 fw=normalize(dir.xz+1e-5),p=w.xz-fw*cot*up;float y=1.,h=H(p),h0=h,y0=1.;
            for(int i=0;i<11;i++){if(h>=y)break;h0=h;y0=y;y-=1./11.;p+=fw*cot*up/11.;h=H(p);}
            vec2 st=fw*cot*up/11.;float a0=0.,a1=1.,g0=max(y0-h0,1e-4),g1=max(h-y,1e-4);p-=st;
            for(int i=0;i<3;i++){float a=mix(a0,a1,clamp(g0/(g0+g1),.15,.85)),g=H(p+st*a)-mix(y0,y,a);if(g>=0.){a1=a;g1=g+1e-5;}else{a0=a;g0=-g;}}p+=st*mix(a0,a1,g0/(g0+g1));n=H(p);
            vec2 s=normalize(SUN.xz);float d1=n-H(p+s*38.),d2=n-H(p+s*120.),fine=TX(p,.0091).g;
            float lit=clamp(.30+d1*1.9+d2*.9+(fine-.5)*.42,0.,1.)*smoothstep(.02,.45,n);dn=smoothstep(.05,.34,n);
            c=mix(vec3(.016,.011,.021),vec3(.17,.070,.078),lit);c+=vec3(.90,.33,.15)*pow(lit,2.6)*.27;
            float a=max(dot(dir,SUN),0.);c+=vec3(.9,.36,.18)*pow(a,14.)*n*.22;                       // sun through the thin edges
            c=mix(vec3(.007,.006,.010),c,dn);
          }else{ n=H(w.xz);dn=smoothstep(.05,.45,n); c=mix(vec3(.070,.030,.040),vec3(.020,.013,.022),dn)+vec3(.30,.09,.05)*(1.-dn)*far; }
          c=mix(c,skyc(normalize(vec3(dir.x,max(dir.y,0.),dir.z))),far);
          gl_FragColor=vec4(pow(c,vec3(.62)),1.);
        }` });
    this.dk = new T.Mesh(new T.PlaneGeometry(9000, 9000), this.dm); this.dk.rotation.x = -Math.PI / 2; this.dk.renderOrder = -1; this.S.add(this.dk);
  }

  lights() {
    const T = window.THREE, key = new T.DirectionalLight(0xff9a62, 2.5), fill = new T.DirectionalLight(0x9db4e6, 1.15), back = new T.DirectionalLight(0xffc9a0, .5);
    key.position.set(42, 13, -90); fill.position.set(-40, 46, 10); back.position.set(-30, 12, -50); this.S.add(key, key.target, fill, back, new T.HemisphereLight(0x5a4a66, 0x2a1518, .75));
    // the sun casts the shadow of canopy, risers and rucksack on the jumper. The box fits the lead jumper only
    const q = key.shadow, c = q.camera; this.key = key; key.castShadow = true; q.mapSize.set(1024, 1024); q.bias = -.0006; q.normalBias = .02; q.radius = 1.6;
    Object.assign(c, { left: -5.5, right: 5.5, top: 6.5, bottom: -4.5, near: 60, far: 140 }); c.updateProjectionMatrix();
    this.field = Craft.field(this.R, this.S, this.C, { size: 460, map: innerWidth < 760 ? 1024 : 2048 }); // for the forest, see ground()
  }

  // the aircraft that dropped the stick, on its way out
  carrier() {
    this.ac = Craft.plane(); this.ac.rotation.order = 'YXZ'; this.ac.scale.setScalar(1.15); this.S.add(this.ac);
  }

  async load(prog) {
    const T = window.THREE, A = 'class/a/', L = new T.TextureLoader(), tx = (f, rep) => new Promise((y, n) => L.load(A + f, t => { if (rep) t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 4; y(t) }, undefined, n));
    const bin = async (f, size, k) => {
      const r = await fetch(A + f); if (!r.ok) throw Error(f);
      let s = '';
      if (r.body?.getReader) { const rd = r.body.getReader(), d = new TextDecoder(); let got = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; got += value.length; s += d.decode(value, { stream: true }); if (k) prog?.(Math.min(1, got / size)) } } else s = await r.text();
      const b = atob(JSON.parse(s)), o = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i); return o.buffer
    };
    const [far, t0, t1, t2, t3, t5, c0, c3] = await Promise.all([bin('ra1-far.json', 376634, 1), tx('t0.jpg', 1), tx('t1.jpg', 1), tx('t2.jpg', 1), tx('t3.jpg', 1), tx('t5.jpg', 1), tx('cl0.png'), tx('cl3.png')]);
    this.tex = { 0: t0, 1: t1, 2: t2, 3: t3, 5: t5 }; const M = this.parse(far); this.worn = [M.g];
    const dress = this.dress = () => window.Colors?.dress(t0, this.worn); dress(); window.Colors?.watch(() => { dress(); this.still() });      // the colors picked in RA-1 in 3D
    // the stick: lead in front and lowest, the others behind and a little above, as taught in the class
    for (let i = 0; i < 5; i++) this.J.push(this.jumper(M, i));
    this.puffs([c0, c3]); this.trail(); prog?.(1);
    // the ground and the detailed jumper follow once the menu is already on screen
    this.more = () => { this.more = null; Promise.all([tx('land.jpg'), tx('near.jpg')]).then(([a, b]) => { this.ground(a, b); this.still() }).catch(() => {}); bin('ra1.json').then(b => { const M = this.parse(b); this.worn.push(M.g); this.dress(); Craft.joints(M.g); const j = this.jumper(M, 0); j.rig = 1; this.net = Craft.wing(this.R, M.g.filter(q => q.tag === 'cl').map(q => q.G), this.lv); this.nm = new window.THREE.Matrix4(); this.S.remove(this.J[0].g); this.J[0] = j; this.still(); this.warm(j.g) }).catch(() => {}) }
  }

  // same file format as class/world.js
  parse(buf) {
    const T = window.THREE, n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), o = 4 + n;
    const f3 = (k, q) => { const a = new Int16Array(buf, o + k, q * 3), r = new Float32Array(q * 3); for (let i = 0; i < r.length; i++) r[i] = a[i] / 3000; return new T.BufferAttribute(r, 3) };
    const g = H.g.map(e => {
      const G = new T.BufferGeometry(); G.setAttribute('position', f3(e.p, e.n));
      const c = new Uint8Array(buf, o + e.c, e.n * 3), cc = new Float32Array(e.n * 3); for (let i = 0; i < cc.length; i++) cc[i] = (c[i] / 255) ** 2; G.setAttribute('color', new T.BufferAttribute(cc, 3));
      if (e.uv !== undefined) { const u = new Int16Array(buf, o + e.uv, e.n * 2), q = new Float32Array(e.n * 2); for (let i = 0; i < q.length; i++) q[i] = u[i] / 1000; G.setAttribute('uv', new T.BufferAttribute(q, 2)) }
      G.setIndex(new T.BufferAttribute(e.wide ? new Uint32Array(buf, o + e.i, e.t * 3) : new Uint16Array(buf, o + e.i, e.t * 3), 1)); G.computeVertexNormals();
      if (e.l !== undefined) { G.morphAttributes.position = [f3(e.l, e.n), f3(e.r, e.n)]; G.morphTargetsRelative = true }
      if (e.rg !== undefined) { const u = new Uint8Array(buf, o + e.rg, e.n * 3); G.setAttribute('aRig', new T.BufferAttribute(Float32Array.from(u, (v, i) => i % 3 ? v / 255 : v / 45), 3)) }
      const cl = e.tag === 'cl', m = new T.MeshStandardMaterial({ vertexColors: true, map: e.tex >= 0 && !e.tri ? this.tex[e.tex] : null, roughness: e.metal ? .34 : cl ? .62 : .82, metalness: e.metal ? .75 : 0, side: cl ? T.DoubleSide : T.FrontSide, morphTargets: e.l !== undefined });
      Craft.alive(m, this.lv ||= Craft.still());                                        // ripples, pilot chute and legs, set in frame()
      if (e.tri) Craft.wrap(m, this.tex[e.tex], .52);
      if (cl) { m.emissive = new T.Color(.10, .035, .02); m.emissiveIntensity = .22 }
      if (!e.metal) window.Film?.glow(m, cl ? { through: .26, wrap: .12 } : { through: 0, wrap: .10 }); // low sun through the fabric
      Craft.detail(m, e.metal ? 'metal' : cl ? 'cloth' : 'cordura');
      return { G, m, tag: e.tag }
    });
    const l = H.lines.map(e => { const G = new T.BufferGeometry(); G.setAttribute('position', f3(e.p, e.n)); G.morphAttributes.position = [f3(e.l, e.n), f3(e.r, e.n)]; G.morphTargetsRelative = true; return G });
    return { g, l }
  }

  jumper(M, i) {
    const T = window.THREE, g = new T.Group(), b = new T.Group(), mo = []; b.rotation.order = 'YXZ'; g.add(b);
    for (const q of M.g) { const m = new T.Mesh(q.G, q.m); m.frustumCulled = false; m.castShadow = m.receiveShadow = !i; b.add(m); if (q.G.morphAttributes.position) mo.push(m) }
    const lm = new T.LineBasicMaterial({ color: 0xb8a48e, morphTargets: true, transparent: true, opacity: .6 }); Craft.alive(lm, this.lv ||= Craft.still()); for (const G of M.l) { const m = new T.LineSegments(G, lm); m.frustumCulled = false; b.add(m); mo.push(m) }
    this.S.add(g); return { g, b, mo, i }
  }

  puffs(t) {
    const T = window.THREE; this.pf = []; let s = 9; const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (let i = 0; i < 9; i++) { const m = new T.Sprite(new T.SpriteMaterial({ map: t[i % 2], transparent: true, depthWrite: false, opacity: .2, color: i % 3 ? 0x8a4638 : 0xb5654a })), k = 60 + rn() * 90; m.scale.set(k, k * .5, 1); m.position.set((rn() < .5 ? -1 : 1) * (45 + rn() * 150), -38 - rn() * 42, -420 + rn() * 620); this.S.add(m); this.pf.push(m) }
  }

  // the recorded route: points left behind and above the jumper
  trail() {
    const T = window.THREE, p = []; for (let i = 0; i < 150; i++) { const k = i * .62; p.push(Math.sin(k * .055) * k * .16, k * .30 + .4, k + 1.5) }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.tr = new T.Points(g, new T.PointsMaterial({ color: 0xe6c48f, size: .5, transparent: true, opacity: 0, depthWrite: false })); this.S.add(this.tr)
  }

  // landing area at dusk, using the class textures. Distance fades into the same sky
  ground(land, near) {
    const T = window.THREE, G = this.gr = new T.Group(), cover = window.Film?.NOISE || 'float cover(vec2 p){return 0.;}';
    // everything on the ground fades into the same sky with distance. ends() adds that to a material, after the tone curve
    const ends = (m, extra = '', key = '') => {
      const was = m.onBeforeCompile, k0 = m.customProgramCacheKey;
      m.onBeforeCompile = function (s, r) {
        was?.call(this, s, r);
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHz;').replace('#include <fog_vertex>', '#ifdef USE_INSTANCING\nvHz=(modelMatrix*instanceMatrix*vec4(transformed,1.)).xyz;\n#else\nvHz=(modelMatrix*vec4(transformed,1.)).xyz;\n#endif');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHz;' + Menu3D.SKY + (extra ? cover : '')).replace('#include <alphatest_fragment>', '#include <alphatest_fragment>\n' + extra)
          .replace('#include <encodings_fragment>', '#include <encodings_fragment>\n{vec3 v=vHz-cameraPosition;float far=1.-exp(-pow(length(v)/2700.,1.6));gl_FragColor.rgb=mix(gl_FragColor.rgb,pow(skyc(normalize(vec3(v.x,0.,v.z))),vec3(.62)),far);}');
      };
      m.customProgramCacheKey = function () { return 'ends' + key + was + k0.call(this) }; return m;
    };
    this.hz = { value: new T.Vector2() };
    const mat = (map, soft) => {
      const m = new T.MeshStandardMaterial({ map, transparent: !!soft, depthWrite: !soft, color: 0xffffff, roughness: 1, envMapIntensity: .55 });
      // snow in patches, a low sun that rakes over the ground, and the soft edge of the near plane
      return ends(Craft.earth(m, .6), `diffuseColor.rgb*=vec3(.46,.36,.38);{vec2 sp=vHz.xz+vec2(140.,60.);float sn=smoothstep(.33,.47,fn(sp*.011)*.5+fn(sp*.034+7.)*.3+texture2D(uEt,sp*.021).a*.2);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.105,.098,.150),sn*.94);}${soft ? 'diffuseColor.a*=smoothstep(.5,.34,length(vUv-.5));' : ''}`, soft ? 1 : 0);
    };
    const a = new T.Mesh(new T.RingGeometry(640, 6000, 64, 1), mat(land)), /* a ring: the near ground covers the middle */ b = new T.Mesh(new T.PlaneGeometry(2000, 2000), mat(near, 1)); for (const m of [a, b]) { m.rotation.x = -Math.PI / 2; m.receiveShadow = true; G.add(m) } b.position.y = .4; b.renderOrder = 1; a.position.y = -.6;
    const hills = new T.Mesh(Craft.ridge(3300, 520, 7), ends(new T.MeshStandardMaterial({ color: 0x1c1512, roughness: 1, envMapIntensity: .5 }))); hills.position.y = -40; hills.frustumCulled = false; G.add(hills);
    // target panels and circle, as in the class
    const O = new T.MeshBasicMaterial({ color: 0xff6a2a }), t = new T.Group(); for (const [x, z] of [[9, 1.6], [1.6, 9]]) { const q = new T.Mesh(new T.PlaneGeometry(x, z), O); q.rotation.x = -Math.PI / 2; t.add(q) }
    const r = new T.Mesh(new T.RingGeometry(23, 24.4, 64), new T.MeshBasicMaterial({ color: 0xf4ede3, transparent: true, opacity: .8 })); r.rotation.x = -Math.PI / 2; t.add(r); for (const q of t.children) q.renderOrder = 2; t.position.y = 1; t.scale.setScalar(1.9); G.add(t);
    // forest round the field: firs with snow on them, some bare-looking broad trees, stones. All take part in the large shadow map
    let s = 11; const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    const leaf = () => ends(Craft.leaf({ envMapIntensity: .55, color: 0x9a9a92 })), snowy = Craft.leaf({ envMapIntensity: .55, color: 0x70766a });
    if (window.Film) Film.lay(snowy, { value: .5 }, 1); ends(snowy, '', 's');
    const spot = (r0, r1) => (i, r) => { const an = r() * 6.283, d = r0 + 45 * Math.sin(an * 3) ** 2 + r() ** 2 * r1; return [Math.cos(an) * d, 0, Math.sin(an) * d, .75 + r() * .95, .85 + r() * .4] };
    const wood = [Craft.many(Craft.conifer(2), snowy, 230, spot(92, 430), 11), Craft.many(Craft.conifer(5), snowy, 130, spot(100, 520), 23), Craft.many(Craft.broadleaf(3), leaf(), 60, spot(98, 380), 31)];
    const stones = Craft.many(Craft.rock(4), ends(Craft.shade(Craft.detail(new T.MeshStandardMaterial({ vertexColors: true, roughness: .92, envMapIntensity: .6 }), 'soil', { size: .8 }))), 70, (i, r) => { const an = r() * 6.283, d = 40 + r() * 200; return [Math.cos(an) * d, .1, Math.sin(an) * d, .8 + r() ** 3 * 4, .7] }, 41);
    for (const m of [...wood, stones]) { m.receiveShadow = true; m.userData.deep = false; G.add(m) }
    this.field.casters = [...wood, stones];
    // snow banks across the light: the low sun behind them shines through the thin tops
    if (window.Film) {
      const at = []; for (let i = 0; i < 20; i++) { const row = i % 5, x = (rn() - .5) * 460, z = 150 - row * 62 + rn() * 30; if (Math.hypot(x, z) > 62) at.push([x, z, (rn() - .5) * .5 + .12, 60 + rn() * 80, 3.5 + rn() * 3.5]) }
      G.add(Film.snow(T, { at, y: -.8, sun: new T.Vector3(.42, .11, -.9064).normalize(), sunC: [.84, .45, .35], skyC: [.125, .135, .245], hazeC: [.080, .022, .030], haze: 2600, tail: 'gl_FragColor.rgb=pow(gl_FragColor.rgb,vec3(.62));' }))
    }
    // the shadows are worked out once, with the ground at height 0. After that the map only moves with the ground
    G.position.set(10, 0, -285); G.updateMatrixWorld(true); this.S.add(G);
    this.field.bake(this.key.position.clone().normalize(), new T.Vector3(10, 0, -225)); G.position.y = -900; G.visible = false; this.warm(G)
  }

  // Prepare the shaders of things that are not on screen yet, one at a time between frames.
  // Otherwise the graphics chip does it all at once when they first appear, and the picture hangs
  warm(root) {
    const seen = new Set, q = this.wq ??= []; root.traverse(o => { if (o.material && !seen.has(o.material)) { seen.add(o.material); q.push(o) } });
    if (this.wt) return;
    const next = () => {
      const o = q.shift(); if (!o) { this.wt = 0; return }
      try { const one = Object.create(this.S); one.traverse = f => f(o); this.R.compile(one, this.C) } catch (e) { q.length = 0 }
      this.last = 0; this.wt = setTimeout(next, 60);                       // these frames say nothing about the speed of the device
    };
    this.wt = setTimeout(next, 60);
  }

  go(s, now) { this.to = Math.max(0, Math.min(3, s)); if (now || UI.still) this.s = this.to; if (this.to > .15) this.more?.(); this.still() }
  still() { if (this.on && UI.still) this.frame(0) }
  aim(x) { this.want = Math.max(-1, Math.min(1, x)) }
  dive() { if (!UI.still) this.kick = 1 }
  // 0 outside cloud, 1 in the middle of the deck. The page fades a veil with it
  get cloud() { const k = Math.min(1, Math.abs(this.h + this.pos.y - this.DECK) / 75); return 1 - k * k * (3 - 2 * k) }
  run(v) { if (this.on === v) return; this.on = v; if (!v) return; this.last = 0; if (UI.still) this.frame(0); else requestAnimationFrame(this.loop ??= t => this.tick(t)) }
  tick(t) {
    if (!this.on) return; requestAnimationFrame(this.loop); if (document.hidden) { this.last = 0; return }
    const raw = this.last ? t - this.last : 16; this.last = t; if (raw < 3000) { this.slow = this.slow * .96 + Math.min(raw, 120) * .04; if (++this.n > 80 && this.slow > [30, 34, 40][this.low || 0] && !(this.low > 2)) this.lower() }
    if (++this.up === 60) this.more?.(); this.frame(Math.min(.05, raw / 1000))
  }

  // too slow for this device: first fewer pixels, then no bounced light, blur and bloom, then the shadow on the jumper moves only every fourth frame
  lower() { this.low = (this.low || 0) + 1; this.w = 0; this.n = 0; this.slow = 25; if (this.low > 2) this.R.shadowMap.autoUpdate = false }

  frame(dt) {
    const c = this.cv, w = c.clientWidth, h = c.clientHeight; if (!w || !h) return; this.t += dt; const t = this.t, mix = (a, b, k) => a + (b - a) * k;
    if (w !== this.w || h !== this.vh) { this.w = w; this.vh = h; this.R.setPixelRatio(this.low ? Math.min(devicePixelRatio || 1, [1, 1, .85, .7][this.low]) : Math.min(devicePixelRatio || 1, w < 760 ? 1.6 : 1.4)); this.R.setSize(w, h, false); this.C.aspect = w / h; const tall = w < h; this.C.setViewOffset(w, h, tall ? 0 : -w * .15, tall ? h * .19 : 0, w, h); this.wide = tall ? 1.34 : 1 }
    // scroll position, eased, then the camera between the two nearest stops
    this.s += (this.to - this.s) * (UI.still ? 1 : 1 - Math.exp(-dt * 6.5)); const s = this.s, i0 = Math.min(2, Math.floor(s)), q = s - i0, k = q * q * (3 - 2 * q), A = this.stops[i0], B = this.stops[i0 + 1];
    const bow = Math.sin(q * Math.PI) * [7, 9, 5][i0]; // swing out between stops, so the camera never cuts through the canopy
    this.pos.set(mix(A.p[0], B.p[0], k) - bow, mix(A.p[1], B.p[1], k), mix(A.p[2], B.p[2], k)); this.tgt.set(mix(A.l[0], B.l[0], k), mix(A.l[1], B.l[1], k), mix(A.l[2], B.l[2], k)); const fov = mix(A.f, B.f, k); this.h = mix(A.h, B.h, k);
    this.steer += (this.want - this.steer) * (1 - Math.exp(-dt * 1.8)); this.kick *= Math.exp(-dt * 3);
    const away = Math.max(0, s - .35) ** 2;
    if (this.lv) { const o = UI.still ? 0 : 1; this.lv.uLive.value.set(t % 1000, .018 * o, (.03 + Math.sin(t * .9) * .05) * o, (Math.sin(t * .62 - .7) * .06 - this.steer * .08) * o); this.lv.uBody.value.w = Math.sin(t * 1.9) * o }
    for (const { g, b, mo, i, rig } of this.J) {
      const p = t * .62 + i * 1.3, lag = this.steer * (1 - i * .16), sway = Math.sin(p) * .045;
      g.visible = !i || s < 1.6; if (!g.visible) continue;
      g.position.set(Math.sin(p * .8) * .35 * (i ? 1 : .4) - lag * i * .5 + (i % 2 ? 1 : -1) * i * away * 26, i ? i * 6.2 + Math.sin(p * 1.1) * .4 + away * i * 40 : Math.sin(p * 1.1) * .12, i * 14.5 + away * i * 60);
      b.rotation.set(lag * .34 + sway, Math.PI / 2 - lag * .22, Math.sin(p * .7) * .03);     // lag above 0 pulls the right toggle: lean and turn right
      b.position.set(0, -2.3, 0).applyEuler(b.rotation); b.position.y += 2.3;                // swing round a point above the shoulders
      const l = Math.max(0, .07 - lag * .5 + Math.sin(p) * .04), r = Math.max(0, .07 + lag * .5 - Math.sin(p) * .04);
      if (rig) {                                                                             // the head turns first, the canopy follows. Now and then a look to each side
        const c = (t * .07) % 1, o = Math.abs(this.want) > .15 ? Math.max(-1, Math.min(1, this.want * 1.5)) : c > .55 && c < .68 ? -.75 : c > .74 && c < .87 ? .75 : 0;
        this.yaw = (this.yaw || 0) + (o - (this.yaw || 0)) * (1 - Math.exp(-dt * 5));
        Craft.reach(this.lv, { yaw: this.yaw, nod: .1 + .04 * Math.sin(t * .5), tip: -b.rotation.x * .45, pull: [l, r], hold: [1, 1] });
        if (this.net) { if (UI.still) this.net.rest0(); else { g.updateMatrix(); b.updateMatrix(); this.net.step(dt, this.nm.multiplyMatrices(g.matrix, b.matrix), { lite: this.low > 0, hold: 12, calm: .18, gust: 4 + 7 * Math.abs(lag), far: .32 }) } }   // the canopy as real cloth
      }
      for (const m of mo) { m.morphTargetInfluences[0] = l; m.morphTargetInfluences[1] = r }
    }
    this.dk.position.y = this.DECK - this.h; this.dm.uniforms.o.value.set(Math.sin(t * .01) * .2, -t * .034);
    const above = this.h + this.pos.y > this.DECK; if (this.gr) { this.gr.visible = !above; this.gr.position.y = -this.h; this.field.shift(-this.h) } this.stars.visible = above;
    const ac = this.ac; ac.visible = above && s < 1.1; if (ac.visible) { const u = (t * .011 + .30) % 1; ac.position.set(75 + u * 90, 62 + Math.sin(t * .2) * 1.2 + s * 120, -70 - u * 260); ac.rotation.set(.02, -.33, .06 + Math.sin(t * .31) * .02); ac.userData.fly(t) }
    if (this.film) this.film.look = s > 2.3 ? 'ember' : 'dusk';
    for (const m of this.pf || []) { m.visible = above && s < 1.9; m.position.z += dt * 15; if (m.position.z > 210) m.position.z -= 640 }
    if (this.tr) { const o = this.tr.material; o.opacity = .95 * Math.max(0, 1 - Math.abs(s - 1) * 1.7); this.tr.visible = o.opacity > .02 }
    const near = Math.max(0, 1 - Math.abs(s - 2) * 1.6), o = Math.sin(t * .16) * .55 * near + Math.sin(t * .11) * .05, x = this.pos.x - this.tgt.x, z = this.pos.z - this.tgt.z, W = this.wide;
    this.C.position.set(this.tgt.x + (x * Math.cos(o) - z * Math.sin(o)) * W, this.tgt.y + (this.pos.y - this.tgt.y) * W - this.kick * 5, this.tgt.z + (x * Math.sin(o) + z * Math.cos(o)) * W);
    this.C.fov = fov + this.kick * 30; this.C.near = near > .3 ? .1 : .5; this.C.lookAt(this.tgt); this.C.updateProjectionMatrix(); this.dome.position.copy(this.C.position); this.stars.position.copy(this.C.position); if (this.low > 2 && !(this.n % 4)) this.R.shadowMap.needsUpdate = true; this.R.render(this.S, this.C); if (this.film) { const f = this.film; f.plain = this.low > 1; f.see(this.S, this.C); f.dof.f = this.C.position.distanceTo(this.J[0]?.g.position || this.tgt) + (near > .5 ? -.2 : 0); f.dof.a = s < 1.15 ? 0 : .26 + .8 * near; f.gi = s < 1.15 ? 0 : .9; f.lite = this.low > 1; this.film.draw(t) } this.onframe?.()
  }
}
