/* 코딩하루 수업 기록 클라이언트: 기기 등록 열쇠·고른 학생을 보관하고, 기록 서버(Apps Script)와 주고받는다.
 * 로그인 화면(login.html)·처음 화면(index.html)·교안 화면(inject.js)이 같이 쓴다.
 * record-config.json 의 apiUrl 이 비어 있으면 아무것도 하지 않는다(기존처럼 기기 안에만 저장).
 */
(function (g) {
  var BASE = new URL('./', document.currentScript ? document.currentScript.src : location.href).href;
  var K_TOKEN = 'codingharu-device', K_STUDENT = 'codingharu-student', K_QUEUE = 'codingharu-sync-queue', K_SESSION = 'codingharu-session', K_AUTH = 'codingharu-auth';
  var cfgPromise = null;

  function get(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  // 로그인 상태는 탭·앱을 닫으면 사라진다(들어갈 때마다 로그인). 기기 등록 열쇠만 오래 남는다.
  function sget(k) { try { return JSON.parse(sessionStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function sput(k, v) { try { if (v == null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  if ((sget(K_SESSION) || {}).role !== 'teacher') sput(K_AUTH, null);
  function put(k, v) { try { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  function config() {
    if (!cfgPromise) cfgPromise = fetch(BASE + 'record-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (c) { c = c || {}; c.on = /^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(c.apiUrl || '') && !!c.clientId; return c; });
    return cfgPromise;
  }

  async function api(action, body, options) {
    var c = await config();
    if (!c.on) throw new Error('수업 기록이 아직 설정되지 않았어요.');
    var dev = get(K_TOKEN);
    var ss = sget(K_SESSION);
    var payload = Object.assign({ action: action, token: dev && dev.token, sid: ss && ss.sid }, body || {});
    var controller=options&&options.timeoutMs?new AbortController():null,timer=controller?setTimeout(function(){controller.abort();},options.timeoutMs):null;
    try {
    var r = await fetch(c.apiUrl, { method: 'POST', body: JSON.stringify(payload), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow', signal:controller?controller.signal:undefined });
    if (!r.ok) throw new Error('기록 서버에 연결하지 못했어요 (' + r.status + ').');
    var out = await r.json();
    if (!out.ok) {
      var e = new Error(out.error || '기록 서버 오류');
      if (/등록/.test(out.error || '')) e.unpaired = true;
      throw e;
    }
    return out;
    } catch(err) { if(controller&&controller.signal.aborted)throw new Error('기록 서버 응답이 늦어요. 잠시 뒤 다시 시도해 주세요.');throw err; }
    finally { if(timer)clearTimeout(timer); }
  }

  // 각 학생의 미전송 지급 요청을 기기에 보관하고, 서버에서 활동별 중복을 제거한다.
  function pointQueueKey(id) { return 'codingharu-points-queue-s' + id; }
  var pointBusy = false;
  function flushPoints() {
    var session = sget(K_SESSION), student = get(K_STUDENT);
    if (pointBusy || !student || !session || session.role !== 'student' || !session.sid) return;
    var qkey = pointQueueKey(student.id), queue = get(qkey) || [];
    if (!queue.length) return;
    pointBusy = true;
    api('pointsAward', Object.assign({ studentId: student.id }, queue[0])).then(function (out) {
      var current = get(qkey) || [];
      current = current.filter(function (x) { return !(x.kind === queue[0].kind && x.key === queue[0].key); });
      put(qkey, current); g.dispatchEvent(new CustomEvent('codingharu:points-balance', {detail:out}));
      pointBusy = false; flushPoints();
    }, function () {
      var current = get(qkey) || [], i = current.findIndex(function(x) { return x.kind === queue[0].kind && x.key === queue[0].key; });
      if (i >= 0 && current.length > 1) current.push(current.splice(i,1)[0]);
      put(qkey, current); pointBusy = false; g.setTimeout(flushPoints, 8000);
    });
  }
  document.addEventListener('codingharu:points', function (e) {
    var session = sget(K_SESSION), student = get(K_STUDENT), d = e.detail || {};
    if (!student || !session || session.role !== 'student' || !d.kind || !d.key) return;
    var qkey = pointQueueKey(student.id), queue = get(qkey) || [];
    if (!queue.some(function (x) { return x.kind === d.kind && x.key === d.key; })) queue.push({kind:d.kind,key:d.key,label:String(d.label || '').slice(0,120)});
    put(qkey, queue); g.setTimeout(flushPoints, 3000);
  });
  g.addEventListener('online', flushPoints);
  g.setTimeout(flushPoints, 1000);

  // 공부한 날의 기본은 학생이 앱을 연 날. 홈에서 수업을 고르기 전에도 남긴다.
  var visitPending = false, visitRetryAt = 0;
  function visitAppDay() {
    var session=sget(K_SESSION), student=get(K_STUDENT);
    if (!session || session.role!=='student' || !student || document.visibilityState==='hidden' || visitPending || Date.now()<visitRetryAt) return;
    var day=new Date(Date.now()+9*3600000).toISOString().slice(0,10),key='codingharu-app-visit-'+student.id;
    if(get(key)===day)return;
    visitPending=true;
    config().then(function(c){if(!c.on)return;return api('visit',{studentId:student.id,page:'app',title:'코드마루 앱 열기'}).then(function(){put(key,day);});}).catch(function(){visitRetryAt=Date.now()+30000;}).then(function(){visitPending=false;});
  }
  g.addEventListener('online',function(){visitRetryAt=0;visitAppDay();});
  document.addEventListener('visibilitychange',visitAppDay);
  document.addEventListener('pointerdown',visitAppDay,{passive:true});
  document.addEventListener('keydown',visitAppDay,{passive:true});
  g.setTimeout(visitAppDay,0);

  // 로그아웃하면 집 연습 열쇠(core.js 의 IndexedDB 'hkey')도 지운다. 교안 쪽(core.js 가 없는 곳)에서도 지울 수 있게 직접 연다
  function forgetHomeKey() {
    try { var r = indexedDB.open('codingharu', 1); r.onupgradeneeded = function () { r.result.createObjectStore('kv'); };
      r.onsuccess = function () { try { var d = r.result, tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').delete('hkey'); tx.oncomplete = function () { d.close(); }; } catch (e) {} }; } catch (e) {}
  }
  function accountChanged() { if (g.dispatchEvent && typeof CustomEvent !== 'undefined') g.dispatchEvent(new CustomEvent('codingharu:account')); }
  g.addEventListener('storage', function(e) { if (e.key === K_STUDENT) accountChanged(); });
  g.CHRecord = {
    config: config, api: api,
    device: function () { return get(K_TOKEN); },
    setDevice: function (d) { put(K_TOKEN, d); },
    student: function () { return get(K_STUDENT); },
    setStudent: function (s) { put(K_STUDENT, s); accountChanged(); },
    forgetDevice: function () { put(K_TOKEN, null); put(K_STUDENT, null); sput(K_SESSION, null); sput(K_AUTH, null); forgetHomeKey(); },
    // 로그인 상태: role 은 student(이름+번호) · teacher(구글/마이크로소프트) · offline(기록 서버에 못 닿을 때 기록 없이)
    session: function () { return sget(K_SESSION); },
    setSession: function (role, extra) { if(role!=='teacher')sput(K_AUTH,null);sput(K_SESSION, Object.assign({ role: role, at: Date.now() }, extra || {})); if(role==='student')visitAppDay(); },
    endSession: function () { sput(K_SESSION, null); sput(K_AUTH, null); put(K_STUDENT, null); forgetHomeKey(); accountChanged(); },
    sessionOk: function () {
      var s = sget(K_SESSION); if (!s) return false;
      if (s.role === 'teacher' || s.role === 'offline') return true;
      return s.role === 'student' && !!get(K_STUDENT);
    },
    // 선생님이 방금 한 로그인(구글/마이크로소프트) 정보: 관리자 화면 요청에 쓴다. 탭을 닫으면 사라진다.
    auth: function () { return (sget(K_SESSION)||{}).role==='teacher'?sget(K_AUTH):null; },
    setAuth: function (a) { sput(K_AUTH, a); },
    queue: function () { return get(K_QUEUE) || {}; },
    setQueue: function (q) { put(K_QUEUE, q); },
    // 로그인 화면을 거쳐야 하는가: 기록이 켜져 있고, 이번에 로그인하지 않았을 때
    needsLogin: async function () {
      var c = await config();
      if (!c.on) return false;
      return !CHRecord.sessionOk();
    },
    base: BASE
  };
})(window);
