// Scrop Drop: phone location, and links to Google Maps, Apple Maps and Google Earth.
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
      if (!can()) return no(new Error(UI.hosted ? 'Location does not work inside Claude. Open Scrop Drop at its own web address or in the Android app.' : 'This browser gives no location here. Location needs a secure (https) address.'));
      const was = window.onPlace; window.onPlace = (good, a, o) => { window.onPlace = was; good ? yes([+a, +o]) : no(new Error(a)) }; window.Phone.place();
    });
  }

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
    if (save) { const b = el('button', box, { className: 'wide', textContent: 'Save the 3D file for Google Earth' }); b.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([o.kml()], { type: 'application/vnd.google-earth.kml+xml' })); a.download = o.file || 'scrop-drop.kml'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); UI.toast('Saved. Open the file with Google Earth.') }; el('p', box, { className: 'note', textContent: o.what || '' }) }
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
  return { parse, can, locate, links, open, kml };
})();
