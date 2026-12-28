// Film finish for the 3D scenes and the training video: warm highlights, blue shadows, a gentle contrast
// curve, light bloom, a soft vignette and fine grain. Plus light that passes through thin things: canopy
// fabric and the tops of snow banks.
//   const f = Film.on(renderer);  after renderer.render(...):  f.draw(time)
//   f.see(scene, camera)          before draw(): also works out depth, for bounced light and depth of field
//   f.dof = {f, a, from}          sharp distance in m, strength (0 is off), and nothing nearer than "from" is blurred
//   Film.video(videoElement)      plays the video through the same finish
//   f.look = 'field'              the color grade of this scene, one of LOOKS. A change fades in
//   Film.glow(material, o)        sunlight through fabric, and light that wraps past the shadow edge
//   Film.snow(THREE, o)           a mesh of snow banks, lit from inside at the thin tops
// The finish can be switched off in Options (UI "film"). Nothing here touches saved data.
window.Film = (() => {
  const wanted = () => (window.UI?.opt?.() || {}).film !== 0;

  // One grade for each kind of scene, like the grades of a film.
  // k: black point, S curve, color strength, middle tones (below 1 is brighter). hi and lo: color added to bright and dark parts. b: bloom, v: vignette
  const LOOKS = {
    dusk:   { k: [.000, .30, 1.04, 1.00], hi: [.050, .016, -.040], lo: [-.012, .004, .036], b: .85, v: .34 },  // home screen, high up
    ember:  { k: [.006, .34, 1.06, .94], hi: [.055, .020, -.045], lo: [-.014, .006, .040], b: .80, v: .36 },  // home screen, near the ground
    field:  { k: [.010, .34, 1.05, .90], hi: [.048, .020, -.036], lo: [-.016, .002, .030], b: .55, v: .30 },  // lessons in evening light
    day:    { k: [.020, .30, 1.00, 1.14], hi: [.012, .004, -.006], lo: [-.012, .002, .020], b: .26, v: .24 },  // the RA-1 in daylight
    snow:   { k: [.004, .30, .98, .98],  hi: [.040, .006, -.012], lo: [-.020, .002, .046], b: .60, v: .30 },  // mountain wind
    studio: { k: [.004, .28, 1.02, .96], hi: [.030, .012, -.020], lo: [-.006, .002, .020], b: .60, v: .26 },  // parts of the RA-1
    reel:   { k: [.004, .20, 1.02, 1.03], hi: [.018, .006, -.014], lo: [-.008, .002, .016], b: .30, v: .22 },  // the rendered film: it has its own contrast already
    air:    { k: [.070, .34, 1.12, 1.10], hi: [.040, .018, -.032], lo: [-.018, .004, .032], b: .34, v: .32 },  // video: hazy air, so deeper blacks
    ground: { k: [.030, .34, .97, .90],  hi: [.050, .018, -.030], lo: [-.014, .000, .038], b: .60, v: .32 }   // video: low over the field
  };
  const row = n => { const l = LOOKS[n] || LOOKS.dusk; return [...l.k, ...l.hi, ...l.lo, l.b, l.v] };

  const VERT = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
  const HEAD = 'precision highp float;varying vec2 u;uniform sampler2D a;uniform vec2 px;';
  const LUM = 'float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}';
  // keep only what is bright, softly, so the glow has no hard start
  const PICK = HEAD + LUM + `void main(){
    vec3 c=(texture2D(a,u+px*vec2(-1.,-1.)).rgb+texture2D(a,u+px*vec2(1.,-1.)).rgb+texture2D(a,u+px*vec2(-1.,1.)).rgb+texture2D(a,u+px).rgb)*.25;
    float l=lum(c);gl_FragColor=vec4(c*smoothstep(.50,.98,l),1.);}`;
  const DOWN = HEAD + `void main(){vec3 c=texture2D(a,u).rgb*4.;
    c+=texture2D(a,u+px*vec2(-1.,-1.)).rgb+texture2D(a,u+px*vec2(1.,-1.)).rgb+texture2D(a,u+px*vec2(-1.,1.)).rgb+texture2D(a,u+px).rgb;gl_FragColor=vec4(c/8.,1.);}`;
  const UP = HEAD + `uniform sampler2D b;void main(){vec3 c=
    (texture2D(a,u+px*vec2(-1.,0.)).rgb+texture2D(a,u+px*vec2(1.,0.)).rgb+texture2D(a,u+px*vec2(0.,-1.)).rgb+texture2D(a,u+px*vec2(0.,1.)).rgb)
    +(texture2D(a,u+px*vec2(-.5,.5)).rgb+texture2D(a,u+px*vec2(.5,.5)).rgb+texture2D(a,u+px*vec2(.5,-.5)).rgb+texture2D(a,u+px*vec2(-.5,-.5)).rgb)*2.;
    gl_FragColor=vec4(c/12.*.62+texture2D(b,u).rgb*.62,1.);}`;
  // ---- depth: a small picture of how far away everything is
  const DEEP = HEAD + `uniform sampler2D d;uniform vec4 pj;uniform vec2 nf;
    float Z(vec2 q){vec4 v=texture2D(d,q);if(min(min(v.x,v.y),min(v.z,v.w))>.998)return nf.y;
      float k=dot(v,vec4(1./16777216.,1./65536.,1./256.,1.)*(255./256.));return nf.x*nf.y/(nf.y-(nf.y-nf.x)*k);}
    vec3 P(vec2 q){float z=Z(q);vec2 n=q*2.-1.;return vec3((n+pj.zw)*z/pj.xy,-z);}`;
  // Bounced light. For each point: how much is close by in front of it (that keeps sky light out), and the color
  // of those neighbors (that light bounces back). One bounce, from what is in the picture
  const BOUNCE = DEEP + `uniform float asp;
    void main(){
      vec3 p=P(u);if(-p.z>nf.y*.6){gl_FragColor=vec4(0.);return;}
      vec3 l=p-P(u-vec2(px.x,0.)),r=P(u+vec2(px.x,0.))-p,o=p-P(u-vec2(0.,px.y)),t=P(u+vec2(0.,px.y))-p;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(o.z)<abs(t.z)?o:t));
      float R=clamp(-p.z*.075,.22,14.),s=R*pj.y*.5/-p.z,q=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832,ao=0.;vec3 c=vec3(0.);
      for(int i=0;i<10;i++){ float k=(float(i)+.6)/10.,an=q+float(i)*2.4;vec2 e=u+vec2(cos(an)/asp,sin(an))*s*k;
        vec3 v=P(e)-p;float vv=dot(v,v),w=max(1.-vv/(R*R),0.)*max((dot(v,n)-.02*R)/(sqrt(vv)+1e-4),0.);ao+=w;c+=texture2D(a,e).rgb*w; }
      gl_FragColor=vec4(c*.22,min(ao*.24,1.)); }`;
  const SOFT = DEEP + `void main(){float z=Z(u),w=0.;vec4 c=vec4(0.);
    for(int i=0;i<9;i++){vec2 e=u+(vec2(mod(float(i),3.),floor(float(i)/3.))-1.)*px*1.4;float k=1./(.02+abs(Z(e)-z)/z);c+=texture2D(a,e)*k;w+=k;}gl_FragColor=c/w;}`;
  // Depth of field: how unsharp each point is, then a round blur that does not smear sharp things into the background
  const COC = DEEP + `uniform vec3 df;void main(){float z=Z(u),c=df.y*(1.-df.x/z);if(z<df.z)c=0.;gl_FragColor=vec4(texture2D(a,u).rgb,clamp(abs(c),0.,1.));}`;
  const BOKEH = HEAD + `uniform float asp;void main(){vec4 m=texture2D(a,u);vec3 c=m.rgb;float w=1.,b=m.a;
    for(int i=0;i<16;i++){float k=sqrt((float(i)+.7)/16.),an=float(i)*2.39996;vec4 s=texture2D(a,u+vec2(cos(an)/asp,sin(an))*k*.0135);
      float h=smoothstep(k-.30,k+.06,min(s.a,max(m.a,s.a*.6)));h*=1.+3.*pow(max(s.r,max(s.g,s.b)),5.);c+=s.rgb*h;w+=h;}
    gl_FragColor=vec4(c/w,b);}`;

  const MIX = HEAD + LUM + `uniform sampler2D b,gi,bk;uniform vec2 rich;uniform float t,glow,asp,amt,vig;uniform vec4 k;uniform vec3 hiC,loC;
    float hs(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
    void main(){
      vec3 o=texture2D(a,u).rgb,c=o;float far=0.;
      if(rich.y>0.){vec4 B=texture2D(bk,u);far=smoothstep(.05,.42,B.a);c=mix(c,B.rgb,far);}                 // depth of field
      if(rich.x>0.){vec4 B=texture2D(gi,u);float q=(1.-far*.7)*rich.x;c=c*(1.-B.a*q*(.95-.45*lum(c)))+(c*.8+.02)*B.rgb*q*1.5;} // bounced light
      vec3 g=texture2D(b,u).rgb*vec3(1.,.86,.72)*glow;
      c=1.-(1.-c)*(1.-min(g,vec3(.9)));                                  // bloom adds light and never clips
      c=pow(max(c-k.x,0.)/(1.-k.x),vec3(k.w));                           // black point and middle tones
      c=mix(c,c*c*(3.-2.*c),k.y);                                        // gentle S curve
      float m0=lum(c),s0=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));c=max(mix(vec3(m0),c,1.+(k.z-1.)*(1.4-s0)),0.); // color, most where there is little
      float l=lum(c),hi=smoothstep(.42,.95,l),lo=1.-smoothstep(.0,.46,l);
      c+=hiC*hi;                                                         // warm highlights
      c+=loC*lo*(.35+l*2.);                                              // blue shadows, black stays black
      vec2 v=(u-.5)*vec2(min(asp,1.35),min(1./asp,1.35)+.0);
      c*=1.-vig*smoothstep(.30,1.02,length(v)*1.32);                     // soft vignette
      vec2 s=gl_FragCoord.xy;float n=hs(s+t*61.7)+hs(s*1.013+t*37.1+9.)-1.;
      c+=n*.030*(1.-.55*abs(2.*l-1.));                                   // fine grain, strongest in the middle tones
      gl_FragColor=vec4(mix(o,c,amt),1.);
    }`;

  class Finish {
    constructor(gl) {
      this.gl = gl; this.w = this.h = 0; this.amt = 1; this.lite = false; this.g = row('dusk');
      const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error('film shader: ' + gl.getShaderInfoLog(x)); return x };
      const vs = sh(gl.VERTEX_SHADER, VERT);
      const prog = s => {
        const p = gl.createProgram(); gl.attachShader(p, vs); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, s)); gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error('film program');
        const u = {}; for (const n of ['d', 'pj', 'nf', 'df', 'gi', 'bk', 'rich', 'a', 'b', 'px', 't', 'glow', 'asp', 'amt', 'vig', 'k', 'hiC', 'loC']) u[n] = gl.getUniformLocation(p, n);
        return { p, u };
      };
      this.P = { pick: prog(PICK), down: prog(DOWN), up: prog(UP), mix: prog(MIX) }; this.prog = prog;
      this.q = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this.q); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      this.src = this.tex(); this.D = []; this.U = [];
    }
    tex() {
      const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      return t;
    }
    size(w, h) {
      const gl = this.gl; this.w = w; this.h = h;
      for (const o of [...this.D, ...this.U, ...(this.X || [])]) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f) }
      const make = (a, b) => { const t = this.tex(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, a, b, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f, w: a, h: b } };
      const lv = [4, 8, 16, 32].map(k => [Math.max(2, Math.round(w / k)), Math.max(2, Math.round(h / k))]);
      this.D = lv.map(s => make(...s)); this.U = lv.slice(0, 3).map(s => make(...s));
      this.fresh = 1; this.X = null; this.make = make;
    }
    // bounced light and depth of field. d: {tex, w, h, pj, nf, gi, df}
    deep(d) {
      const gl = this.gl; if (!this.P.gi) for (const [k, s] of [['gi', BOUNCE], ['soft', SOFT], ['coc', COC], ['bokeh', BOKEH]]) this.P[k] = this.prog(s);
      if (!this.X) { const s = k => [Math.max(2, Math.round(this.w / k)), Math.max(2, Math.round(this.h / k))]; this.X = [this.make(...s(3)), this.make(...s(3)), this.make(...s(2)), this.make(...s(2))] }
      const X = this.X, go = (P, to, a) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.f); gl.viewport(0, 0, to.w, to.h); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.uniform1i(P.u.a, 0); gl.uniform2f(P.u.px, 1 / to.w, 1 / to.h); gl.uniform1f(P.u.asp, this.w / this.h);
        if (P.u.d) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, d.tex); gl.uniform1i(P.u.d, 1); gl.uniform4f(P.u.pj, ...d.pj); gl.uniform2f(P.u.nf, ...d.nf); if (P.u.df) gl.uniform3f(P.u.df, ...d.df) }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      };
      if (d.gi) { go(this.P.gi, X[0], this.src); go(this.P.soft, X[1], X[0].t) }
      if (d.df[1]) { go(this.P.coc, X[2], this.src); go(this.P.bokeh, X[3], X[2].t) }
    }
    pass(P, to, a, ax, ay, b) {
      const gl = this.gl, w = to ? to.w : this.w, h = to ? to.h : this.h;
      gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, w, h); gl.useProgram(P.p);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, a); gl.uniform1i(P.u.a, 0); gl.uniform2f(P.u.px, 1 / ax, 1 / ay);
      if (b) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, b); gl.uniform1i(P.u.b, 1) }
      if (P.u.rich) { const d = this.d, X = this.X; [['gi', 1, 2], ['bk', 3, 3]].forEach(([n, i, k]) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, d && X ? X[i].t : b); gl.uniform1i(P.u[n], k) }); gl.uniform2f(P.u.rich, d ? d.gi : 0, d && d.df[1] ? 1 : 0) }
      if (P.u.t) { const g = this.g; gl.uniform4f(P.u.k, g[0], g[1], g[2], g[3]); gl.uniform3f(P.u.hiC, g[4], g[5], g[6]); gl.uniform3f(P.u.loC, g[7], g[8], g[9]); gl.uniform1f(P.u.vig, g[11]); gl.uniform1f(P.u.t, this.time); gl.uniform1f(P.u.glow, this.lite ? 0 : g[10]); gl.uniform1f(P.u.asp, this.w / this.h); gl.uniform1f(P.u.amt, this.amt) }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    // change to another grade, at once or a little with every picture
    grade(n, u = 1) { const to = row(n); for (let i = 0; i < to.length; i++) this.g[i] += (to[i] - this.g[i]) * u }
    // the picture is already in this.src
    run(t) {
      const gl = this.gl, P = this.P, D = this.D, U = this.U;
      this.time = window.UI?.still ? 1 : Math.floor(t * 24) % 97 + 1;     // grain changes 24 times a second, as on film
      for (const c of [gl.BLEND, gl.DEPTH_TEST, gl.CULL_FACE, gl.SCISSOR_TEST, gl.STENCIL_TEST]) gl.disable(c);
      gl.depthMask(false); gl.colorMask(true, true, true, true);
      gl.bindVertexArray?.(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.q); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      if (this.lite) this.d = null; if (this.d) this.deep(this.d);
      if (!this.lite) {
        this.pass(P.pick, D[0], this.src, this.w, this.h);
        for (let i = 1; i < 4; i++) this.pass(P.down, D[i], D[i - 1].t, D[i - 1].w, D[i - 1].h);
        let last = D[3]; for (let i = 2; i >= 0; i--) { this.pass(P.up, U[i], last.t, last.w, last.h, D[i].t); last = U[i] }
      }
      this.pass(P.mix, null, this.src, this.w, this.h, U[0].t);
      gl.depthMask(true); gl.activeTexture(gl.TEXTURE0);
    }
  }

  // a three.js renderer that draws to the screen as before. Its picture is copied (edges stay smooth) and finished
  function on(R) {
    let F = null, dead = false, seen = null, tgt = null, dm = null; const LAY = 5;
    const gl = R.getContext();
    // draw the depth of the solid things into a small picture
    function depth(S, C) {
      const T = window.THREE, was = [], w = Math.max(2, Math.round(gl.drawingBufferWidth / 2)), h = Math.max(2, Math.round(gl.drawingBufferHeight / 2));
      dm ||= [0, 1, 2, 3, 4, 5].map(i => { const m = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking, side: [T.FrontSide, T.BackSide, T.DoubleSide][i % 3], morphTargets: i > 2 }); m.blending = T.NoBlending; return m });
      if (!tgt || tgt.width !== w || tgt.height !== h) { tgt?.dispose(); tgt = new T.WebGLRenderTarget(w, h, { minFilter: T.NearestFilter, magFilter: T.NearestFilter }) }
      S.traverseVisible(o => {
        if (o.isLight) { o.layers.enable(LAY); return }
        const m = o.material, ok = (o.isMesh || o.isLineSegments && m.opacity > .3) && m && !Array.isArray(m) && (o.userData.deep ?? (o.isLineSegments || m.depthWrite && !(m.transparent && m.opacity < .9) && !m.isShaderMaterial));
        if (!ok) { o.layers.disable(LAY); return } o.layers.enable(LAY); was.push(o, m); o.material = o.customDepthMaterial || dm[m.side + (m.morphTargets ? 3 : 0)];
      });
      const c = R.getClearColor(new T.Color), a = R.getClearAlpha(), au = R.shadowMap.autoUpdate, mask = C.layers.mask, bg = S.background, tm = R.toneMapping;
      try { R.shadowMap.autoUpdate = false; S.background = null; C.layers.set(LAY); R.setClearColor(0xffffff, 1); R.setRenderTarget(tgt); R.render(S, C) }
      finally { R.setRenderTarget(null); R.setClearColor(c, a); C.layers.mask = mask; S.background = bg; R.shadowMap.autoUpdate = au; for (let i = 0; i < was.length; i += 2) was[i].material = was[i + 1] }
      const p = C.projectionMatrix.elements; return { tex: R.properties.get(tgt.texture).__webglTexture, pj: [p[0], p[5], p[8], p[9]], nf: [C.near, C.far] };
    }
    return {
      lite: false, plain: false, look: 'dusk', gi: .9, dof: { f: 10, a: 0, from: 0 },
      see(S, C) { seen = [S, C] },
      get active() { return !dead && wanted() },
      draw(t) {
        if (dead || !wanted() || gl.isContextLost()) return;
        try {
          const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, first = !F;
          F ||= new Finish(gl); F.grade(this.look, first || window.UI?.still ? 1 : .06);
          gl.activeTexture(gl.TEXTURE0);
          if (F.w !== w || F.h !== h) F.size(w, h);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindTexture(gl.TEXTURE_2D, F.src);
          if (F.fresh) { gl.copyTexImage2D(gl.TEXTURE_2D, 0, gl.RGB, 0, 0, w, h, 0); F.fresh = 0 } else gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 0, 0, w, h);
          F.lite = this.lite; F.d = null;
          if (seen && !this.lite && !this.plain) { const o = this.dof, g = this.gi; if (g || o.a) F.d = { ...depth(...seen), gi: g, df: [o.f, o.a, o.from || 0] }; R.state.reset?.() }
          F.run(t);
        } catch (e) { dead = true; console.warn('Film finish off:', e.message) }
        R.resetState();
      }
    };
  }

  // the video plays as before, a canvas on top shows it finished. Returns false if this browser cannot
  const CUT = 51.66;                                                       // seconds: from here the training video is low over the field
  function video(v) {
    const c = document.createElement('canvas'), gl = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
    if (!gl) return false;
    let F; try { F = new Finish(gl) } catch (e) { console.warn('Film finish off:', e.message); return false }
    c.className = 'film'; c.setAttribute('aria-hidden', 'true'); v.after(c);
    const poster = new Image(); let raf = 0, t0 = performance.now(), dead = false;
    const paint = () => {
      const run = !v.paused && !v.ended; raf = 0;
      if (dead) return;
      const src = v.readyState >= 2 && (v.currentTime > 0 || run) ? v : poster.naturalWidth ? poster : null, show = src && wanted();
      c.hidden = !show;
      if (show && c.clientWidth) {
        const k = Math.min(1.5, devicePixelRatio || 1), w = Math.min(1280, Math.round(c.clientWidth * k)), h = Math.round(w * (src.videoHeight || src.naturalHeight || 9) / (src.videoWidth || src.naturalWidth || 16));
        try {
          if (c.width !== w || c.height !== h) { c.width = w; c.height = h }
          if (F.w !== w || F.h !== h) F.size(w, h);
          gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.src); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, src);
          F.grade(v.dataset.look || (v.currentTime < CUT ? 'air' : 'ground')); F.run((performance.now() - t0) / 1000);
        } catch (e) { dead = true; c.hidden = true; console.warn('Film finish off for the video:', e.message); return }
      }
      if (run && !document.hidden) raf = requestAnimationFrame(paint);
    };
    const go = () => { if (!raf) raf = requestAnimationFrame(paint) };
    for (const e of ['play', 'playing', 'pause', 'seeked', 'loadeddata', 'ended']) v.addEventListener(e, go);
    document.addEventListener('visibilitychange', go); new ResizeObserver(go).observe(v);
    c.addEventListener('webglcontextlost', () => { dead = true; c.hidden = true });
    if (v.poster) { poster.onload = go; poster.src = v.poster }
    v.addEventListener('emptied', () => { if (v.poster && poster.src !== v.poster) poster.src = v.poster });   // the page put in another video
    return { paint: go, canvas: c };
  }

  // ---- light through thin things
  // Fabric: where the sun is on the far side, some of it comes through in the color of the cloth.
  // Everything: the light runs a little past the shadow edge instead of stopping dead. Uses the first directional light.
  const GLOW = (k, wrap) => `#include <lights_fragment_end>
    #if NUM_DIR_LIGHTS > 0
    { vec3 sL=directionalLights[0].direction,sC=directionalLights[0].color;float nl=dot(normal,sL);
      float past=smoothstep(-.42,.02,nl)*(1.-smoothstep(.02,.42,nl));
      reflectedLight.directDiffuse+=diffuseColor.rgb*sC*vec3(1.,.62,.45)*past*${wrap.toFixed(3)};
      float thru=smoothstep(.0,.75,-nl),ahead=pow(max(dot(-normalize(vViewPosition),sL),0.),5.);
      reflectedLight.directDiffuse+=pow(diffuseColor.rgb,vec3(.8))*sC*vec3(1.,.80,.56)*thru*(${k.toFixed(3)}+ahead*${(k * 1.6).toFixed(3)}); }
    #endif`;
  function glow(m, { through = .3, wrap = .1 } = {}) {
    const was = m.onBeforeCompile, key = `glow${through}/${wrap}`;
    m.onBeforeCompile = function (s, r) { was?.call(this, s, r); s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_end>', GLOW(through, wrap)) };
    const k0 = m.customProgramCacheKey; m.customProgramCacheKey = function () { return key + (was ? was.toString() : '') + (k0 && k0 !== Object.getPrototypeOf(this).customProgramCacheKey ? k0.call(this) : '') };
    return m;
  }

  // Snow banks: long drifts with a sharp thin crest. o.at: [[x, z, turn, length, height]...]. The mesh carries
  // its own shader: wrapped light, a pink edge where light turns into shadow, and sun through the crest.
  function snow(T, o) {
    const NU = 30, NV = 12, pos = [], thin = [], ix = []; let s = 77; const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    for (const [x, z, turn, len, hgt] of o.at) {
      const b = pos.length / 3, c = Math.cos(turn), q = Math.sin(turn), wide = hgt * 6.5, p1 = rn() * 9, p2 = rn() * 9, bend = (rn() - .5) * len * .3;
      for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
        const u = i / NU, v = j / NV, end = Math.pow(Math.sin(Math.PI * u), 1.25), H = hgt * end * (.74 + .16 * Math.sin(u * 9 + p1) + .10 * Math.sin(u * 23 + p2));
        // a long slope on the wind side, a short steep one behind the crest, and the lip leans over a little
        const e = v < .66 ? Math.pow(v / .66, 1.7) : Math.pow(Math.max(0, 1 - (v - .66) / .34), .8), y = H * e + (v > .02 && v < .98 ? .05 * hgt * Math.sin(u * 40 + v * 11) * e : 0);
        const across = (v - .55) * wide * (.12 + .88 * Math.sqrt(end)) + (v > .5 && v < .8 ? hgt * .16 * e : 0) + Math.sin(u * 5 + p2) * hgt * .5 + bend * (u - .5) * (u - .5) * 4, along = (u - .5) * len;
        pos.push(x + along * c - across * q, y + (o.y || 0), z + along * q + across * c);
        thin.push(Math.pow(Math.max(0, e), 4) * Math.min(1, end * 1.5));
      }
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const k = b + i * (NV + 1) + j, m = k + NV + 1; ix.push(k, k + 1, m, m, k + 1, m + 1) }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('thin', new T.Float32BufferAttribute(thin, 1)); g.setIndex(ix); g.computeVertexNormals();
    const col = c => ({ value: new T.Vector3(...c) });
    const m = new T.ShaderMaterial({ side: T.DoubleSide, transparent: true, uniforms: { sun: { value: o.sun }, sunC: col(o.sunC || [1.5, .86, .52]), skyC: col(o.skyC || [.20, .25, .40]), hazeC: col(o.hazeC || [.24, .16, .15]), haze: { value: o.haze || 2600 }, out_: { value: o.gain || 1 } },
      vertexShader: 'attribute float thin;varying float th;varying vec3 w,n;void main(){th=thin;n=mat3(modelMatrix)*normal;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
      fragmentShader: `uniform vec3 sun,sunC,skyC,hazeC;uniform float haze,out_;varying float th;varying vec3 w,n;
        float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        void main(){
          vec3 N=normalize(n),d=w-cameraPosition,V=-normalize(d),L=normalize(sun);if(dot(N,V)<0.)N=-N;
          float nl=dot(N,L);vec3 snow=vec3(.86,.89,.95);
          float lit=clamp((nl+.38)/1.38,0.,1.);lit*=lit;                               // light wraps past the shadow edge
          vec3 c=snow*(sunC*lit+skyC*(.55+.45*N.y));
          float turn=smoothstep(-.40,-.02,nl)*(1.-smoothstep(-.02,.34,nl));             // where it wraps it goes pink: red travels farthest in snow
          c+=snow*sunC*vec3(1.,.50,.47)*turn*.13;
          float through=pow(clamp(dot(-V,normalize(L-N*.30)),0.,1.),2.4);              // the sun is behind the bank
          c+=sunC*vec3(1.,.62,.60)*th*(through*1.35+.18*clamp(.25-nl,0.,1.));
          float gl=step(.9965,hs(floor(w*7.)))*pow(max(dot(reflect(-L,N),V),0.),6.);c+=sunC*gl*1.6;   // glints
          c=mix(c,hazeC,1.-exp(-length(d)/haze));
          gl_FragColor=vec4(c*out_,smoothstep(.10,.55,pow(th,.25)));                    // the foot of the bank runs out into the snow around it
          ${o.tail || '#include <tonemapping_fragment>\n#include <encodings_fragment>'}
        }` });
    const k = new T.Mesh(g, m); k.frustumCulled = false; return k;
  }

  // snow lying in patches on a ground material, and on the upper side of trees. u: {value: 0 or 1}
  const NOISE = `float fh(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
    float fn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(fh(i),fh(i+vec2(1.,0.)),f.x),mix(fh(i+vec2(0.,1.)),fh(i+1.),f.x),f.y);}
    float cover(vec2 p){float n=fn(p*.011)*.5+fn(p*.034+7.)*.3+fn(p*.13+3.)*.14+fn(p*.6)*.06;return smoothstep(.33,.47,n);}`;
  function lay(m, u, tree) {
    const was = m.onBeforeCompile;
    m.onBeforeCompile = function (s, r) {
      was?.call(this, s, r); s.uniforms.uSnow = u;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSn=' + (tree ? 'normal;' : '(modelMatrix*vec4(transformed,1.)).xyz;'));
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSnow;varying vec3 vSn;' + (tree ? '' : NOISE)).replace('#include <color_fragment>', '#include <color_fragment>\nif(uSnow>0.)diffuseColor.rgb=mix(diffuseColor.rgb,' + (tree ? 'vec3(.20,.235,.32),uSnow*smoothstep(.15,.6,vSn.y)*.8' : 'mix(vec3(.105,.135,.225),vec3(.215,.235,.30),smoothstep(.25,.7,fn(vSn.xz*.035+4.)*.6+fn(vSn.xz*vec2(.16,.42))*.4)),uSnow*max(cover(vSn.xz),smoothstep(210.,120.,length(vSn.xz)+fn(vSn.xz*.07)*90.-20.))*.95') + ');');
    };
    m.customProgramCacheKey = () => 'lay' + (tree ? 1 : 0) + was;
    return m;
  }

  return { on, video, glow, snow, lay, NOISE, get wanted() { return wanted() } };
})();
