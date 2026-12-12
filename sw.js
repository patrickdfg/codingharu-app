/* 코딩하루 앱 서비스 워커.
 *  - /v/ 아래 주소는 잠긴 교안을 받아 그 자리에서 풀어 돌려준다(풀린 내용은 어디에도 저장하지 않는다).
 *  - 앱 껍데기(로그인 화면·아이콘)만 저장해 설치 가능하게 한다.
 *  - 교안은 오프라인 저장을 하지 않는다. 열 때마다 최신 잠긴 파일을 새로 받는다.
 */
importScripts('core.js');

var BASE = new URL('./', self.location.href);
var SHELL_CACHE = 'codingharu-shell-23';
var SHELL = ['./', 'index.html', 'core.js', 'inject.js', 'record.js', 'report.js', 'login.html', 'record-config.json', 'manifest.webmanifest',
  'learning.js', 'pets.html', 'pets.js', 'pets.css', 'pet-kit.js', 'pet-companion.js', 'pet-badges-admin.js', 'pets/catalog.json',
  'home-friends.css', 'home-friends.js', 'characters/cast.json', 'characters/episodes.json', 'characters/poses.json', 'characters/world.webp', 'characters/friends.webp', 'characters/maru.webp', 'characters/poses/maru.webp', 'characters/nuri.webp', 'characters/poses/nuri.webp', 'characters/tori.webp', 'characters/poses/tori.webp', 'characters/lumi.webp', 'characters/poses/lumi.webp', 'characters/coco.webp', 'characters/poses/coco.webp', 'characters/mongi.webp', 'characters/poses/mongi.webp',
  'home.css', 'home-extra.css', 'home-prove.css', 'home-pages.css', 'home-pages.js', 'home.js', 'home-prove.js', 'home-gallery.js', 'home-scene.js', 'level-test.html', 'level-test.js', 'vendor/three/three.module.min.js', 'vendor/three/three.core.min.js',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/icon-180.png'];

var TYPES = {
  html: 'text/html; charset=utf-8', css: 'text/css; charset=utf-8',
  js: 'text/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', webp: 'image/webp', ico: 'image/x-icon', mp3: 'audio/mpeg',
  mp4: 'video/mp4', pdf: 'application/pdf', woff2: 'font/woff2', woff: 'font/woff',
  txt: 'text/plain; charset=utf-8', webmanifest: 'application/manifest+json'
};

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(SHELL_CACHE).then(function (c) {
    return c.addAll(SHELL.map(function (p) { return new Request(p, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf('codingharu-shell-') === 0 && k !== SHELL_CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== BASE.origin || url.pathname.indexOf(BASE.pathname) !== 0) return;
  var rel = decodeURIComponent(url.pathname.slice(BASE.pathname.length));
  if (Date.now() >= Date.parse('2026-12-14T00:00:00+09:00') && req.mode === 'navigate' && (rel === 'v' || rel.startsWith('v/'))) {
    e.respondWith(Response.redirect(['codemaru.kr', 'www.codemaru.kr'].includes(self.location.hostname) ? 'https://codingai.kr/gb' : 'https://codemaru.kr/gb', 302));
    return;
  }
  if (rel.indexOf('v/') === 0 || rel === 'v') { e.respondWith(lesson(req, rel.slice(2))); return; }
  var shell = rel === '' || SHELL.indexOf(rel) >= 0;
  if (shell) e.respondWith(shellFetch(req));
  // content/·version.json·crypt.json·check.enc 은 가로채지 않는다 → 항상 네트워크
});

// 껍데기: 네트워크 먼저(고치면 바로 반영), 안 되면 저장본
async function shellFetch(req) {
  var cache = await caches.open(SHELL_CACHE);
  try {
    var r = await fetch(req, { cache: 'no-cache' });
    if (r.ok) cache.put(req, r.clone()).catch(function () {});
    return r;
  } catch (err) {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}

function redirect(to) { return Response.redirect(new URL(to, BASE).href, 302); }
function page(status, title, body) {
  return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex,nofollow"><title>' + title + '</title>' +
    '<body style="font:18px/1.6 sans-serif;padding:40px 24px;text-align:center;color:#0056d2">' +
    '<h1>' + title + '</h1><p>' + body + '</p><p><a href="' + BASE.pathname + '">처음 화면으로</a></p></body>',
    { status: status, headers: { 'Content-Type': TYPES.html, 'Cache-Control': 'no-store' } });
}

var metaCache = null, metaAt = 0;
async function meta() {
  if (metaCache && Date.now() - metaAt < 30000) return metaCache;
  metaCache = await CHCore.getJSON(BASE.href, 'crypt.json');
  metaAt = Date.now();
  return metaCache;
}

async function homeLesson(req, path, nav, key) {
  var buf;
  try {
    buf = await CHCore.getBuf(BASE.href, 'content/' + await CHCore.nameFor('home/' + path, await meta()));
  } catch (err) {
    if (err && err.status === 404) return nav ? page(403, '학원에서 여는 수업이에요', '이 수업은 학원에서 선생님과 함께 열어요. 집에서는 선생님이 열어 둔 수업만 연습할 수 있어요.') : new Response('', { status: 404 });
    return nav ? page(503, '교안을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요.') : Response.error();
  }
  var plain;
  try { plain = await CHCore.decrypt(key, buf); }
  catch (err) {   // 집 연습 열쇠가 바뀌었다 → 버리고 다시 로그인
    await CHCore.forgetHomeKey().catch(function () {});
    return nav ? redirect('./?home=1') : new Response('', { status: 401 });
  }
  return respond(path, plain);
}

async function lesson(req, path) {
  var nav = req.mode === 'navigate';
  if (path === '' || path.slice(-1) === '/') path += 'index.html';

  // 교안이 스스로 하려는 일 가운데 이 앱에서는 필요 없는 것
  if (path === 'sw.js') return new Response('', { status: 404 });
  if (path === 'manifest.webmanifest') return shellFetch(new Request(new URL('manifest.webmanifest', BASE).href));
  if (path === 'assets/install.js')
    return new Response('/* 앱 안에서는 쓰지 않음 */', { headers: { 'Content-Type': TYPES.js } });
  if (path === 'assets/install.css')   // 빌드에서 빼는 파일. 교안 651쪽이 부르므로 404 대신 빈 스타일을 준다
    return new Response('/* 앱 안에서는 쓰지 않음 */', { headers: { 'Content-Type': TYPES.css } });

  var key, homeKey = null;
  try { key = await CHCore.loadKey(); } catch (err) { key = null; }
  // 교안 비밀번호가 없는 기기(집): 학생 로그인으로 받은 집 연습 열쇠로, 선생님이 체크한 수업만 연다
  if (!key) { try { homeKey = await CHCore.loadHomeKey(); } catch (err) { homeKey = null; } }
  if (!key && !homeKey) return nav ? redirect('./') : new Response('', { status: 401 });
  if (homeKey) return homeLesson(req, path, nav, homeKey);

  var buf, teacherFile = false;
  try {
    var m = await meta();
    try {
      buf = await CHCore.getBuf(BASE.href, 'content/' + await CHCore.nameFor(path, m));
    } catch (err) {
      // 학생용에 없는 파일이면 선생님 정답 파일인지 본다. 이 기기에 선생님 열쇠가 있을 때만 받는다.
      if (!(err && err.status === 404)) throw err;
      var tk = await CHCore.loadTeacherKey().catch(function () { return null; });
      if (!tk) throw err;
      buf = await CHCore.getBuf(BASE.href, 'content/' + await CHCore.nameFor('teacher/' + path, m));
      key = tk; teacherFile = true;
    }
  } catch (err) {
    if (err && err.status === 404) return nav ? page(404, '없는 페이지예요', '교안에 이 주소가 없어요.') : new Response('', { status: 404 });
    return nav ? page(503, '교안을 불러오지 못했어요', '인터넷 연결을 확인하고 다시 열어 주세요. 교안은 오프라인에서는 열 수 없어요.') : Response.error();
  }

  var plain;
  try { plain = await CHCore.decrypt(key, buf); }
  catch (err) {
    if (teacherFile) {               // 선생님 비밀번호가 바뀌었다 → 선생님 열쇠만 버린다
      await CHCore.forgetTeacherKey().catch(function () {});
      return new Response('', { status: 404 });
    }
    // 비밀번호가 바뀌었다 → 이 기기의 열쇠를 버리고 처음으로
    await CHCore.forgetKey().catch(function () {});
    metaCache = null;
    return nav ? redirect('./?expired=1') : new Response('', { status: 401 });
  }

  return respond(path, plain);
}

// 푼 교안을 돌려준다(html 이면 기록·앱 연결 스크립트를 붙인다)
function respond(path, plain) {
  var ext = (path.split('.').pop() || '').toLowerCase();
  var type = TYPES[ext] || 'application/octet-stream';
  var headers = { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' };
  if (ext === 'ent' || ext === 'rbxl') headers['Content-Disposition'] = 'attachment';

  if (ext === 'html') {
    var html = new TextDecoder().decode(plain);
    html = html.replace(/<link[^>]+rel=["']manifest["'][^>]*>/ig, '');
    var tag = '<meta name="robots" content="noindex,nofollow">' +
      '<link rel="manifest" href="' + BASE.pathname + 'manifest.webmanifest">' +
      '<script src="' + BASE.pathname + 'record.js" defer></script>' +
      '<script src="' + BASE.pathname + 'learning.js" defer></script>' +
      '<script src="' + BASE.pathname + 'inject.js" defer></script>';
    html = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, tag + '</head>') : tag + html;
    return new Response(html, { headers: headers });
  }
  return new Response(plain, { headers: headers });
}
