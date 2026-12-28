// Scorp Drop: phone location, and links to Google Maps, Apple Maps and Google Earth.
// Load after ui.js and webphone.js. Nothing is sent anywhere until the user taps one of the links.
window.Maps = (() => {
  const ok = (a, o) => Number.isFinite(a) && Number.isFinite(o) && Math.abs(a) <= 85 && Math.abs(o) <= 180 ? [a, o] : null;
  const f = x => (+x).toFixed(5);

  // ---- parse(text): latitude and longitude from a map link or typed text. Returns [lat, lon], 'short' for a link that hides them, or null
  function parse(t) {
    t = String(t || '').trim(); if (!t) return null;
    try { t = decodeURIComponent(t) } catch {}
    const D = '(-?\\d{1,3}(?:\\.\\d+)?)', P = D + '\\s*,\\s*' + D;
    // degrees, minutes, seconds: 28°36'50"N 77°12'32"E
    const S = '(\\d{1,3})\\s*[°d\\s]\\s*(\\d{1,2}(?:\\.\\d+)?)\\s*[\'’′m\\s]\\s*(?:(\\d{1,2}(?:\\.\\d+)?)\\s*["”″s]*)?\\s*', q = t.match(new RegExp(S + '([NS])[,+\\s]*' + S + '([EW])', 'i'));
    const g = i => (+q[i] + q[i + 1] / 60 + (+q[i + 2] || 0) / 3600) * (/[SW]/i.test(q[i + 3]) ? -1 : 1), dms = q && ok(g(1), g(5));
    if (/(https?:\/\/|geo:|maps\.|earth\.)/i.test(t)) {
      // the pin first, then a searched point, then the middle of the map
      const at = L => { for (const r of L) { const m = t.match(new RegExp(r, 'i')); if (m && ok(+m[1], +m[2]) && (+m[1] || +m[2])) return [+m[1], +m[2]] } };
      return at(['!3d' + D + '!4d' + D, '[?&](?:q|query|ll|sll|daddr|destination|coordinate|center|near|address)=(?:loc:)?' + P, 'geo:' + P, '/(?:search|place|dir)/\\+?' + D + '\\s*,\\s*\\+?' + D]) || dms || at(['@' + P]) || (/goo\.gl|maps\.apple\/|earth\.app/i.test(t) ? 'short' : null);
    }
    if (dms) return dms;
    // decimal degrees, alone or inside a sentence
    const m = t.match(/^(-?\d+(?:\.\d+)?)\s*°?\s*([NS])?\s*[, ]\s*(-?\d+(?:\.\d+)?)\s*°?\s*([EW])?$/i) || t.match(/(-?\d{1,2}\.\d{2,})\s*°?\s*([NS])?\s*[, ]\s*(-?\d{1,3}\.\d{2,})\s*°?\s*([EW])?/i);
    return m ? ok(m[1] * (/s/i.test(m[2]) ? -1 : 1), m[3] * (/w/i.test(m[4]) ? -1 : 1)) : null;
  }

  // ---- the phone's own position. The browser or phone asks the user for permission
  const can = () => !!window.Phone?.place;
  function locate() {
    return new Promise((yes, no) => {
      if (!can()) return no(new Error(UI.hosted ? 'Location does not work inside Claude. Open Scorp Drop at its own web address or in the Android app.' : 'This browser gives no location here. Location needs a secure (https) address.'));
      const was = window.onPlace; window.onPlace = (good, a, o) => { window.onPlace = was; good ? yes([+a, +o]) : no(new Error(a)) }; window.Phone.place();
    });
  }

  // ---- live: the position while it is switched on and the page is in view. It stays on this device.
  // The choice is kept under "scrop-live". Several pages share it: each one listens only while the user sees it
  const live = (() => {
    const K = 'scrop-live', subs = new Set(), S = { on: 0, p: null, hd: null, err: '', busy: 0 }; let id = null, seen = 1;
    const native = () => window.Phone && !window.Phone.web && window.Phone.place;
    const can = () => !UI.hosted && (!!native() || !!navigator.geolocation && window.isSecureContext !== false);
    const pref = () => { try { return JSON.parse(localStorage.getItem(K)) || {} } catch { return {} } }, keep = o => { try { localStorage.setItem(K, JSON.stringify({ ...pref(), ...o })) } catch {} };
    const tell = () => subs.forEach(f => f(S));
    const got = (la, lo, acc, sp, hd) => { S.busy = 0; S.err = ''; S.p = { la, lo, acc, sp: sp || 0, hd: sp > .8 && Number.isFinite(hd) ? hd : null, t: Date.now() }; tell() };
    const bad = e => { S.busy = 0; if (e.code === 1) { S.err = 'Location is blocked. In the phone or browser settings, allow Location for this site, then try again.'; S.on = 0; S.p = null; keep({ on: 0 }); halt() } else S.err = 'No position yet. Go outdoors with a clear sky.'; tell() };
    function run() {
      if (id !== null || !S.on || !seen || document.hidden) return;
      if (native()) { const one = async () => { try { const q = await locate(); got(q[0], q[1], NaN) } catch (e) { bad({ code: 2 }) } }; id = setInterval(one, 6000); one() }
      else id = navigator.geolocation.watchPosition(q => { const c = q.coords; got(c.latitude, c.longitude, c.accuracy, c.speed, c.heading) }, bad, { enableHighAccuracy: true, maximumAge: 2000, timeout: 25000 });
    }
    function halt() { if (id === null) return; native() ? clearInterval(id) : navigator.geolocation.clearWatch(id); id = null }
    // which way the phone points, where it can tell
    let turn = 0; const face = e => { const a = e.webkitCompassHeading ?? (e.absolute && e.alpha !== null ? 360 - e.alpha : null); if (a === null || !S.on) return; S.hd = (a + (screen.orientation?.angle || 0) + 360) % 360; const n = Date.now(); if (n - turn > 90) { turn = n; tell() } };
    const compass = async () => { const D = window.DeviceOrientationEvent; if (!D || compass.on) return; try { if (D.requestPermission && await D.requestPermission() !== 'granted') return } catch { return } compass.on = 1; addEventListener('deviceorientationabsolute', face); addEventListener('deviceorientation', face) };
    const start = () => { if (!can()) return false; if (!S.on) { S.on = 1; S.busy = 1; S.err = '' } keep({ on: 1, asked: 1 }); run(); tell(); return true };
    const stop = () => { S.on = 0; S.p = null; S.hd = null; S.busy = 0; keep({ on: 0, asked: 1 }); halt(); tell() };
    document.addEventListener('visibilitychange', () => document.hidden ? halt() : run());
    addEventListener('storage', e => { if (e.key !== K) return; const o = pref().on; if (o && !S.on && seen) start(); else if (!o && S.on) { S.on = 0; S.p = null; S.busy = 0; halt(); tell() } });
    setInterval(() => S.on && tell(), 5000);
    return { can, start, stop, compass, get: () => S, pref, asked: () => keep({ asked: 1 }), on: f => { subs.add(f); f(S) },
      // the page came into view or left it
      show(v) { seen = v; if (!v) return halt(); if (pref().on && can()) start(); else run() } };
  })();
  // meters and true bearing from a to b, both [lat, lon]
  const way = (a, b) => { const r = Math.PI / 180, x = (b[1] - a[1]) * r * Math.cos((a[0] + b[0]) / 2 * r), y = (b[0] - a[0]) * r; return { m: Math.hypot(x, y) * 6371008, az: (Math.atan2(x, y) / r + 360) % 360 } };
  const km = m => m < 950 ? Math.round(m / 10) * 10 + ' m' : m < 99500 ? (m / 1000).toFixed(m < 9950 ? 2 : 1) + ' km' : Math.round(m / 1000).toLocaleString('en-IN') + ' km';

  const links = (a, o, n) => [
    ['Google Maps', 'Roads, satellite and directions', `https://www.google.com/maps/search/?api=1&query=${f(a)},${f(o)}`],
    ['Apple Maps', 'Opens the app on an iPhone', `https://maps.apple.com/?ll=${f(a)},${f(o)}&q=${encodeURIComponent(n)}&t=h`],
    ['Google Earth', 'The ground in 3D', `https://earth.google.com/web/search/${f(a)},${f(o)}/@${f(a)},${f(o)},0a,6000d,35y,0h,45t,0r`]];

  // ---- open([{n:'DZ', la, lo}], {kml: () => text, file, what}): choose the point, then the map
  function open(pts, o = {}) {
    let i = 0; const box = document.createElement('div'); box.className = 'mapsheet';
    const save = o.kml && !UI.hosted && (!window.Phone || window.Phone.web), el = (t, p, x) => { const e = Object.assign(document.createElement(t), x); p.append(e); return e };
    if (pts.length > 1) { const s = el('div', box, { className: 'seg' }); s.setAttribute('role', 'group'); s.setAttribute('aria-label', 'Point'); pts.forEach((p, k) => { const b = el('button', s, { textContent: p.n }); b.onclick = () => { i = k; draw() } }) }
    const co = el('p', box, { className: 'co' }), gr = el('p', box, { className: 'note' }), L = el('div', box, { className: 'ml' });
    el('p', box, { className: 'warnline', textContent: 'Opening a map sends this point to Google or Apple. Do not use a real operational location.' });
    if (save) { const b = el('button', box, { className: 'wide', textContent: 'Save the 3D file for Google Earth' }); b.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([o.kml()], { type: 'application/vnd.google-earth.kml+xml' })); a.download = o.file || 'scorp-drop.kml'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); UI.toast('Saved. Open the file with Google Earth.') }; el('p', box, { className: 'note', textContent: o.what || '' }) }
    const cp = el('button', box, { className: 'wide', textContent: 'Copy the coordinates' });
    cp.onclick = async () => { const p = pts[i], t = `${f(p.la)}, ${f(p.lo)}`; try { window.Phone ? await window.Phone.copy(t) : await navigator.clipboard.writeText(t); UI.toast('Copied.') } catch { UI.toast('Copying was blocked here.', { bad: 1 }) } };
    function draw() {
      const p = pts[i]; box.querySelectorAll('.seg>button').forEach((b, k) => b.setAttribute('aria-pressed', k === i)); co.textContent = `${f(p.la)}, ${f(p.lo)}`; gr.textContent = window.Grid?.label(p.la, p.lo) || ''; L.textContent = '';
      for (const [n, s, u] of links(p.la, p.lo, p.n)) { const a = el('a', L, { className: 'btn', href: u, target: '_blank', rel: 'noopener noreferrer' }); el('b', a, { textContent: n }); el('span', a, { textContent: s }) }
    }
    draw(); return UI.sheet('Open in a map app', box);
  }

  // ---- small helpers to write a Google Earth file. Points are [lat, lon, metres above ground]
  const x = s => String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])), co = p => `${(+p[1]).toFixed(6)},${(+p[0]).toFixed(6)},${Math.max(0, p[2] || 0).toFixed(0)}`;
  const kml = {
    // color is aabbggrr
    // the height rule: on the ground, above the ground, or above sea level
    line: (n, L, c, w = 3, mode = L.some(p => p[2]) ? 'relativeToGround' : 'clampToGround', curtain = 0) => `<Placemark><name>${x(n)}</name><Style><LineStyle><color>${c}</color><width>${w}</width></LineStyle><PolyStyle><color>33${c.slice(2)}</color></PolyStyle></Style><LineString>${curtain ? '<extrude>1</extrude>' : ''}<tessellate>1</tessellate><altitudeMode>${mode}</altitudeMode><coordinates>${L.map(co).join(' ')}</coordinates></LineString></Placemark>`,
    pin: (n, p, d = '') => `<Placemark><name>${x(n)}</name><description>${x(d)}</description><Point>${p[2] ? '<extrude>1</extrude><altitudeMode>relativeToGround</altitudeMode>' : ''}<coordinates>${co(p)}</coordinates></Point></Placemark>`,
    file: (n, d, parts) => `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(n)}</name><description>${x(d)}</description>\n${parts.join('\n')}\n</Document></kml>\n`
  };

  const css = document.createElement('style');
  css.textContent = `.mapsheet{display:grid;gap:12px}.mapsheet .co{font:800 30px/1 var(--disp);font-variant-numeric:tabular-nums;user-select:text;-webkit-user-select:text}.mapsheet .ml{display:grid;gap:10px}.mapsheet .ml a{display:grid;justify-content:stretch;text-align:start;gap:2px;min-height:66px;padding:10px 18px}.mapsheet .ml b{font:800 25px/1.05 var(--disp)}.mapsheet .ml span{font-weight:400;font-size:16px;color:var(--soft)}.mapsheet .wide{width:100%}.mapsheet .warnline{color:#ffe2ab;font-size:16px;line-height:1.4}.mapsheet .note{font-size:15px;margin-top:-4px}.mapsheet .note:empty{display:none}`;
  document.head.append(css);
  return { parse, can, locate, live, way, km, links, open, kml };
})();
