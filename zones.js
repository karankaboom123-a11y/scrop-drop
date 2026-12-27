// Scrop Drop: the drop zones the user has marked. Kept on this device only (localStorage 'scrop-dz'), never sent.
// One zone: {id, n: name, p: [[lat, lon], ...] corners, c: [lat, lon] impact point, t: saved at}
window.Zones = (() => {
  const KEY = 'scrop-dz', R = Math.PI / 180, ok = z => z && Array.isArray(z.p) && z.p.length > 2 && Array.isArray(z.c);
  const list = () => { try { return (JSON.parse(localStorage.getItem(KEY)) || []).filter(ok) } catch { return [] } };
  const write = L => { try { localStorage.setItem(KEY, JSON.stringify(L)); return true } catch { return false } };
  const put = z => { const L = list(), i = L.findIndex(x => x.id === z.id); i < 0 ? L.push(z) : L[i] = z; return write(L) };
  const remove = id => write(list().filter(z => z.id !== id));
  // meters east and north of a point
  const flat = (p, o) => [(p[1] - o[1]) * 111320 * Math.cos(o[0] * R), (p[0] - o[0]) * 111320], back = (v, o) => [o[0] + v[1] / 111320, o[1] + v[0] / (111320 * Math.cos(o[0] * R))];
  function area(P) { const o = P[0], q = P.map(p => flat(p, o)); let a = 0; q.forEach((v, i) => { const w = q[(i + 1) % q.length]; a += v[0] * w[1] - w[0] * v[1] }); return Math.abs(a / 2) }
  function center(P) {
    const o = P[0], q = P.map(p => flat(p, o)); let a = 0, x = 0, y = 0; q.forEach((v, i) => { const w = q[(i + 1) % q.length], c = v[0] * w[1] - w[0] * v[1]; a += c; x += (v[0] + w[0]) * c; y += (v[1] + w[1]) * c });
    return Math.abs(a) < 1 ? back([q.reduce((s, v) => s + v[0], 0) / q.length, q.reduce((s, v) => s + v[1], 0) / q.length], o) : back([x / 3 / a, y / 3 / a], o);
  }
  // the narrowest box round the corners: length, width and the direction of the long side
  function size(P) {
    const o = P[0], q = P.map(p => flat(p, o)); let best = null;
    q.forEach((v, i) => { const w = q[(i + 1) % q.length], a = Math.atan2(w[1] - v[1], w[0] - v[0]), c = Math.cos(a), s = Math.sin(a), X = q.map(k => k[0] * c + k[1] * s), Y = q.map(k => k[1] * c - k[0] * s), l = Math.max(...X) - Math.min(...X), h = Math.max(...Y) - Math.min(...Y); if (!best || l * h < best.k) best = { k: l * h, l: Math.max(l, h), w: Math.min(l, h), d: ((90 - (l >= h ? a : a + Math.PI / 2) / R) % 180 + 180) % 180 } });
    return best;
  }
  const rect = (c, l, w, brg) => { const a = brg * R, u = [Math.sin(a), Math.cos(a)], v = [Math.cos(a), -Math.sin(a)]; return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([i, j]) => back([u[0] * l / 2 * i + v[0] * w / 2 * j, u[1] * l / 2 * i + v[1] * w / 2 * j], c)) };
  const m = v => v >= 1000 ? (v / 1000).toFixed(2) + ' km' : Math.round(v / 5) * 5 + ' m';
  const words = P => { const s = size(P), a = area(P); return `${m(s.l)} by ${m(s.w)}, long side ${String(Math.round(s.d)).padStart(3, '0')}°, ${a >= 1e5 ? (a / 1e6).toFixed(2) + ' sq km' : Math.round(a / 1e3) / 10 + ' hectares'}` };
  return { list, put, remove, area, center, size, rect, words, flat, back };
})();
