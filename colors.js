// Colors for the jumper and the canopy, picked in ra1.html and worn in the lessons and on the home screen too. For looks only.
// Saved as scrop-colors: {u: jumper, c: canopy}, numbers in LIST. 0 leaves the model exactly as it was made.
window.Colors = (() => {
  const KEY = 'scrop-colors', N = [24, 24, 24, 18, 22, 20], SIZE = [92, 66, 52, 46, 26, 18];
  // u: ground of the pattern, then six patches. g: straps, container and rucksack. w: canopy. b: the room behind it
  const LIST = [
    { n: 'Field', u: ['#9a8c69', '#6d7048', '#b3a582', '#565d3b', '#7a5637', '#c4b893', '#33342a'], g: '#7a7a5e', w: '#a7aca9', b: '#5d5a3c' },
    { n: 'Desert', u: ['#b79a6c', '#a2835a', '#cdb58a', '#8f734d', '#7d5a3a', '#dcc9a2', '#5e4a35'], g: '#9c8259', w: '#d0b684', b: '#8a6330' },
    { n: 'Forest', u: ['#4f5a34', '#3c4a2b', '#6b7145', '#2f3a24', '#5a4229', '#7f8455', '#1f261b'], g: '#4c5636', w: '#66774a', b: '#2f5a38' },
    { n: 'Night', u: ['#2f343c', '#22272e', '#40464f', '#181b20', '#353a41', '#515863', '#0f1114'], g: '#343941', w: '#444c59', b: '#2c3f66' },
    { n: 'Snow', u: ['#d6dada', '#c0c7c9', '#eceeed', '#a7b1b4', '#8c989c', '#f6f7f6', '#5f6a6d'], g: '#c6cbca', w: '#eceff0', b: '#5d7f92' },
    { n: 'Sea', u: ['#3f5a6b', '#2f4757', '#5b7a8b', '#233845', '#47606a', '#7d98a5', '#16242d'], g: '#3d5361', w: '#4c86a8', b: '#1d5c7c' },
    { n: 'Clay', u: ['#8f5a41', '#744431', '#ab7758', '#5c3527', '#6a4a36', '#c4957a', '#36211a'], g: '#7a4c38', w: '#c0562c', b: '#96401c' },
    { n: 'Claret', u: ['#5b4a48', '#6f2136', '#776461', '#3c2f2f', '#4c3633', '#94807b', '#231a1b'], g: '#58313a', w: '#a01f43', b: '#8c1d3a' }
  ];
  let now = { u: 0, c: 0 };
  const read = () => { try { const o = JSON.parse(localStorage.getItem(KEY)) || {}; for (const k of ['u', 'c']) now[k] = LIST[o[k]] ? +o[k] : 0 } catch {} return now };
  read();

  // the pattern: soft-edged patches that repeat without a seam
  function pattern(c, i) {
    const g = c.getContext('2d'), w = c.width, h = c.height, k = w / 1024, p = LIST[i].u; let s = 77 + i;
    const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
    g.fillStyle = p[0]; g.fillRect(0, 0, w, h);
    for (let q = 0; q < 6; q++) {
      g.fillStyle = p[q + 1];
      for (let j = 0; j < N[q]; j++) {
        const x = rn() * w, y = rn() * h, r = SIZE[q] * k * (.6 + rn() * .8), P = Array.from({ length: 11 }, (_, a) => { const t = a / 11 * 6.283, z = r * (.45 + rn() * .8); return [x + Math.cos(t) * z * 1.5, y + Math.sin(t) * z * .75] });
        for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
          g.beginPath();
          for (let a = 0; a <= 11; a++) { const A = P[a % 11], B = P[(a + 1) % 11], mx = (A[0] + B[0]) / 2 + ox, my = (A[1] + B[1]) / 2 + oy; a ? g.quadraticCurveTo(A[0] + ox, A[1] + oy, mx, my) : g.moveTo(mx, my) }
          g.fill();
        }
      }
    }
    for (let j = 0; j < 26000 * k; j++) { g.fillStyle = rn() < .5 ? `rgba(0,0,0,${.16 * rn()})` : `rgba(255,255,240,${.1 * rn()})`; g.fillRect(rn() * w, rn() * h, 1 + rn() * 2, 1 + rn() * 2) }
    return c;
  }
  const canvas = (i, n) => { const c = document.createElement('canvas'); c.width = c.height = n; return pattern(c, i) };
  const lin = h => new THREE.Color(h).convertSRGBToLinear(), lum = (r, g, b) => .3 * r + .59 * g + .11 * b;

  // the light model of the lessons and the home screen. tex: its uniform picture, sets: lists of {G, m, tag} from parse()
  const first = new WeakMap();
  function dress(tex, sets) {
    if (!first.has(tex)) first.set(tex, tex.image);
    const img = first.get(tex);
    if (tex.dressed !== now.u && (now.u || tex.dressed)) { tex.image = now.u ? canvas(now.u, 512) : img; tex.needsUpdate = true }
    tex.dressed = now.u;
    for (const q of sets.flat()) {
      const i = q.tag === 'cl' ? now.c : q.tag === 'ruck' ? now.u : 0, a = q.G.attributes.color;
      if (!a || (q.G.dressed || 0) === i) continue;
      q.G.dressed = i;
      if (!first.has(q.G)) first.set(q.G, a.array.slice());
      const o = first.get(q.G);
      if (!i) a.array.set(o);
      else {                                                                        // light and dark places stay, only the color changes
        const c = lin(q.tag === 'cl' ? LIST[i].w : LIST[i].g); let m = 0;
        for (let k = 0; k < o.length; k += 3) m += lum(o[k], o[k + 1], o[k + 2]);
        m /= o.length / 3;
        if (m < .1 || m > .4) continue;                                             // black parts stay black, and patterned ones follow the picture above
        for (let k = 0; k < o.length; k += 3) { const f = Math.min(1.7, Math.max(.25, lum(o[k], o[k + 1], o[k + 2]) / m)); a.array[k] = c.r * f; a.array[k + 1] = c.g * f; a.array[k + 2] = c.b * f }
      }
      a.needsUpdate = true;
    }
  }
  // the pages of the app are separate frames: a new pick reaches the others through the saved data
  const watch = f => addEventListener('storage', e => { if (e.key === KEY || e.key === null) { read(); f() } });
  return { LIST, now, pattern, canvas, lin, dress, watch, set(k, i) { now[k] = i; try { localStorage.setItem(KEY, JSON.stringify(now)) } catch {} } };
})();
