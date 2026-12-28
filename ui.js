// Scorp Drop design kit: sound, touch feedback, dials, sheets. Load in <head> after ui.css, before the page script.
// It never reads or writes a page's saved data. Its own settings live under "scrop-ui".
window.UI = (() => {
  const doc = document, root = doc.documentElement, reduce = matchMedia('(prefers-reduced-motion:reduce)');
  let shell = null; try { if (parent !== self && parent.SCROP) shell = parent } catch {}
  if (shell) root.classList.add('in');
  // inside Claude there is no location, download or share, so pages leave the recorder out there
  const hosted = !!window.claude || !!shell?.UI?.hosted || /(^|\.)(claude\.ai|claudeusercontent\.com)$/.test(location.hostname) || [...(location.ancestorOrigins || [])].some(o => /claude\.ai$|claudeusercontent\.com$/.test(o));
  const set = { snd: 1, hap: 1, film: 1 }; try { Object.assign(set, JSON.parse(localStorage.getItem('scrop-ui')) || {}) } catch {}
  const boss = () => { try { return shell?.UI || null } catch { return null } };
  const opt = () => boss()?.set || set;
  const saveOpt = (k, v) => { opt()[k] = v; try { localStorage.setItem('scrop-ui', JSON.stringify(opt())) } catch {} };

  // ---- sound: everything is made here, there are no sound files
  let ac = null, out = null, noise = null, windN = null, lastT = 0;
  const ctx = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; ac = new A(); out = ac.createGain(); out.gain.value = .5; out.connect(ac.destination); noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1 } if (ac.state === 'suspended') ac.resume().catch(() => {}); return ac };
  const tone = (f, f2, t, g, type = 'sine', at = 0) => { const o = ac.createOscillator(), a = ac.createGain(), n = ac.currentTime + at; o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), n + t); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(.0004, n + t); o.connect(a).connect(out); o.start(n); o.stop(n + t + .02) };
  const hiss = (f, q, t, g, at = 0, f2 = f) => { const s = ac.createBufferSource(), b = ac.createBiquadFilter(), a = ac.createGain(), n = ac.currentTime + at; s.buffer = noise; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(f2, n + t); a.gain.setValueAtTime(g, n); a.gain.exponentialRampToValueAtTime(.0004, n + t); s.connect(b).connect(a).connect(out); s.start(n, Math.random()); s.stop(n + t + .02) };
  const SND = {
    tick() { hiss(3200, 2, .022, .30); tone(420, 210, .03, .10) },
    detent() { hiss(4600, 5, .012, .16) },
    move() { hiss(1700, 2, .035, .20) },
    ok() { tone(150, 62, .13, .42); hiss(1500, 1.2, .05, .26); hiss(2900, 3, .03, .18, .05) },
    latch() { hiss(2300, 3, .02, .32); tone(230, 120, .05, .22, 'triangle', .035); hiss(3600, 4, .018, .24, .04) },
    unlatch() { hiss(1500, 3, .025, .22); tone(150, 90, .05, .15, 'triangle') },
    back() { tone(170, 80, .08, .24); hiss(900, 1.5, .05, .16) },
    deny() { tone(118, 104, .09, .24, 'square'); tone(98, 88, .12, .22, 'square', .11) },
    drop() { hiss(500, .7, .5, .5, 0, 2600); tone(90, 40, .4, .2) },
    open() { hiss(2600, .6, .26, .6, 0, 260); tone(70, 44, .32, .5, 'sine', .16) },
    done() { tone(392, 392, .16, .16, 'triangle'); tone(587, 587, .3, .16, 'triangle', .12) }
  };
  const HAP = { tick: 6, detent: 3, move: 4, ok: 18, latch: 12, unlatch: 8, back: 8, deny: [18, 40, 18], drop: 30, open: [40, 30, 60], done: [14, 50, 24] };
  function sfx(n = 'tick') {
    const b = boss(); if (b) return b.sfx(n);
    const now = performance.now(); if (n === 'detent' && now - lastT < 28) return; lastT = now;
    if (set.hap && navigator.userActivation?.hasBeenActive) try { navigator.vibrate?.(HAP[n] || 6) } catch {}
    if (set.snd && ctx()) try { SND[n]?.() } catch {}
  }
  // rushing air, 0 to 1. Pass 0 to stop
  function wind(v) {
    const b = boss(); if (b) return b.wind(v);
    if (!set.snd) v = 0; if (!v && !windN) return; if (!ctx()) return;
    if (!windN) { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.Q.value = .5; g.gain.value = 0; s.connect(f).connect(g).connect(out); s.start(); windN = { f, g } }
    windN.g.gain.setTargetAtTime(v * .34, ac.currentTime, .25); windN.f.frequency.setTargetAtTime(240 + v * 900, ac.currentTime, .25)
  }

  // ---- automatic feedback for every key, checkbox and slider. data-sfx="name" picks another sound, data-sfx="" is silent
  doc.addEventListener('click', e => { const b = e.target.closest?.('button,.btn,summary,a[href]'); if (b && !b.disabled) { const n = b.dataset.sfx ?? (b.classList.contains('go') ? 'ok' : 'tick'); n && sfx(n) } }, true);
  doc.addEventListener('change', e => { if (e.target.type === 'checkbox') sfx(e.target.checked ? 'latch' : 'unlatch'); else if (e.target.tagName === 'SELECT') sfx('tick') }, true);
  let rv = null; doc.addEventListener('input', e => { const t = e.target; if (t.type !== 'range') return; const k = Math.round((t.value - t.min) / ((t.max || 100) - t.min || 1) * 20); if (k !== rv) { rv = k; sfx('detent') } }, true);
  doc.addEventListener('keydown', e => { if (e.key === 'Escape' && shell && !doc.querySelector('dialog[open]') && !e.defaultPrevented) { try { shell.SCROP.home() } catch {} } });

  // ---- one-of-many selector: <div class="seg"><button aria-pressed>. The lit block follows by itself
  const segs = new WeakSet();
  function seg(el) {
    if (segs.has(el)) return; segs.add(el);
    let th = null;
    const put = () => {
      if (!th || !th.isConnected) { th = doc.createElement('span'); th.className = 'thumb'; th.setAttribute('aria-hidden', 'true'); el.append(th) }
      const on = [...el.children].find(b => b !== th && (b.getAttribute('aria-pressed') === 'true' || ['true', 'page'].includes(b.getAttribute('aria-current'))) && !b.hidden);
      th.style.display = on ? '' : 'none'; if (!on || !on.offsetWidth) return;
      th.style.width = on.offsetWidth + 'px'; th.style.transform = `translateX(${on.offsetLeft}px)`;
      if (el.scrollWidth > el.clientWidth + 2) { const to = on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; if (Math.abs(el.scrollLeft - to) > 4) el.scrollTo({ left: to, behavior: reduce.matches ? 'auto' : 'smooth' }) }
    };
    let q = 0; const ask = () => { if (!q) q = requestAnimationFrame(() => { q = 0; put() }) };
    new MutationObserver(m => { if (m.some(x => x.target !== th && !(x.type === 'childList' && [...x.addedNodes, ...x.removedNodes].every(n => n === th)))) ask() }).observe(el, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current', 'hidden'] });
    new ResizeObserver(ask).observe(el); doc.fonts?.ready.then(ask); ask()
  }
  const scan = r => { if (r.matches?.('.seg')) seg(r); r.querySelectorAll?.('.seg').forEach(seg) };
  const boot = () => { scan(doc.body); new MutationObserver(m => m.forEach(x => x.addedNodes.forEach(n => n.nodeType === 1 && scan(n)))).observe(doc.body, { childList: true, subtree: true }) };
  doc.body ? boot() : doc.addEventListener('DOMContentLoaded', boot);

  // ---- hold to confirm. Works with touch, mouse, Enter and Space. Screen readers get "activate twice"
  function hold(b, fn, ms = 750) {
    b.classList.add('hold'); b.dataset.sfx = ''; let t0 = 0, raf = 0, fired = 0, arm = 0;
    const name = b.textContent.trim(); if (!b.getAttribute('aria-label')) b.setAttribute('aria-label', name + '. Press and hold to confirm');
    const stop = () => { cancelAnimationFrame(raf); t0 = 0; b.style.setProperty('--h', 0) };
    const run = n => { const k = Math.min(1, (n - t0) / ms); b.style.setProperty('--h', k); if (k * 6 % 1 < .12) sfx('detent'); if (k >= 1) { fired = 1; stop(); sfx('ok'); fn() } else raf = requestAnimationFrame(run) };
    const start = () => { if (t0 || b.disabled) return; fired = 0; t0 = performance.now(); raf = requestAnimationFrame(run) };
    b.addEventListener('pointerdown', e => { if (!e.button) start() }); for (const n of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(n, () => { if (t0 && !fired) { stop(); toast('Keep holding to confirm.') } });
    b.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) start() } }); b.addEventListener('keyup', () => t0 && !fired && stop());
    b.addEventListener('contextmenu', e => e.preventDefault());
    b.addEventListener('click', e => { e.preventDefault(); if (e.detail === 0 && !fired && !t0) { if (performance.now() - arm < 5000) { arm = 0; fn() } else { arm = performance.now(); toast('Activate again to confirm.') } } })
  }

  // ---- toast(text, {bad, act:'Undo', fn, ms})
  function toast(text, o = {}) {
    let w = doc.getElementById('toasts'); if (!w) { w = doc.createElement('div'); w.id = 'toasts'; w.setAttribute('role', 'status'); w.setAttribute('aria-live', 'polite'); doc.body.append(w) }
    const top = [...doc.querySelectorAll('dialog[open]')].pop() || doc.body; if (top === doc.body ? w.parentNode !== top : !top.contains(w)) top.append(w); // an open sheet covers everything else
    while (w.children.length > 1) w.firstChild.remove();
    const d = doc.createElement('div'), s = doc.createElement('span'); if (o.bad) { d.className = 'bad'; sfx('deny') } s.textContent = text; d.append(s);
    const off = () => { d.classList.add('off'); setTimeout(() => d.remove(), 220) };
    if (o.act) { const b = doc.createElement('button'); b.textContent = o.act; b.onclick = () => { off(); o.fn?.() }; d.append(b) }
    w.append(d); setTimeout(off, o.ms || (o.act ? 8000 : 3400)); return off
  }

  // ---- sheet(title, contentNodeOrHtml) returns the dialog. Html must already be escaped. Closes with the X, Escape or a tap outside
  function sheet(title, content, onclose) {
    const d = doc.createElement('dialog'), h = doc.createElement('header'), t = doc.createElement('h2'), x = doc.createElement('button'), b = doc.createElement('div');
    d.className = 'sheet'; t.textContent = title; x.className = 'icon'; x.textContent = '✕'; x.setAttribute('aria-label', 'Close'); x.dataset.sfx = 'back'; h.append(t, x); d.setAttribute('aria-label', title);
    typeof content === 'string' ? b.innerHTML = content : b.append(content); d.append(h, b); doc.body.append(d);
    x.onclick = () => d.close(); d.addEventListener('click', e => { if (e.target === d) d.close() }); d.addEventListener('close', () => { onclose?.(); const w = doc.getElementById('toasts'); if (w && d.contains(w)) doc.body.append(w); d.remove() }); d.showModal(); sfx('move'); return d
  }

  // ---- roll(el, text): counts the numbers in a reading up or down to the new ones
  const rolls = new WeakMap();
  function roll(el, text, ms = 420) {
    text = String(text); const R = /-?\d[\d,]*(\.\d+)?/g, was = el.textContent, a = was.match(R), b = text.match(R); cancelAnimationFrame(rolls.get(el));
    if (reduce.matches || doc.hidden || !a || !b || a.length !== b.length || was === text) { el.textContent = text; return }
    const n = s => +s.replace(/,/g, ''), t0 = performance.now(), step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3; if (k >= 1) { el.textContent = text; return } let i = 0; el.textContent = text.replace(R, m => { const x = n(a[i]), y = n(b[i++]), dp = (m.split('.')[1] || '').length, v = (x + (y - x) * e).toFixed(dp); return m.includes(',') ? (+v).toLocaleString('en-US', { minimumFractionDigits: dp }) : v }); rolls.set(el, requestAnimationFrame(step)) }; rolls.set(el, requestAnimationFrame(step))
  }

  // ---- flip(parent, change): children with data-key glide to their new places after change() runs
  function flip(p, change, ms = 340) {
    const at = () => new Map([...p.querySelectorAll('[data-key]')].map(e => [e.dataset.key, e.getBoundingClientRect()])), a = at(); change(); if (reduce.matches) return;
    p.querySelectorAll('[data-key]').forEach(e => { const o = a.get(e.dataset.key), n = e.getBoundingClientRect(); if (!o) e.animate([{ opacity: 0, transform: 'scale(.9)' }, {}], { duration: ms, easing: 'cubic-bezier(.16,1,.3,1)' }); else if (Math.abs(o.x - n.x) + Math.abs(o.y - n.y) > 1) e.animate([{ transform: `translate(${o.x - n.x}px,${o.y - n.y}px)` }, {}], { duration: ms, easing: 'cubic-bezier(.16,1,.3,1)' }) })
  }

  // ---- dial(el, {max, step, label, unit, zones:[[from,to,color]], sweep}) draws an altimeter face in el. set(v) swings the needle
  function dial(el, o) {
    const { max = 25000, step = max / 10, sweep = 360, label = '', unit = 'ft', zones = [], fmt = v => Math.round(v).toLocaleString('en-US'), num = v => v / 1000 } = o, a0 = sweep === 360 ? 0 : -sweep / 2, A = v => a0 + v / max * sweep, P = (r, d) => { const t = (d - 90) * Math.PI / 180; return [(100 + r * Math.cos(t)).toFixed(2), (100 + r * Math.sin(t)).toFixed(2)] };
    let s = `<circle cx="100" cy="100" r="99" fill="#070506"/><circle cx="100" cy="100" r="97.5" fill="none" stroke="#4a3f3f" stroke-width="3"/>`;
    for (const [f, t, c] of zones) { const x = A(f), y = Math.min(A(t), x + 359.9); s += `<path d="M${P(90, x)}A90 90 0 ${y - x > 180 ? 1 : 0} 1 ${P(90, y)}" fill="none" stroke="${c}" stroke-width="7"/>` }
    const n = Math.round(max / step); for (let i = 0; i < n * 5 + (sweep < 360 ? 1 : 0); i++) { const d = A(i * step / 5), M = i % 5 === 0; s += `<path d="M${P(M ? 76 : 82, d)}L${P(88, d)}" stroke="#f4ede3" stroke-width="${M ? 3 : 1.2}" opacity="${M ? 1 : .6}"/>`; if (M) { const q = P(63, d); s += `<text x="${q[0]}" y="${+q[1] + 7}" font-size="21">${num(i * step / 5)}</text>` } }
    s += `<text class="v" x="100" y="${sweep < 360 ? 186 : 135}" font-size="${sweep < 360 ? 19 : 22}"></text><text x="100" y="147" font-size="12" style="fill:#bfb2a9">${sweep < 360 ? '' : unit}</text><text x="100" y="72" font-size="12" style="fill:#bfb2a9">${label}</text><g class="n"><path d="M97 116L98.6 22L100 14L101.4 22L103 116Z" fill="#f4ede3"/><path d="M95.5 100h9v18h-9z" fill="#8c1d3a"/></g><circle cx="100" cy="100" r="7" fill="#f4ede3"/><circle cx="100" cy="100" r="2.5" fill="#0e0b0c"/>`;
    const g = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); g.setAttribute('viewBox', '0 0 200 200'); g.setAttribute('class', 'dial'); g.setAttribute('role', 'img'); g.innerHTML = s; el.replaceChildren(g);
    const N = g.querySelector('.n'), T = g.querySelector('.v'); let v = 0, to = 0, vel = 0, raf = 0, last = 0;
    const paint = () => { N.setAttribute('transform', `rotate(${A(v)} 100 100)`); T.textContent = fmt(Math.abs(v - to) < max / 2000 ? to : v) };
    const run = t => { const dt = Math.min(.04, (t - last) / 1000 || .016); last = t; vel += ((to - v) * 60 - vel * 11) * dt; v += vel * dt; if (Math.abs(to - v) < max / 5000 && Math.abs(vel) < max / 500) { v = to; vel = 0; raf = 0; paint(); return } paint(); raf = requestAnimationFrame(run) };
    const api = { set(x, now) { to = Math.max(0, Math.min(max, +x || 0)); g.setAttribute('aria-label', `${label || 'Dial'}: ${fmt(to)} ${unit}`); if (now || reduce.matches) { v = to; vel = 0; paint() } else if (!raf) { last = 0; raf = requestAnimationFrame(run) } }, get value() { return to } }; api.set(o.value || 0, 1); return api
  }

  // ---- move the focus with a gamepad or arrow keys: nudge('up'|'down'|'left'|'right')
  function nudge(dir) {
    const h = dir === 'left' || dir === 'right', s = dir === 'left' || dir === 'up' ? -1 : 1, scope = [...doc.querySelectorAll('dialog[open]')].pop() || doc, L = [...scope.querySelectorAll('button:not(:disabled),a[href],input:not([type=file]):not(:disabled),select,textarea,summary,[tabindex="0"]')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden'), c = doc.activeElement && L.includes(doc.activeElement) ? doc.activeElement : null; if (!L.length) return; if (!c) { L[0].focus(); return sfx('move') }
    if (h && c.type === 'range') { c[s > 0 ? 'stepUp' : 'stepDown'](); c.dispatchEvent(new Event('input', { bubbles: true })); return }
    const r = c.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2; let best = null, bd = 1e9; for (const e of L) { if (e === c) continue; const q = e.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy, m = (h ? dx : dy) * s, o = Math.abs(h ? dy : dx); if (m < 6) continue; const d = m + o * 2.4; if (d < bd) { bd = d; best = e } } if (best) { best.focus({ focusVisible: true }); best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); sfx('move') }
  }

  const bump = (el, c = 'hit') => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); setTimeout(() => el.classList.remove(c), 320) };
  const go = id => { try { if (shell) return shell.SCROP.go(id) } catch {} };
  return { sfx, wind, seg, hold, toast, sheet, roll, flip, dial, nudge, bump, go, hosted, set, saveOpt, opt, get still() { return reduce.matches }, get inShell() { return !!shell } }
})();
