// Keeps the app usable without internet after the first visit. Map tiles and winds always come fresh.
// Change V with every release, or phones may keep old files.
const V = 'sd16';
const P = ['./', 'index.html', 'ui.css', 'ui.js', 'maps.js', 'grid.js', 'zones.js', 'menu3d.js', 'film.js', 'cloth.js', 'gait.js', 'craft.js', 'colors.js', 'runin.js', 'logger.html', 'harp.html', 'webphone.js', 'sticks.html', 'plan.html', 'checks.html', 'kit.html', 'ra1.html', 'class/index.html', 'class/sim.js', 'class/world.js', 'class/scenes.js', 'manifest.json', 'icon.png', 'logo.svg', 'poster.jpg', 'map/index.json', 'map/world.json',
  'jumper.json', 'ra1-folds.jpg', 'sky-high.jpg', 'sky-low.jpg', 'kit-items.png', 'film-poster.jpg', 'film-chapters.jpg',
  ...['plan', 'harp', 'sticks', 'route', 'kit', 'checklist', 'ra1', 'class', 'training'].map(f => 'pic-' + f + '.jpg'),
  ...['ra1.json', 'ra1-far.json', 'h.json', 't0.jpg', 't1.jpg', 't2.jpg', 't3.jpg', 't5.jpg', 'near.jpg', 'land.jpg', 'cl0.png', 'cl3.png'].map(f => 'class/a/' + f)];
const LIB = ['https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.min.js'];
// fixed files from other sites: the 3D library (pinned version) and the fonts
const FIXED = u => u.href.startsWith('https://cdn.jsdelivr.net/npm/three@0.128.0/') || u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com';

addEventListener('install', e => e.waitUntil(caches.open(V).then(c => Promise.all([c.addAll(P), ...LIB.map(u => c.add(u).catch(() => {}))])).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.endsWith('.mp4')) return;
  const keep = r => { if (r.ok || r.type === 'opaque') { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c)).catch(() => {})) } return r };
  if (FIXED(u)) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(keep)));
  else if (u.origin === location.origin) e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request, { ignoreSearch: true })));
});