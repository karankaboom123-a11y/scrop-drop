// Scorp Drop: Indian map grid references. ESM = Everest series (Open Series before 2005), DSM = Defence Series (WGS-84).
// Load after ui.js. Everything is worked out on the phone. Nothing is sent anywhere.
//
// ESM: the published India zones (EPSG 24378 to 24383): Lambert cone, Everest ellipsoid, Kalianpur 1975 datum.
// DSM: the projection figures are not public, so nothing is guessed. The user types two known points from the sheet
// once, and the grid is fitted to them. The same fit can replace the built-in ESM formula for one sheet.
window.Grid = (() => {
  const R = Math.PI / 180, YD = .914398530744441, SQ = 1e5, KEY = 'scrop-grid';
  //ENGINE
  const EV = { a: 6377299.151, f: 1 / 300.8017255 }, WG = { a: 6378137, f: 1 / 298.257223563 }, SH = [295, 736, 257];
  const toXYZ = (la, lo, E) => { const e = E.f * (2 - E.f), s = Math.sin(la * R), n = E.a / Math.sqrt(1 - e * s * s), c = Math.cos(la * R); return [n * c * Math.cos(lo * R), n * c * Math.sin(lo * R), n * (1 - e) * s] };
  const toLL = ([x, y, z], E) => { const e = E.f * (2 - E.f), p = Math.hypot(x, y); let f = Math.atan2(z, p * (1 - e)); for (let i = 0; i < 8; i++) { const n = E.a / Math.sqrt(1 - e * Math.sin(f) ** 2); f = Math.atan2(z + e * n * Math.sin(f), p) } return [f / R, Math.atan2(y, x) / R] };
  const everest = (la, lo) => toLL(toXYZ(la, lo, WG).map((v, i) => v - SH[i]), EV), wgs = (la, lo) => toLL(toXYZ(la, lo, EV).map((v, i) => v + SH[i]), WG);

  // Lambert cone touching one parallel
  function cone(E, la0, lo0, k, x0, y0) {
    const e = Math.sqrt(E.f * (2 - E.f)), t = f => Math.tan(Math.PI / 4 - f / 2) / ((1 - e * Math.sin(f)) / (1 + e * Math.sin(f))) ** (e / 2);
    const f0 = la0 * R, n = Math.sin(f0), F = Math.cos(f0) / Math.sqrt(1 - (e * n) ** 2) / (n * t(f0) ** n), r0 = E.a * F * k * t(f0) ** n;
    return {
      to(la, lo) { const r = E.a * F * k * t(la * R) ** n, a = n * (lo - lo0) * R; return [x0 + r * Math.sin(a), y0 + r0 - r * Math.cos(a)] },
      from(x, y) { const u = x - x0, v = r0 - (y - y0), T = (Math.hypot(u, v) / (E.a * k * F)) ** (1 / n); let f = Math.PI / 2 - 2 * Math.atan(T); for (let i = 0; i < 8; i++) { const s = e * Math.sin(f); f = Math.PI / 2 - 2 * Math.atan(T * ((1 - s) / (1 + s)) ** (e / 2)) } return [f / R, lo0 + Math.atan2(u, v) / n / R] }
    };
  }
  const Z = { I: [32.5, 68], IIA: [26, 74], IIB: [26, 90], IIIA: [19, 80], IVA: [12, 80] }, CN = {};
  for (const k in Z) CN[k] = cone(EV, ...Z[k], .99878641, 2743195.5, 914398.5);
  const zoneOf = (la, lo) => la >= 28 ? 'I' : la >= 21 ? lo < 82 ? 'IIA' : 'IIB' : la >= 15 ? 'IIIA' : 'IVA';

  // map sheet numbers, such as 53H/2: 4 x 4 degrees, then 1 degree letters, then 15 minutes, each running down the columns
  const S1 = { 68: [32, 38, 39, 40, 41], 72: [36, 42, 43, 44, 45, 46, 47, 48, 49], 76: [36, 51, 52, 53, 54, 55, 56, 57, 58], 80: [28, 62, 63, 64, 65, 66, 67], 84: [28, 71, 72, 73, 74], 88: [28, 77, 78, 79], 92: [28, 82, 83, 84, 85, 86, 87], 96: [28, 91, 92, 93] };
  function sheetBox(t) {
    const m = String(t).trim().toUpperCase().match(/^(\d{2})\s*[-\/ ]?\s*([A-P])(?:\s*[-\/ ]\s*(\d{1,2}))?$/); if (!m) return null;
    for (const lo in S1) { const [top, ...n] = S1[lo], i = n.indexOf(+m[1]); if (i < 0) continue; const c = m[2].charCodeAt(0) - 65; let N = top + 4 - i * 4 - c % 4, W = +lo + (c >> 2), d = 1; if (m[3]) { const k = m[3] - 1; if (k < 0 || k > 15) return null; N -= k % 4 / 4; W += (k >> 2) / 4; d = .25 } return { n: N, w: W, s: N - d, e: W + d, c: [N - d / 2, W + d / 2] } }
    return null;
  }
  function sheetOf(la, lo) { const w = Math.floor(lo / 4) * 4, s = S1[w]; if (!s) return ''; const i = Math.floor((s[0] + 4 - la) / 4), n = s[i + 1]; if (!n || i < 0) return ''; const y = s[0] + 4 - i * 4 - la, x = lo - w, L = String.fromCharCode(65 + Math.floor(x) * 4 + Math.floor(y)), k = Math.floor(x % 1 * 4) * 4 + Math.floor(y % 1 * 4) + 1; return n + L + '/' + k }

  // split typed text into square letters and figures. "6F FJ 1234 5678", "FJ123456", "123456"
  function split(t) {
    t = String(t || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim(); let z = '', q = '';
    let m = t.match(/^(\d{1,2}[A-Z])(?=\s|[A-Z]{2})\s*/); if (m) { z = m[1]; t = t.slice(m[0].length) }
    m = t.match(/^([A-Z]{1,2})\s*/); if (m) { q = m[1]; t = t.slice(m[0].length) }
    const p = t.split(' '); let d = p.join('');
    if (!/^\d+$/.test(d)) return { err: 'Type figures only, with the square letters in front if the map has them.' };
    if (p.length === 2 && p[0].length !== p[1].length) return { err: 'The two halves must have the same number of figures.' };
    if (d.length % 2 || d.length < 4 || d.length > 10) return { err: `A grid reference has 4, 6, 8 or 10 figures. This one has ${d.length}.` };
    const h = d.length / 2, u = 10 ** (5 - h); return { z, q, e: +d.slice(0, h) * u, n: +d.slice(h) * u, u, fig: d.length };
  }
  const near = (v, to) => v + Math.round((to - v) / SQ) * SQ;

  // ---- one sheet fitted to two known points {ll, r: "FJ 1234 5678"}. Returns {to, from, ...} or {err}
  function fit(pts, sys) {
    const E = sys === 'esm' ? EV : WG, a = pts[0], b = pts[1], ra = split(a.r), rb = split(b.r); if (ra.err) return { err: 'First point: ' + ra.err }; if (rb.err) return { err: 'Second point: ' + rb.err };
    const mid = [(a.ll[0] + b.ll[0]) / 2, (a.ll[1] + b.ll[1]) / 2], C = cone(E, mid[0], mid[1], 1, 0, 0), pa = C.to(...a.ll), pb = C.to(...b.ll), d = [pb[0] - pa[0], pb[1] - pa[1]], D = Math.hypot(...d);
    if (D < 3000) return { err: 'The two points are too close. Take opposite corners of the sheet.' }; if (D > 160000) return { err: 'The two points are too far apart for one sheet. Check the latitude and longitude.' };
    const ga = [ra.e + ra.u / 2, ra.n + ra.u / 2], gb = [near(rb.e + rb.u / 2, ga[0] + d[0]), near(rb.n + rb.u / 2, ga[1] + d[1])], g = [gb[0] - ga[0], gb[1] - ga[1]], k = Math.hypot(...g) / D, w = Math.atan2(g[1], g[0]) - Math.atan2(d[1], d[0]), rot = Math.atan2(Math.sin(w), Math.cos(w)), yd = Math.abs(k * YD - 1) < .004;
    const slack = (ra.u + rb.u) / D, off = Math.abs(k * (yd ? YD : 1) - 1);
    if (off > .004 + slack || Math.abs(rot) > 7 * R + slack) return { err: `These two points do not agree: the grid says ${(Math.hypot(...g) / 1000).toFixed(2)} km between them, latitude and longitude say ${(D / 1000).toFixed(2)} km. Check the figures.` };
    const c = Math.cos(rot) * k, s = Math.sin(rot) * k, Q = {}; for (const [r, G] of [[ra, ga], [rb, gb]]) if (r.q) Q[r.q] = [Math.floor(G[0] / SQ), Math.floor(G[1] / SQ)];
    if (ra.q && rb.q) { const one = Math.floor(ga[0] / SQ) === Math.floor(gb[0] / SQ) && Math.floor(ga[1] / SQ) === Math.floor(gb[1] / SQ); if (one !== (ra.q === rb.q)) return { err: one ? 'The letters differ, but the figures put both points in the same 100 km square. Check them.' : 'Both points have the same letters, but the figures put them in different 100 km squares. Check them.' } }
    return {
      yd, Q, z: ra.z || rb.z, km: D / 1000, mid, fine: Math.max(ra.u, rb.u) * (yd ? YD : 1),
      to(la, lo) { const p = C.to(la, lo), x = p[0] - pa[0], y = p[1] - pa[1]; return [ga[0] + c * x - s * y, ga[1] + s * x + c * y] },
      from(x, y) { const u = (x - ga[0]) / k / k, v = (y - ga[1]) / k / k; return C.from(pa[0] + c * u + s * v, pa[1] - s * u + c * v) }
    };
  }

  // set: what the user saved. {sys, esm:{unit, zone, own}, dsm:{own}}, own: {n, p:[{ll, r}, {ll, r}]}
  const model = (set, sys, at) => {
    const o = set[sys] || {}; if (o.own) { const F = fit(o.own.p, sys); if (!F.err) return { ...F, own: o.own, unit: F.yd ? 'yd' : 'm' } }
    if (sys === 'dsm') return null; const z = Z[o.zone] ? o.zone : zoneOf(...at), k = o.unit === 'yd' ? YD : 1, C = CN[z];
    return { z, unit: o.unit === 'yd' ? 'yd' : 'm', to: (la, lo) => C.to(la, lo).map(v => v / k), from: (x, y) => C.from(x * k, y * k) };
  };
  // read(text, at): the point meant by a reference, taking the 100 km square nearest to `at` [lat, lon in WGS-84]
  function read(t, sys, at, set) {
    const r = split(t); if (r.err) return r; const G = model(set, sys, at); if (!G) return { need: 1, err: 'Set up your DSM sheet first. It takes two points from the map.' };
    const loc = p => sys === 'esm' ? everest(...p) : p; let c = G.to(...loc(G.own ? sys === 'esm' ? wgs(...G.mid) : G.mid : at)), x, y;
    const K = Object.keys(G.Q || {}); if (r.q && K.length) { if (!G.Q[r.q]) return { err: `Square ${r.q} is not on the sheet you set up (${K.join(', ')}). Set up that sheet, or check the letters.` }; const q = G.Q[r.q]; x = q[0] * SQ + r.e; y = q[1] * SQ + r.n }
    else { x = near(r.e + r.u / 2, c[0]) - r.u / 2; y = near(r.n + r.u / 2, c[1]) - r.u / 2 }
    const p = G.from(x + r.u / 2, y + r.u / 2), ll = sys === 'esm' ? wgs(...p) : p; if (!ll.every(Number.isFinite)) return { err: 'This reference could not be worked out.' };
    return { ll, u: r.u * (G.unit === 'yd' ? YD : 1), fig: r.fig, z: G.z, own: G.own, far: !!G.own && Math.hypot((p[0] - G.mid[0]) * 111.3, (p[1] - G.mid[1]) * 111.3 * Math.cos(p[0] * R)) > G.km * .6 + 1, unit: G.unit, sheet: sys === 'esm' ? sheetOf(...p) : '', x, y };
  }
  // show(lat, lon): the reference of a point, 8 figures by default
  function show(la, lo, sys, set, fig = 8) {
    const G = model(set, sys, [la, lo]); if (!G) return ''; const p = sys === 'esm' ? everest(la, lo) : [la, lo], g = G.to(...p), h = fig / 2, u = 10 ** (5 - h), f = v => String(Math.floor(((v % SQ) + SQ) % SQ / u)).padStart(h, '0');
    const q = Object.keys(G.Q || {}).find(k => G.Q[k][0] === Math.floor(g[0] / SQ) && G.Q[k][1] === Math.floor(g[1] / SQ)); return (q ? q + ' ' : '') + f(g[0]) + ' ' + f(g[1]);
  }
  //END

  // ---- saved choices
  const load = () => { let s; try { s = JSON.parse(localStorage.getItem(KEY)) } catch {} return { sys: 'esm', ...s, esm: { unit: 'm', zone: '', own: null, ...s?.esm }, dsm: { own: null, ...s?.dsm } } };
  const save = s => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch {} };
  const label = (la, lo, fig) => { const s = load(), t = show(la, lo, s.sys, s, fig); return t ? s.sys.toUpperCase() + ' ' + t : '' };

  const el = (t, p, x = {}) => { const e = Object.assign(document.createElement(t), x); p?.append(e); return e };
  const seg = (p, name, L, cur, on) => { const s = el('div', p, { className: 'seg' }); s.setAttribute('role', 'group'); s.setAttribute('aria-label', name); for (const [k, n] of L) { const b = el('button', s, { type: 'button', textContent: n }); b.setAttribute('aria-pressed', k === cur); b.onclick = () => { s.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); on(k) } } return s };
  let gid = 0; const fld = (p, name, x) => { const w = el('div', p, { className: 'gf' }), id = 'gr' + ++gid; el('label', w, { htmlFor: id, textContent: name }); return el('input', w, { id, type: 'text', autocomplete: 'off', spellcheck: false, ...x }) };
  const kmFrom = (a, b) => Math.hypot((a[0] - b[0]) * 111.32, (a[1] - b[1]) * 111.32 * Math.cos(a[0] * R));

  // ---- open({at:[lat, lon], use:[['Put the DZ here', fn(ll, name)], ...], title}): type a reference, see the place, use it
  function open(o) {
    const set = load(), box = el('div', null, { className: 'gridsheet' }); let hit = null, D;
    const head = el('div', box); seg(head, 'Map series', [['esm', 'ESM'], ['dsm', 'DSM']], set.sys, k => { set.sys = k; save(set); draw() });
    const what = el('p', box, { className: 'note' }), inp = fld(box, 'Grid reference', { inputMode: 'text', placeholder: '1234 5678', className: 'gin' }), sh = fld(box, 'Map sheet number, if you know it', { placeholder: 'Example: 54I/2' });
    const out = el('div', box, { className: 'gout' }); out.setAttribute('role', 'status'); const acts = el('div', box, { className: 'gact' }), more = el('div', box);
    const at = () => sheetBox(sh.value)?.c || o.at;
    function calc() {
      out.textContent = ''; hit = null; acts.querySelectorAll('button').forEach(b => b.disabled = true); const bad = sh.value.trim() && !sheetBox(sh.value); sh.setAttribute('aria-invalid', !!bad);
      if (bad) return el('p', out, { textContent: 'That sheet number is not in the India series. Example: 54I/2.', className: 'gerr' }); if (inp.value.replace(/\W/g, '').length < 4) return;
      const r = read(inp.value, set.sys, at(), set); if (r.err) return r.need ? 0 : el('p', out, { textContent: r.err, className: 'gerr' }); hit = r;
      el('p', out, { className: 'co', textContent: r.ll.map(v => v.toFixed(5)).join(', ') }); const km = kmFrom(o.at, r.ll);
      el('p', out, { textContent: `${r.sheet ? 'On sheet ' + r.sheet + '. ' : ''}${km < 1 ? 'Close to the middle of your map.' : Math.round(km) + ' km from the middle of your map.'} ${r.fig === 8 ? 'An' : 'A'} ${r.fig}-figure reference covers ${Math.round(r.u) >= 1000 ? Math.round(r.u) / 1000 + ' km' : Math.round(r.u) + ' m'}.` });
      const sb = sheetBox(sh.value); if (sb && (r.ll[0] > sb.n + .02 || r.ll[0] < sb.s - .02 || r.ll[1] < sb.w - .02 || r.ll[1] > sb.e + .02)) el('p', out, { className: 'gerr', textContent: 'This point falls outside that sheet. Check the figures and whether the map grid is in meters or yards.' });
      else if (r.own && r.far) el('p', out, { className: 'gerr', textContent: 'This point is outside the sheet you set up. Check the figures and letters, or set up the right sheet.' });
      else if (!r.own && !sb) el('p', out, { className: 'gwarn', textContent: 'The same figures come back every 100 km. This is the nearest one. Type the sheet number to be sure.' });
      acts.querySelectorAll('button').forEach(b => b.disabled = false);
    }
    inp.oninput = sh.oninput = calc;
    for (const [n, fn] of o.use) { const b = el('button', acts, { type: 'button', textContent: n, className: 'wide' + (acts.children.length ? '' : ' go') }); b.disabled = true; b.onclick = () => { if (!hit) return; const t = set.sys.toUpperCase() + ' ' + inp.value.trim().toUpperCase(); D.close(); fn(hit.ll, t) } }
    function draw() {
      const s = set[set.sys], dsm = set.sys === 'dsm', own = s.own; what.textContent = dsm ? 'Defence Series Map, WGS-84.' : 'Everest Series Map, the older Survey of India sheets.';
      sh.parentElement.hidden = dsm || !!own; if (sh.parentElement.hidden) sh.value = ''; inp.parentElement.hidden = acts.hidden = dsm && !own; inp.placeholder = dsm ? 'FJ 1234 5678' : '1234 5678'; more.textContent = '';
      if (own) { const F = fit(own.p, set.sys), r = el('div', more, { className: 'gown' }); el('p', r, { innerHTML: '' }).append(el('b', null, { textContent: 'Your sheet: ' + (own.n || 'no name') }), ` Fitted to two points ${F.km.toFixed(1)} km apart.`); const w = el('div', r, { className: 'row' }); el('button', w, { type: 'button', textContent: 'Change the sheet' }).onclick = setup; el('button', w, { type: 'button', textContent: dsm ? 'Remove it' : 'Use the built-in grid' }).onclick = () => { const was = s.own; s.own = null; save(set); draw(); UI.toast('Your sheet is no longer used.', { act: 'Undo', fn() { s.own = was; save(set); draw() } }) } }
      else if (dsm) { el('p', more, { className: 'glead', textContent: 'DSM needs one short setup for each sheet.' }); el('p', more, { textContent: 'The DSM grid figures are not public, so this app does not guess them. Type two known points from your sheet once. After that, every reference on that sheet works.' }); el('button', more, { type: 'button', className: 'wide go', textContent: 'Set up my DSM sheet' }).onclick = setup }
      else {
        const d = el('details', more); el('summary', d, { textContent: 'Grid in yards, or a point that looks wrong' }); el('p', d, { textContent: 'The grid of this map is in' }); seg(d, 'Grid unit', [['m', 'Meters'], ['yd', 'Yards']], s.unit, k => { s.unit = k; save(set); calc() });
        el('p', d, { textContent: 'Grid zone, printed in the margin' }); seg(d, 'Grid zone', [['', 'Auto'], ['I', 'I'], ['IIA', 'IIA'], ['IIB', 'IIB'], ['IIIA', 'IIIA'], ['IVA', 'IVA']], s.zone, k => { s.zone = k; save(set); calc() });
        el('p', d, { textContent: 'The built-in ESM grid uses published civil figures and can be some tens of meters off. For a better match, fit it to your own sheet.' }); el('button', d, { type: 'button', className: 'wide', textContent: 'Fit it to my sheet' }).onclick = setup
      }
      calc();
    }
    function setup() {
      const sys = set.sys, own = set[sys].own, f = el('form', null, { className: 'gridsheet' }), F = v => own ? v : '';
      el('p', f, { textContent: 'Take two opposite corners of the sheet, or two points you know well. Read the latitude and longitude from the map edge and the grid reference from the grid lines.' });
      const nm = fld(f, 'Sheet name', { placeholder: 'Your own label', value: F(own?.n || ''), maxLength: 30 }), P = [0, 1].map(i => { el('h3', f, { textContent: i ? 'Second point' : 'First point' }); return [fld(f, 'Latitude, longitude', { placeholder: '27 15 00 N, 78 00 00 E', value: own ? own.p[i].t || own.p[i].ll.join(', ') : '' }), fld(f, 'Its grid reference, 8 figures or more', { placeholder: sys === 'dsm' ? 'FJ 1234 5678' : '1234 5678', value: own ? own.p[i].r : '' })] });
      const e = el('p', f, { className: 'gerr' }); e.setAttribute('role', 'alert'); el('button', f, { className: 'wide go', textContent: 'Check and save' }); el('p', f, { className: 'note', textContent: 'Saved on this device only. Do not enter classified details.' });
      const dms = t => Maps.parse(t) || Maps.parse(t.replace(/(\d+)\s+(\d+)\s+(\d+(?:\.\d+)?)\s*([NSEW])/gi, '$1°$2\'$3"$4 '));
      f.onsubmit = ev => { ev.preventDefault(); const p = []; for (const [i, [a, b]] of P.entries()) { const ll = dms(a.value); if (!Array.isArray(ll)) { e.textContent = `${i ? 'Second' : 'First'} point: type latitude and longitude, such as 27 15 00 N, 78 00 00 E or 27.25, 78.00.`; a.focus(); return UI.sfx('deny') } p.push({ ll, r: b.value, t: a.value }) }
        const r = fit(p, sys); if (r.err) { e.textContent = r.err; return UI.sfx('deny') } if (r.fine > 11) { e.textContent = 'Use at least 8 figures in both references. Fewer makes the whole sheet inaccurate.'; return UI.sfx('deny') }
        set[sys].own = { n: nm.value.trim(), p }; save(set); W.close(); draw(); UI.sfx('done'); UI.toast('Sheet saved. The two points agree.') };
      const W = UI.sheet(sys === 'dsm' ? 'Set up my DSM sheet' : 'Fit ESM to my sheet', f);
    }
    draw(); D = UI.sheet(o.title || 'Grid reference', box); setTimeout(() => { if (!inp.parentElement.hidden) inp.focus() }, 60); return D;
  }

  const css = document.createElement('style');
  css.textContent = `.gridsheet{display:grid;gap:14px}.gridsheet [hidden]{display:none!important}.gridsheet .gf{display:grid;gap:5px}.gridsheet label{color:var(--soft);font-size:16px}.gridsheet input{width:100%;min-height:50px}.gridsheet .gin{font:800 32px/1 var(--disp);letter-spacing:.04em;min-height:62px;text-transform:uppercase}.gridsheet .gin::placeholder{color:#7d706a}.gridsheet .gout{display:grid;gap:8px}.gridsheet .gout:empty{display:none}.gridsheet .co{font:800 30px/1 var(--disp);user-select:text;-webkit-user-select:text}.gridsheet .gerr{color:#ffb3a8}.gridsheet .gerr:empty{display:none}.gridsheet .gwarn{color:#ffe2ab;font-size:16px;line-height:1.4}.gridsheet .gact{display:grid;gap:10px}.gridsheet .wide{width:100%}.gridsheet .glead{font:800 27px/1.05 var(--disp);margin-bottom:6px}.gridsheet .go{margin-top:12px}.gridsheet .gact .go{margin-top:0}.gridsheet details>*+*{margin-top:10px}.gridsheet .row{margin-top:10px}.gridsheet h3{font-size:26px;margin-top:6px}.gridsheet button:disabled{opacity:.45}`;
  document.head.append(css);
  return { open, label, load, read, show, fit, split, sheetBox, sheetOf, everest, wgs, zoneOf, cones: CN };
})();
