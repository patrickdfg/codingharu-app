/* 교안 화면마다 서비스 워커가 끼워 넣는 작은 스크립트.
 *  - 새 교안이 올라오면 화면 아래에 알려 준다. 멋대로 새로고침하지 않아서 쓰던 답안이 안 날아간다.
 *  - '앱 설치' 단추를 진짜 설치에 연결한다.
 */
(function () {
  var base = new URL('./', document.currentScript ? document.currentScript.src : location.href).pathname;
  var standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

  // ---- 새 교안 알림 ----
  var current = null, shown = false;
  function check() {
    fetch(base + 'version.json', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (v) {
      if (current === null) { current = v.v; return; }
      if (v.v !== current && !shown) banner();
    }).catch(function () {});
  }
  function banner() {
    shown = true;
    var b = document.createElement('div');
    b.setAttribute('data-ch-app', '');
    b.setAttribute('role', 'status');
    b.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:2147483647;display:flex;gap:12px;align-items:center;' +
      'justify-content:space-between;padding:12px 16px;border-radius:14px;background:#0056d2;color:#fff;font:600 16px/1.4 sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.3)';
    b.innerHTML = '<span>새 교안이 올라왔어요. 지금 입력 중인 내용은 그대로 두었어요.</span>';
    var go = document.createElement('button');
    go.textContent = '새로고침';
    go.style.cssText = 'flex:none;padding:10px 16px;border:0;border-radius:10px;background:#fff;color:#0056d2;font:700 16px sans-serif';
    go.onclick = function () { location.reload(); };
    var later = document.createElement('button');
    later.textContent = '나중에';
    later.style.cssText = 'flex:none;padding:10px 12px;border:0;background:transparent;color:#fff;font:600 15px sans-serif';
    later.onclick = function () { b.remove(); shown = false; };
    b.append(go, later);
    document.body.appendChild(b);
  }
  check();
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) check(); });

  // ---- 글자 크기 막대: 화면에 자체 − + 단추가 없는 페이지(워크북·알고리즘 등)에만 붙인다 ----
  if (!document.querySelector('[data-font-step]')) {
    var step = 0;
    try { step = parseInt(localStorage.getItem('codingharu-zoom'), 10) || 0; } catch (e) {}
    var pages = document.querySelectorAll('.page');          // A4 고정 쪽이면 쪽만, 아니면 본문 전체를 키운다
    // 엔트리 편집기는 화면 전체 zoom 시 블록 드래그 좌표가 어긋난다.
    // 문제 설명만 확대/축소하고 엔트리 작업 영역은 항상 실제 좌표로 유지한다.
    var entryQuestion = document.querySelector('body.entry-exam-pilot #workspace') && document.getElementById('question');
    var targets = entryQuestion ? [entryQuestion] : (pages.length ? pages : [document.body]);
    if (pages.length) {                                      // 인쇄용 A4 쪽 → 화면 폭에 맞춰 이어지는 긴 페이지
      var flow = document.createElement('style');
      flow.setAttribute('data-ch-app', '');
      flow.textContent = 'body{background:#fff!important}' +
        '.page{width:auto!important;max-width:210mm;height:auto!important;margin:0 auto!important;padding:6mm 5mm 3mm;overflow:visible!important;' +
        'box-shadow:none!important;border-bottom:.3mm solid #dde5ef}' +
        '.page .content{position:static!important;height:auto!important}' +
        '.page .foot{position:static!important;margin-top:3mm}' +
        '.page img{max-width:100%}';
      document.head.appendChild(flow);
    }
    var bar = document.createElement('div');
    bar.setAttribute('role', 'group');
    bar.setAttribute('aria-label', '글자 크기 조절');
    bar.id = 'ch-zoom';
    bar.innerHTML = '<button type="button" aria-label="글자 작게">−</button><span aria-hidden="true"></span><button type="button" aria-label="글자 크게">+</button>';
    var st = document.createElement('style');
    st.setAttribute('data-ch-app', '');
    st.textContent = '#ch-zoom{position:fixed;bottom:14px;right:14px;z-index:2147483646;display:flex;align-items:center;gap:4px;padding:4px;' +
      'border-radius:10px;background:rgba(255,255,255,.95);border:1px solid #dae1ed;box-shadow:0 2px 8px rgba(0,0,0,.2);zoom:1!important}' +
      '#ch-zoom button{width:36px;height:36px;border:1px solid #dae1ed;border-radius:8px;background:#fff;color:#0056d2;font:700 20px/1 sans-serif}' +
      '#ch-zoom span{min-width:44px;text-align:center;font:12px sans-serif;color:#0056d2}' +
      // 머리줄 안(디자인 통일 2단계): 공통 머리줄의 글자 −/+ 와 같은 크기. 좁은 화면에서는 퍼센트 글자를 숨긴다.
      '#ch-zoom.in-bar{position:static;box-shadow:none;border:0;background:none;border-radius:0;padding:0;gap:5px;flex:none;margin-left:4px}' +
      '#ch-zoom.in-bar button{width:32px;height:32px;border-radius:7px;font:700 18px/1 sans-serif}#ch-zoom.in-bar button:disabled{opacity:.4}' +
      '#ch-zoom.in-bar span{min-width:38px;font-size:11px}' +
      '@media (max-width:1050px){.chtop>#ch-zoom.in-bar{order:1;margin-left:auto}.chtop>#ch-zoom.in-bar+#ch-student{margin-left:4px}}' +
      '@media (max-width:1350px){#ch-zoom.in-bar span{display:none}}@media (max-width:560px){.chtop>#ch-zoom.in-bar{display:none}}' +   // 폰에서는 머리줄이 두꺼워지지 않게 글자 조절을 숨긴다(두 손가락 확대가 있다)
      // 떠 있을 때(머리줄이 없는 쪽)는 아래 오른쪽에 두고, 겹치는 'AI 사고력 미션' 단추를 그 위로 올린다
      'body:has(#ch-zoom:not(.in-bar)) .ch-thinking-launch{bottom:76px}' +
      '@media print{#ch-zoom{display:none!important}}';
    document.head.appendChild(st);
    var label = bar.querySelector('span'), btns = bar.querySelectorAll('button');
    function applyZoom() {
      var z = 1 + step * 0.1;
      for (var i = 0; i < targets.length; i++) targets[i].style.zoom = z;
      label.textContent = (entryQuestion ? '문제 ' : '') + Math.round(z * 100) + '%';
      btns[0].disabled = step <= -3; btns[1].disabled = step >= 10;
      try { localStorage.setItem('codingharu-zoom', String(step)); } catch (e) {}
    }
    btns[0].onclick = function () { step = Math.max(-3, step - 1); applyZoom(); };
    btns[1].onclick = function () { step = Math.min(10, step + 1); applyZoom(); };
    var zbar = document.querySelector('.chtop, header.top');   // 머리줄이 없으면 떠 있는 채로 둔다
    if (zbar) { bar.className = 'in-bar'; zbar.appendChild(bar); } else document.documentElement.appendChild(bar);
    applyZoom();
    // 머리줄이 문서가 다 읽힌 뒤에 생기는 쪽이면 그때 옮긴다(글자 막대 → 계정 라벨 순서로 맨 오른쪽에)
    document.addEventListener('DOMContentLoaded', function () {
      var b2 = document.querySelector('.chtop, header.top'); if (!b2) return;
      var z2 = document.getElementById('ch-zoom'), t2 = document.getElementById('ch-student');
      [z2, t2].forEach(function (el) { if (el && el.parentNode !== b2) { el.classList.add('in-bar'); b2.appendChild(el); } });
    });
  }

  // ---- 파일 내려받기 ----
  // 안드로이드 크롬은 download 링크를 서비스 워커를 거치지 않고 다시 직접 요청한다(여기엔 없는 가상 주소라 실패).
  // 그래서 앱 안에서 받아 풀어서 그 데이터로 저장하게 한다.
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || e.defaultPrevented) return;
    var u = new URL(a.href, location.href);
    if (u.origin !== location.origin || u.pathname.indexOf(base + 'v/') !== 0) return;
    if (!(a.hasAttribute('download') || /\.(ent|rbxl)$/i.test(u.pathname))) return;
    e.preventDefault();
    var name = decodeURIComponent(u.pathname.split('/').pop());
    fetch(u.href).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.blob();
    }).then(function (blob) {
      var url = URL.createObjectURL(new Blob([blob], { type: 'application/octet-stream' }));
      var tmp = document.createElement('a');
      tmp.href = url; tmp.download = name; tmp.style.display = 'none';
      document.body.appendChild(tmp); tmp.click(); tmp.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
    }).catch(function () { alert('파일을 받지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'); });
  }, true);

  // ---- 앱 설치 단추 ----
  // 설치할 수 있을 때만 단추를 보인다: 앱으로 실행 중이거나, 설치를 마쳤거나,
  // 설치 창을 띄울 수 없는 상태(이미 설치됨 포함)면 숨긴다.
  var deferred = null, installed = false;
  try { installed = localStorage.getItem('chInstalled') === '1'; } catch (e) {}
  var style = document.createElement('style');
  style.setAttribute('data-ch-app', '');   // 워크북 [저장]이 이 표시가 붙은 것을 빼고 저장한다
  document.head.appendChild(style);
  function sync() {
    var hide = standalone || installed || !deferred;
    style.textContent = hide ? '[data-install]{display:none !important}' : '';
  }
  sync();
  addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); deferred = e; installed = false; sync(); });
  addEventListener('appinstalled', function () {
    installed = true; deferred = null;
    try { localStorage.setItem('chInstalled', '1'); } catch (e) {}
    sync();
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('[data-install]');
    if (!t) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (deferred) { deferred.prompt(); deferred.userChoice.finally(function () { deferred = null; sync(); }); }
  }, true);
})();

/* ---- 수업 기록: 학생 이름 표시·바꾸기, 워크북 기록을 기록 서버(구글 시트)와 주고받기, 연 페이지 기록 ----
 * record-config.json 이 비어 있으면 아무것도 하지 않는다. 교안의 app.js 가 window.CodingHaruWorkbook 을 열어 준다. */
(function () {
  if (!window.CHRecord) return;
  CHRecord.config().then(function (cfg) {
    if (!cfg.on) return;
    var dev = CHRecord.device(), stu = CHRecord.student();
    var page = decodeURIComponent(location.pathname.split('/v/')[1] || 'index.html');
    var login = CHRecord.base + 'index.html?next=' + encodeURIComponent('v/' + page + location.search);   // ?l= 같은 쿼리도 로그인 뒤 그대로
    // 들어갈 때마다 로그인: 이번에 로그인하지 않았으면 처음 화면으로 보낸다
    if (!CHRecord.sessionOk()) { location.replace(login); return; }

    // 계정 동작은 유지하고 이름·저장 상태 텍스트는 화면에서 숨긴다.
    var tag = document.createElement('div');
    tag.setAttribute('data-ch-app', ''); tag.id = 'ch-student';
    var css = document.createElement('style'); css.setAttribute('data-ch-app', '');
    css.textContent = '#ch-student{position:absolute;right:10px;top:8px;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:4px 6px;' +
      'border-radius:999px;background:rgba(255,255,255,.96);border:1px solid #dae1ed;box-shadow:0 2px 8px rgba(0,0,0,.18);font:600 15px/1.2 sans-serif;color:#0056d2}' +
      '#ch-student button,#ch-student a{border:0;border-radius:999px;background:#0056d2;color:#fff;font:700 13px sans-serif;padding:7px 12px;text-decoration:none;cursor:pointer}' +
      '#ch-student>span{display:none!important}@media print{#ch-student,#ch-pt{display:none!important}}' +
      // 위쪽 머리줄(.chtop·header.top)이 있으면 그 안에 놓는다. 좁은 화면의 header.top 은 자리가 없어 머리줄 바로 아래 오른쪽에 둔다.
      '#ch-student.in-bar{position:static;box-shadow:none;flex:none;margin-left:4px;gap:4px;padding:2px 4px 2px 8px}' +
      '@media (max-width:1050px){.chtop>#ch-student.in-bar{order:1;margin-left:auto}.chtop:has(#ch-student) nav{order:2}}' +   // 좁은 화면: 라벨은 첫 줄 오른쪽, 메뉴는 아랫줄   // 좁으면 메뉴만 아랫줄로 내려가고 라벨은 첫 줄 오른쪽에 남는다
      '@media (max-width:999px){header.top>#ch-student.in-bar{position:absolute;right:10px;top:calc(100% + 6px);box-shadow:0 2px 8px rgba(0,0,0,.18)}}' +
      '#ch-pt{max-width:560px;margin:36px auto 96px;padding:14px 16px;border:2px dashed #b7791f;border-radius:14px;background:#fffaf0;color:#5a3d0a;font:600 15px/1.6 sans-serif;text-align:center}' +
      '#ch-pt input{width:92px;font:700 18px sans-serif;padding:6px 8px;border:1px solid #b7791f;border-radius:8px;text-align:right}' +
      '#ch-pt button{margin-left:6px;border:0;border-radius:999px;background:#0056d2;color:#fff;font:700 14px sans-serif;padding:8px 14px;cursor:pointer}#ch-pt button.sub{background:#6b7a72}#ch-pt small{display:block;font-weight:500;opacity:.85}';
    document.head.appendChild(css);
    // 한 쪽이 여러 차시를 여는 수업: 파이썬 기초 융합 미션 실습 쪽은 ?nb=2차시-… 의 차시 번호를 키 끝에 붙인다.
    function subKey(k) { if (k === 'python/high/run/') { var m = /^(\d+)차시/.exec(new URLSearchParams(location.search).get('nb') || ''); if (m) return k + '@' + m[1]; } return k; }
    var sess = CHRecord.session();
    if (sess && sess.role === 'teacher') {
      tag.innerHTML = '<span></span><span class="st"></span><a>관리자 메뉴</a>';
      tag.firstChild.textContent = '선생님';
      tag.querySelector('a').href = CHRecord.base + 'admin.html';
      // 선생님: 이 수업의 완료 점수를 보고 고친다(서버 pointsLesson·pointsSetLesson). 목록 쪽에는 붙이지 않는다.
      (function () {
        var key = subKey(page.replace(/index\.html$/, ''));
        if (!key || document.querySelector('[data-lessons], a.category, a.row')) return;
        var NAMES = {entry:'엔트리 수업', entryWork:'엔트리 작품', pythonHigh:'파이썬 기초 융합 미션', scratch:'스크래치 수업', scratchWork:'스크래치 작품', junior:'스크래치주니어 수업', algorithm:'알고리즘 수업', pythonLesson:'파이썬 수업',
          codingLesson:'코딩 수업', roblox:'로블록스 수업', robot:'로봇 수업', web:'웹 수업', digital:'디지털 수업', adult:'성인 수업', otherLesson:'기타 수업', doubleLesson:'2차시 분량 수업'};
        var box = document.createElement('div'); box.id = 'ch-pt'; box.setAttribute('data-ch-app', '');
        function line(t) { var s = document.createElement('small'); s.textContent = t; return s; }
        function render(out) {
          box.textContent = '';
          if (!out.item) {
            var own = /^python\/(?:basic|cospro2|farm|robot|easy-basic)\//.test(key) || /^coding\/(?:bebras|block-games|detective)\//.test(key) || key === 'ai-projects/';
            box.appendChild(document.createTextNode(own ? '🅿 이 수업은 문제·단계·차시마다 점수가 들어가요.' : '🅿 이 쪽은 완료 점수가 없어요.'));
            box.appendChild(line(own ? '값은 관리자 메뉴의 「점수 기본값」에서 고쳐요.' : '차시 안내·도구 쪽이에요. 작품·수업 쪽에서 점수가 들어가요.'));
            return;
          }
          var inp = document.createElement('input'), save = document.createElement('button'), reset = document.createElement('button'), msg = line('');
          inp.type = 'number'; inp.min = '0'; inp.max = '100000'; inp.step = '1'; inp.value = out.points; inp.setAttribute('aria-label', '이 수업 완료 점수');
          save.type = reset.type = 'button'; save.textContent = '저장'; reset.textContent = '묶음 점수로'; reset.className = 'sub'; reset.hidden = out.override === null;
          box.appendChild(document.createTextNode('🅿 이 수업 완료 점수 ')); box.appendChild(inp); box.appendChild(document.createTextNode(' 점')); box.appendChild(save); box.appendChild(reset);
          box.appendChild(line((NAMES[out.item] || out.item) + ' 묶음 점수 ' + out.rate + '점' + (out.override === null ? ' 을 그대로 쓰고 있어요.' : ' 대신 이 수업만 따로 정한 값이에요.') + ' 학생에게는 보이지 않아요.'));
          box.appendChild(msg);
          function send(points) { save.disabled = reset.disabled = true; CHRecord.api('pointsSetLesson', {auth: CHRecord.auth(), key: key, points: points}).then(function (o) { render(o); box.lastChild.textContent = '저장했어요. 지금부터 완료하는 학생에게 적용돼요.'; },
            function (e) { save.disabled = reset.disabled = false; msg.textContent = (e && e.message) || '저장하지 못했어요.'; }); }
          save.onclick = function () { var n = Number(inp.value); if (inp.value === '' || !Number.isInteger(n) || n < 0 || n > 100000) { msg.textContent = '0~100000 사이의 정수로 써 주세요.'; return; } send(n); };
          reset.onclick = function () { send(null); };
        }

        // 공통 선생님 완료 관리: 기록 서버가 확인한 학생만 표시하고, 변경된 학생만 저장한다.
        function addTeacherCompletion(out) {
          if (!out.item || document.getElementById('ch-teacher-done')) return;
          var openBtn = document.createElement('button'); openBtn.id = 'ch-teacher-done'; openBtn.type = 'button';
          openBtn.textContent = '학생 완료 관리'; tag.appendChild(openBtn);
          var css = document.createElement('style'); css.setAttribute('data-ch-app', '');
          css.textContent = '#ch-teacher-dialog{width:min(560px,calc(100vw - 24px));max-height:calc(100dvh - 24px);box-sizing:border-box;padding:20px;border:1px solid #dae1ed;border-radius:16px;background:#fff;color:#14213d;font:15px/1.5 sans-serif}#ch-teacher-dialog::backdrop{background:#0f172a88}#ch-teacher-dialog h2{font-size:21px;margin:0 0 6px}#ch-teacher-dialog p{margin:8px 0}#ch-teacher-dialog .td-tools{display:flex;gap:8px;flex-wrap:wrap;align-items:center}#ch-teacher-dialog button,#ch-teacher-dialog select{font:inherit;border:1px solid #c9d8f2;border-radius:9px;background:#fff;color:#14213d;padding:7px 11px;cursor:pointer}#ch-teacher-dialog button[data-save]{background:#0056d2;color:#fff;font-weight:700}#ch-teacher-dialog button:disabled{opacity:.5;cursor:default}#ch-teacher-dialog .td-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:7px;max-height:44vh;overflow:auto;margin:12px 0}#ch-teacher-dialog label{display:flex;align-items:center;gap:8px;padding:9px;border:1px solid #dae1ed;border-radius:9px;background:#fff}#ch-teacher-dialog label:has(input:checked){background:#edf4ff;border-color:#0056d2}#ch-teacher-dialog input{width:20px;height:20px;flex:none}#ch-teacher-dialog small{display:block;color:#5b6b8a}#ch-teacher-dialog .td-status{min-height:1.5em;white-space:pre-wrap}@media print{#ch-teacher-dialog,#ch-teacher-done{display:none!important}}';
          document.head.appendChild(css);
          var dlg = document.createElement('dialog'); dlg.id = 'ch-teacher-dialog'; dlg.setAttribute('data-ch-app', '');
          dlg.innerHTML = '<h2>학생 완료 관리</h2><p data-title></p><p data-policy></p><div class="td-tools"><select aria-label="반 선택"><option value="">모든 반</option></select><button type="button" data-all>보이는 학생 완료</button><button type="button" data-none>보이는 학생 취소</button></div><div class="td-list"></div><p class="td-status" role="status" aria-live="polite"></p><div class="td-tools"><button type="button" data-save disabled>변경 저장</button><button type="button" data-close>닫기</button></div>';
          document.body.appendChild(dlg);
          var q = function(s) { return dlg.querySelector(s); }, list = q('.td-list'), groups = q('select'), msg = q('.td-status'), save = q('[data-save]');
          var students = [], legacy = false, busy = false;
          var title = document.title.replace(/\s*·\s*(?:코드마루|코딩하루)\s*$/, '');
          q('[data-title]').textContent = title;
          function api(action, data) { return CHRecord.api(action, Object.assign({ auth: CHRecord.auth(), key: key }, data || {})); }
          function visible() { return students.filter(function(s) { return !groups.value || s.group === groups.value; }); }
          function changed() { return students.filter(function(s) { return !s.locked && s.on !== s.done; }); }
          function update() { save.disabled = busy || !changed().length; msg.textContent = '완료 ' + students.filter(function(s){return s.on;}).length + '명 · 변경 ' + changed().length + '명'; }
          function paint() {
            list.replaceChildren();
            visible().forEach(function(s) {
              var lab = document.createElement('label'), cb = document.createElement('input'), span = document.createElement('span'), sub = document.createElement('small');
              cb.type = 'checkbox'; cb.checked = s.on; cb.disabled = busy || s.locked;
              cb.onchange = function() { s.on = cb.checked; update(); };
              span.textContent = s.name; sub.textContent = (s.group || '반 없음') + (s.locked ? ' · 완료 기록 보호' : ''); span.appendChild(sub);
              lab.append(cb, span); list.appendChild(lab);
            });
            q('[data-all]').disabled = q('[data-none]').disabled = groups.disabled = busy;
            update();
          }
          async function load() {
            busy = true; students = []; paint(); msg.textContent = '학생 목록을 불러오는 중…';
            try {
              var data;
              try { data = await api('teacherLessonStatus'); legacy = false; }
              catch(e) {
                if (!/알 수 없는 요청/.test(e.message) || /\/@/.test(key)) throw e;
                var old = await api('admin'); legacy = true;
                var done = new Set(old.workbooks.filter(function(w){return w.workbook === 'done:' + key && w.done > 0;}).map(function(w){return String(w.studentId);}));
                data = { students: old.students.filter(function(s){return !s.pending && s.status !== '휴원';}).map(function(s){return {id:String(s.id),name:s.name,group:s.group,done:done.has(String(s.id)),locked:done.has(String(s.id))};}), points: out.points };
              }
              students = data.students.map(function(s){return Object.assign({},s,{on:s.done});});
              var keep = groups.value; groups.replaceChildren(new Option('모든 반',''));
              Array.from(new Set(students.map(function(s){return s.group;}).filter(Boolean))).sort().forEach(function(g){groups.add(new Option(g,g,false,g===keep));});
              q('[data-policy]').textContent = '수업 완료 시 ' + data.points + '점 · 중복 지급 없음. ' + (legacy ? '현재 기록 서버에서는 기존 완료 기록 취소가 제한됩니다.' : '관리자가 체크한 완료만 취소할 수 있으며 지급된 포인트는 유지됩니다.');
              return true;
            } catch(e) { msg.textContent = e.message || '학생 목록을 불러오지 못했어요.'; return false; }
            finally { busy = false; if (students.length) paint(); else { save.disabled = true; q('[data-all]').disabled = q('[data-none]').disabled = true; } }
          }
          groups.onchange = paint;
          q('[data-all]').onclick = function(){visible().forEach(function(s){if(!s.locked)s.on=true;});paint();};
          q('[data-none]').onclick = function(){visible().forEach(function(s){if(!s.locked)s.on=false;});paint();};
          q('[data-close]').onclick = function(){if(!busy)dlg.close();};
          dlg.addEventListener('cancel', function(e){if(busy)e.preventDefault();});
          save.onclick = async function(){
            var changes = changed(); if (busy || !changes.length) return;
            if (!confirm('학생 ' + changes.length + '명의 완료 변경을 저장할까요?')) return;
            busy = true; paint(); msg.textContent = '저장하는 중…';
            var saved = 0, skipped = 0, points = 0;
            try {
              if (legacy) {
                for (var j=0;j<changes.length;j++) { var s=changes[j]; var o=await api('pastDone',{studentId:s.id,withPoints:true,items:[{key:key,title:title,done:s.on}]});saved+=o.saved||0;skipped+=o.skipped||0;points+=o.points||0; }
              } else {
                for (var j=0;j<changes.length;j+=80) { var o=await api('teacherLessonCheck',{title:title,checks:changes.slice(j,j+80).map(function(s){return {studentId:s.id,done:s.on};})});saved+=o.saved||0;skipped+=o.skipped||0;points+=o.points||0; }
              }
              if(await load())msg.textContent='저장 완료 '+saved+'명 · 포인트 '+points+'점'+(skipped?' · 변경하지 않음 '+skipped+'명':'');
            } catch(e) { await load(); msg.textContent='저장 '+saved+'명 후 오류: '+(e.message||'저장하지 못했어요.'); }
            finally { busy=false;save.disabled=!changed().length; }
          };
          openBtn.onclick = function(){if(!dlg.open){dlg.showModal();load();}};
        }
        CHRecord.api('pointsLesson', {auth: CHRecord.auth(), key: key}).then(function (out) { render(out); addTeacherCompletion(out); (document.body || document.documentElement).appendChild(box); }, function () {});
      })();
    } else if (stu && sess && sess.role === 'student') {
      tag.innerHTML = '<span></span><span class="st"></span><button type="button">로그아웃</button>';
      tag.firstChild.textContent = stu.name;
      tag.querySelector('button').onclick = function () {
        if (!confirm(stu.name + ' 학생 기록을 마치고 로그아웃할까요?')) return;
        flush(); CHRecord.endSession(); location.href = CHRecord.base + 'index.html';
      };
      // 내 포트폴리오(codemaru.kr/<주소>, 로그인 번호로 연다). 주소는 로그인할 때 서버가 알려 준다(예전 로그인이면 다음 로그인부터).
      // ⚙ 내 설정: 로그인 번호(4자리) 바꾸기 등
      (function () {
        var pb = document.createElement('button'); pb.type = 'button'; pb.textContent = '⚙'; pb.title = '내 설정'; pb.setAttribute('aria-label', '내 설정'); pb.style.cssText = 'font-size:17px;line-height:1;padding:6px 10px';
        tag.insertBefore(pb, tag.querySelector('button'));
        pb.onclick = function () {
          var dlg = document.createElement('dialog'); dlg.setAttribute('data-ch-app', '');
          dlg.style.cssText = 'border:0;border-radius:16px;padding:22px 22px 18px;width:min(340px,calc(100vw - 24px));font:16px/1.5 sans-serif;color:#14213d;box-shadow:0 18px 50px rgba(0,0,0,.3)';
          dlg.innerHTML = '<h3 style="margin:0 0 4px;font-size:20px">⚙ 내 설정</h3><p style="margin:0 0 14px;color:#5b6b8a;font-size:14px">' + stu.name.replace(/[<>&"]/g, '') + ' 학생</p>' +
            '<h4 style="margin:0 0 4px;font-size:16px">로그인 번호 바꾸기</h4><p style="margin:0 0 10px;color:#5b6b8a;font-size:13px">숫자 4자리로 정해요. 새 번호는 꼭 기억해 두세요.</p>' +
            '<form method="dialog"><label style="display:block;margin-bottom:8px">지금 번호<input name="o" type="password" inputmode="numeric" maxlength="4" autocomplete="current-password" required></label>' +
            '<label style="display:block;margin-bottom:8px">새 번호<input name="n" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" required></label>' +
            '<label style="display:block;margin-bottom:8px">새 번호 한 번 더<input name="c" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" required></label>' +
            '<p class="m" role="status" style="min-height:1.4em;margin:6px 0;color:#c2410c;font-size:14px"></p>' +
            '<div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="x" style="border:1px solid #c9d6ee;background:#fff;color:#14213d;border-radius:999px;padding:8px 16px;font:700 14px sans-serif;cursor:pointer">닫기</button>' +
            '<button type="submit" class="ok" style="border:0;background:#0056d2;color:#fff;border-radius:999px;padding:8px 18px;font:700 14px sans-serif;cursor:pointer">바꾸기</button></div></form>';
          [].forEach.call(dlg.querySelectorAll('input'), function (i) { i.style.cssText = 'display:block;width:100%;box-sizing:border-box;margin-top:4px;padding:9px 12px;border:1px solid #c9d6ee;border-radius:10px;font:18px sans-serif;letter-spacing:.3em'; });
          document.documentElement.appendChild(dlg);
          var f = dlg.querySelector('form'), msg = dlg.querySelector('.m'), ok = dlg.querySelector('.ok');
          dlg.querySelector('.x').onclick = function () { dlg.close(); };
          dlg.addEventListener('close', function () { dlg.remove(); });
          f.onsubmit = function (e) {
            e.preventDefault();
            var o = f.o.value.trim(), n = f.n.value.trim(), c = f.c.value.trim();
            if (!/^\d{4}$/.test(n)) { msg.textContent = '새 번호는 숫자 4자리여야 해요.'; return; }
            if (n !== c) { msg.textContent = '새 번호 두 개가 서로 달라요.'; return; }
            ok.disabled = true; msg.style.color = '#5b6b8a'; msg.textContent = '바꾸는 중…';
            CHRecord.api('studentPin', { studentId: stu.id, oldPin: o, pin: n }).then(function () {
              msg.style.color = '#1f9d55'; msg.textContent = '번호를 바꿨어요! 다음 로그인부터 새 번호를 써요.'; setTimeout(function () { dlg.close(); }, 1800);
            }, function (err) {
              ok.disabled = false; msg.style.color = '#c2410c';
              msg.textContent = /알 수 없는 요청/.test((err && err.message) || '') ? '아직 준비 중이에요. 선생님께 말씀드려 주세요.' : ((err && err.message) || '바꾸지 못했어요.');
            });
          };
          dlg.showModal(); f.o.focus();
        };
      })();
      if (stu.slug && /^[a-z]{1,6}\d{0,3}$/.test(stu.slug)) {
        var pf = document.createElement('a'); pf.textContent = '포트폴리오'; pf.title = '내 포트폴리오 codemaru.kr/' + stu.slug;
        pf.href = new URL('/' + stu.slug, CHRecord.base).href; pf.target = '_blank'; pf.rel = 'noopener';
        tag.insertBefore(pf, tag.querySelector('button'));
      }
    } else {
      tag.innerHTML = '<span>기록이 이 기기에만 남아요</span><a>로그인</a>';
      tag.querySelector('a').href = CHRecord.base + 'index.html';
    }
    var bar = document.querySelector('.chtop, header.top');   // 아래 왼쪽에 떠 있으면 실행 단추를 가려서 위로 올렸다
    if (bar) { tag.className = 'in-bar'; bar.appendChild(tag); }   // 머리줄 맨 오른쪽(메뉴·글자 −/+ 뒤)
    else document.documentElement.appendChild(tag);
    var stEl = tag.querySelector('.st');
    function status(m) { if (stEl) stEl.textContent = m; var wb = window.CodingHaruWorkbook; if (wb && m) wb.setStatus(m); }
    if (stu && sess && sess.role === 'student') {
      var petScript = document.createElement('script'); petScript.src = CHRecord.base + 'pet-companion.js'; document.head.appendChild(petScript);
      var points = document.createElement('strong'); points.textContent = '포인트 확인 중'; points.style.cssText = 'color:#23415b;padding:0 6px;font:700 14px sans-serif';
      tag.insertBefore(points, tag.querySelector('button'));
      var lastP = null;   // 라벨이 위로 올라가 아래에서는 안 보이므로, 점수가 오르면 아래 가운데에 잠깐 알려 준다
      function toast(t) { var d = document.createElement('div'); d.setAttribute('data-ch-app', ''); d.textContent = t;
        d.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:2147483647;padding:10px 22px;border-radius:999px;background:#0056d2;color:#fff;font:800 18px sans-serif;box-shadow:0 4px 14px rgba(0,0,0,.25);pointer-events:none';
        document.documentElement.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
      function showPoints(out) { var p = Number(out.points || 0); points.textContent = p.toLocaleString() + ' P'; if (lastP !== null && p > lastP) toast('+' + (p - lastP).toLocaleString() + ' P'); lastP = p; }
      CHRecord.api('pointsBalance', {studentId:stu.id}).then(showPoints, function () { points.textContent = '포인트 연결 대기'; });
      window.addEventListener('codingharu:points-balance', function (e) { showPoints(e.detail || {}); });
    }
    if (!stu || !sess || sess.role !== 'student') return;

    // 수업을 연 날을 기록한다. 자정을 넘겨 같은 쪽에서 계속 공부해도 한국 날짜별로 남긴다.
    var studyVisitDay = '', studyVisitPending = false;
    function recordStudyVisit() {
      if (!/\/v\//.test(location.pathname) || document.visibilityState === 'hidden') return;
      var day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
      if (studyVisitDay === day || studyVisitPending) return;
      studyVisitPending = true;
      CHRecord.api('visit', {studentId: stu.id, page: page, title: document.title}).then(function () { studyVisitDay = day; }, function () {}).then(function () { studyVisitPending = false; });
    }
    recordStudyVisit();
    document.addEventListener('visibilitychange', recordStudyVisit);
    document.addEventListener('pointerdown', recordStudyVisit, {passive:true});
    document.addEventListener('keydown', recordStudyVisit, {passive:true});
    document.addEventListener('codingharu:save', recordStudyVisit);

    function fail(err) {
      if (err && err.unpaired) { CHRecord.forgetDevice(); status('기기 등록이 풀렸어요'); return; }
      if (err && /로그인이 풀렸/.test(err.message || '')) { status('로그인이 풀렸어요. 다시 로그인해 주세요.'); return; }
      status('인터넷이 끊겨 이 기기에만 저장했어요. 연결되면 다시 보낼게요.');
    }

    // 최근 연 수업(홈의 '내가 하고 있는 프로젝트')과 수업별 진행(목록의 3/15)을 이 기기에 적어 둔다
    var RKEY = 'codingharu-recent-s' + stu.id, PKEY = 'codingharu-prog-s' + stu.id;
    function jget(k, d) { try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function jput(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
    function pageTitle() { return document.title.replace(/\s*·\s*(?:코드마루|코딩하루)\s*$/, '').trim(); }
    function progOf(k) { var p = jget(PKEY, {})[k]; return p && p.n > 0 ? p : null; }
    function touchRecent(k) {
      if (!k) return;
      var list = jget(RKEY, []).filter(function (x) { return x && x.k !== k; }), p = progOf(k);
      list.unshift({ k: k, t: pageTitle(), at: Date.now(), d: p ? p.d : 0, n: p ? p.n : 0 });
      jput(RKEY, list.slice(0, 30));
    }
    function setProg(k, prog) {
      if (!k || !prog || !(prog.total > 0)) return;
      var all = jget(PKEY, {}); all[k] = { d: Math.min(prog.done || 0, prog.total), n: prog.total, at: Date.now() }; jput(PKEY, all);
      var list = jget(RKEY, []), hit = false;
      list.forEach(function (x) { if (x && x.k === k) { x.d = all[k].d; x.n = all[k].n; x.at = Date.now(); hit = true; } });
      if (hit) { list.sort(function (a, b) { return b.at - a.at; }); jput(RKEY, list); }
    }


    // One workbook can contain many projects. Keep server/workbook keys intact,
    // but use each project's own title, progress and resume URL on the home row.
    function mergeRecentProjects(projects,base) {
      if (!Array.isArray(projects) || !projects.length) return true;
      var list=jget(RKEY, []).filter(function (x) { return x && x.k !== base; }), all=jget(PKEY, {});
      projects.forEach(function (project) {
        if (!project || typeof project.key !== 'string' || !project.key.startsWith(base+'#lesson=') || !/^\d+$/.test(project.key.slice((base+'#lesson=').length))) return;
        if (typeof project.href !== 'string' || !project.href.startsWith(base+'#lesson=') || !/^\d+$/.test(project.href.slice((base+'#lesson=').length))) return;
        if (!(Number.isFinite(project.total) && project.total>0)) return;
        var previous=list.find(function (x) { return x.k===project.key; });
        var at=Number.isFinite(project.at)&&project.at>0?project.at:previous?previous.at:Date.now()-1000;
        var count=Math.max(0,Math.min(Number(project.done)||0,project.total));
        all[project.key]={d:count,n:project.total,at:at};
        list=list.filter(function (x) { return x.k!==project.key; });
        list.push({k:project.key,href:project.href,t:String(project.title||'블록 코딩 프로젝트'),at:at,d:count,n:project.total});
      });
      list.sort(function (a,b) { return b.at-a.at; });
      jput(PKEY,all);jput(RKEY,list.slice(0,30));
      return true;
    }
    function syncRecentProjects() {
      var book=window.CodingHaruWorkbook;
      if (!book || typeof book.recentProjects !== 'function') return false;
      return mergeRecentProjects(book.recentProjects(),page.replace(/index\.html$/, ''));
    }
    function migrateBlockProjects() {
      return fetch(CHRecord.base+'v/coding/recent-project-catalog.json').then(function(r){if(!r.ok)throw new Error('catalog');return r.json();}).then(function(catalog){
        (catalog.courses||[]).forEach(function(course){
          var localKey=course.storage+'-s'+stu.id, saved=jget(localKey,null), visits=jget(localKey+'-projects',{});
          if(!saved||!saved.work||!Array.isArray(saved.done))return;
          var projects=[];
          course.projects.forEach(function(project,id){
            var v=visits[id],used=project.ids.some(function(key){return saved.done.indexOf(key)>=0||Object.prototype.hasOwnProperty.call(saved.work,key);});
            if(!used&&!(v&&project.indices.indexOf(v.index)>=0))return;
            var resume=v&&project.indices.indexOf(v.index)>=0?v.index:project.indices.indexOf(saved.last)>=0?saved.last:project.indices.find(function(n,i){return saved.done.indexOf(project.ids[i])<0;});
            if(!Number.isInteger(resume))resume=project.indices[0];
            projects.push({key:course.path+'#lesson='+(project.indices[0]+1),href:course.path+'#lesson='+(resume+1),title:project.title,done:project.ids.filter(function(key){return saved.done.indexOf(key)>=0;}).length,total:project.ids.length,at:v?v.at:0});
          });
          mergeRecentProjects(projects,course.path);
        });
      });
    }
    document.addEventListener('codingharu:projects',syncRecentProjects);
    document.addEventListener('codingharu:save',syncRecentProjects);
    addEventListener('hashchange',syncRecentProjects);
    addEventListener('pagehide',syncRecentProjects);

    // 완료 표시: 교안을 열었다고 기록하지 않는다. 맨 아래 '완료' 단추를 눌렀을 때만 남기고, 목록에서는 완료한 수업을 흐리게 보여 준다.
    (function () {
      var DKEY = 'codingharu-done-s' + stu.id, IDX = 'done-index';
      var key = subKey(page.replace(/index\.html$/, ''));
      function dget() { try { return JSON.parse(localStorage.getItem(DKEY) || '{}') || {}; } catch (e) { return {}; } }
      function dput(m) { try { localStorage.setItem(DKEY, JSON.stringify(m)); } catch (e) {} }
      function isDone(m, k) { return (m[k] || 0) > 0; }
      function merge(a, b) { var o = {}; [a, b].forEach(function (m) { Object.keys(m || {}).forEach(function (k) { if (!(k in o) || Math.abs(m[k]) > Math.abs(o[k])) o[k] = m[k]; }); }); return o; }
      function count(m) { return Object.keys(m).filter(function (k) { return m[k] > 0; }).length; }
      var cssDone = document.createElement('style'); cssDone.setAttribute('data-ch-app', '');
      cssDone.textContent = '.ch-done-item{opacity:.5;filter:grayscale(.35);position:relative}.ch-done-item::after{content:"✔ 완료";position:absolute;top:8px;right:10px;padding:3px 10px;border-radius:999px;' +
        'background:#0056d2;color:#fff;font:700 13px sans-serif;z-index:2}' +
        '.ch-prog-item{position:relative}.ch-prog-item::after{content:"▶ " attr(data-ch-prog);position:absolute;top:8px;right:10px;padding:3px 10px;border-radius:999px;background:#ff9f1c;color:#fff;font:800 13px sans-serif;z-index:2}' +
        '.ch-recent{margin:6px 0 34px}.ch-recent h2{margin:0 0 4px}.ch-recent .ch-rsub{color:#5b6b8a;font-size:14px;margin:0 0 12px}' +
        '.ch-rrow{display:flex;gap:16px;overflow-x:auto;padding:6px 2px 14px;scroll-snap-type:x mandatory}' +
        '.ch-rcard{flex:0 0 230px;scroll-snap-align:start;display:flex;align-items:stretch;text-decoration:none;color:#14213d;background:#fff;border:1px solid #dbe5f5;border-radius:18px;overflow:hidden;box-shadow:0 6px 16px rgba(0,60,140,.08);transition:transform .15s}' +
        '.ch-rcard:hover{transform:translateY(-3px)}.ch-rnum{flex:0 0 54px;display:flex;align-items:center;justify-content:center;font:900 46px/1 sans-serif;color:#fff;-webkit-text-stroke:2px #0056d2;background:linear-gradient(160deg,#e8f0ff,#cfe0fb)}' +
        '.ch-rbody{padding:12px 14px;min-width:0;flex:1}.ch-rcat{display:inline-block;font:700 11px sans-serif;color:#0056d2;background:#eaf2ff;border-radius:999px;padding:2px 8px}' +
        '.ch-rtitle{font:800 15px/1.35 sans-serif;margin:6px 0 8px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}' +
        '.ch-rbar{height:6px;background:#eef2f8;border-radius:99px;overflow:hidden}.ch-rbar i{display:block;height:100%;background:#ff9f1c}.ch-rmeta{font:700 12px sans-serif;color:#5b6b8a;margin-top:5px}' +
        '#ch-done-wrap{margin:36px auto 96px;text-align:center}#ch-done-btn{font:800 22px sans-serif;padding:16px 64px;border:0;border-radius:999px;background:#0056d2;color:#fff;cursor:pointer}' +
        '#ch-done-btn.on{background:#6b7a72}#ch-done-undo{display:block;margin:10px auto 0;border:0;background:none;color:#6b7a72;font:600 14px sans-serif;text-decoration:underline;cursor:pointer}@media print{#ch-done-wrap{display:none!important}}';
      document.head.appendChild(cssDone);

      // 서버에 맞추기: 쌓아 둔 변경이 있으면 보내고, 서버 목록과 합친다
      var busy = false, again = false;
      function sync(then) {
        if (busy) { again = true; return; } busy = true;
        CHRecord.api('load', { studentId: stu.id, workbook: IDX }).then(function (out) {
          var local = dget(), remote = (out.state && out.state.pages) || {}, all = merge(local, remote);
          dput(all); paint(all);
          var changed = Object.keys(all).some(function (k) { return remote[k] !== all[k]; });
          if (!changed) return;
          var titles = {}; try { titles = JSON.parse(localStorage.getItem(DKEY + '-t') || '{}') || {}; } catch (e) {}
          var lag = Object.keys(all).filter(function (k) { return remote[k] !== all[k]; });
          return CHRecord.api('save', { studentId: stu.id, workbook: IDX, title: '완료한 수업', page: '', state: { pages: all }, progress: { done: count(all), total: Math.max(1, Object.keys(all).length) } }).then(function () {
            return lag.reduce(function (p, k) { return p.then(function () {   // 선생님 화면에 수업별로 보이도록 수업마다 한 줄씩도 남긴다
              return CHRecord.api('save', { studentId: stu.id, workbook: 'done:' + k, title: titles[k] || '완료 · ' + k, page: k, state: { done: all[k] > 0, at: Math.abs(all[k]) }, progress: { done: all[k] > 0 ? 1 : 0, total: 1 } }); }); }, Promise.resolve());
          });
        }).then(function () { busy = false; if (then) then(); if (again) { again = false; sync(); } }, function (e) { busy = false; again = false; paint(dget()); fail(e); });
      }
      function target(a) {
        var h = a.getAttribute('href'); if (!h || h.charAt(0) === '#' || /^[a-z]+:/i.test(h)) return null;
        var u = new URL(h, location.href), i = u.pathname.indexOf('/v/'); if (i < 0) return null;
        return decodeURIComponent(u.pathname.slice(i + 3)).replace(/index\.html$/, '');
      }
      function paint(m) {
        var main = document.querySelector('main') || document.body;
        [].forEach.call(main.querySelectorAll('a[href]'), function (a) {
          if (a.closest('.breadcrumb, .toc, nav, header')) return;
          var t = target(a), p = t ? progOf(t) : null, partial = !!(p && p.d > 0 && p.d < p.n);
          a.classList.toggle('ch-done-item', !!t && !partial && (isDone(m, t) || !!(p && p.d >= p.n)));
          a.classList.toggle('ch-prog-item', partial);
          if (partial) a.setAttribute('data-ch-prog', p.d + ' / ' + p.n); else a.removeAttribute('data-ch-prog');
        });
        var btn = document.getElementById('ch-done-btn'), un = document.getElementById('ch-done-undo');
        if (btn) { var on = isDone(m, key); btn.className = on ? 'on' : ''; btn.textContent = on ? '✔ 완료했어요' : '완료'; un.hidden = !on; }
      }
      var isList = !!document.querySelector('[data-lessons], a.category, a.row') || key === '';
      if (!syncRecentProjects() && !isList) touchRecent(key);
      if (key === '') { recentRow();migrateBlockProjects().then(recentRow).catch(function(){}); }
      if (!isList) {
        var wrap = document.createElement('div'); wrap.id = 'ch-done-wrap'; wrap.setAttribute('data-ch-app', '');
        wrap.innerHTML = '<button type="button" id="ch-done-btn">완료</button><button type="button" id="ch-done-undo" hidden>완료 취소</button>';
        document.body.appendChild(wrap);
        function mark(on) {
          var m = dget(), ts = Date.now(); m[key] = on ? ts : -ts; dput(m); paint(m);
          var title = '완료 · ' + document.title.replace(/\s*·\s*(?:코드마루|코딩하루)\s*$/, '');
          try { var tt = JSON.parse(localStorage.getItem(DKEY + '-t') || '{}') || {}; tt[key] = title; localStorage.setItem(DKEY + '-t', JSON.stringify(tt)); } catch (e) {}
          sync();
        }
        // 서버 pointsRule_ 의 'lesson' 규칙과 같아야 한다. 모든 수업은 점수를 받고, 자체 점수가 있는 곳과 수업이 아닌 폴더만 뺀다.
        function lessonScored_(k) {
          if (/^python\/high\/run\/@[1-6]$/.test(k)) return true;   // 파이썬 기초 융합 미션: 노트북(차시)마다
          if (!/\/$/.test(k)) return false;
          if (/^python\/(?:high\/(?:run\/)?|easy-basic\/)$/.test(k)) return false;
          if (/^(?:admin|assets|docs|downloads|gallery|work|project-lab)\//.test(k)) return false;   // 연구소는 작품을 올릴 때 점수
          if (/^python\/(?:basic|cospro2|farm|robot)\//.test(k) || /^coding\/(?:bebras|block-games|detective|vendor|typing|bounceball|bounceball-react)\//.test(k)) return false;
          if (/^robot\/(?:check|arduino\/editor)\//.test(k)) return false;
          if (/^entry\/(?:[a-z0-9]+-lesson\d+|book1-unit\d+)\/$/.test(k)) return false;   // 엔트리 차시 안내 쪽은 작품 쪽이 점수를 받는다
          if (/^entry\//.test(k)) return /^entry\/[^/]+\/$/.test(k);
          return /^[^/]+\/.+\/$/.test(k);
        }
        document.getElementById('ch-done-btn').onclick = function () { if (!isDone(dget(), key)) { mark(true); if (lessonScored_(key)) document.dispatchEvent(new CustomEvent('codingharu:points',{detail:{kind:'lesson',key:key,label:document.title}})); status('완료로 표시했어요'); } };
        document.getElementById('ch-done-undo').onclick = function () { if (confirm('완료 표시를 취소할까요?')) mark(false); };
      }
      paint(dget()); sync();
      addEventListener('online', function () { sync(); });
      // 홈 두 번째 줄: 내가 하고 있는 프로젝트(1번이 가장 최근)
      function recentRow() {
        var list = jget(RKEY, []).filter(function (x) { return x && x.k; }).slice(0, 12);
        var hero = document.querySelector('main .hero'); if (!hero) return;var existing=document.querySelector('.ch-recent');if(existing)existing.remove();if(!list.length)return;
        var CAT = { entry: '엔트리', scratch: '스크래치', python: '파이썬', coding: '코딩 놀이터', robot: '로봇', roblox: '로블록스', algorithm: '알고리즘', web: '웹 만들기', koi: '정보올림피아드',
          'ai-projects': 'AI 프로젝트', thinking: 'AI 사고력', digital: '중등 디지털', special: '특강', adult: '성인 과정', inquiry: '탐구 포트폴리오', gallery: '작품 게시판', 'project-lab': '프로젝트 연구소', cert: '자격증' };
        var sec = document.createElement('section'); sec.className = 'ch-recent'; sec.setAttribute('data-ch-app', '');
        var h = document.createElement('h2'); h.textContent = stu.name + '의 프로젝트';
        var sub = document.createElement('p'); sub.className = 'ch-rsub'; sub.textContent = '최근에 한 순서예요. 눌러서 이어서 해요.';
        var row = document.createElement('div'); row.className = 'ch-rrow';
        var done = dget();
        list.forEach(function (x, i) {
          var a = document.createElement('a'); a.className = 'ch-rcard'; a.href = x.href || x.k.replace(/@[0-9]+$/, '');
          var num = document.createElement('span'); num.className = 'ch-rnum'; num.textContent = i + 1;
          var body = document.createElement('div'); body.className = 'ch-rbody';
          var cat = document.createElement('span'); cat.className = 'ch-rcat'; cat.textContent = CAT[x.k.split('/')[0]] || '수업';
          var t = document.createElement('div'); t.className = 'ch-rtitle'; t.textContent = x.t || x.k;
          var p = progOf(x.k) || (x.n ? { d: x.d, n: x.n } : null), full = isDone(done, x.k) || !!(p && p.d >= p.n);
          var bar = document.createElement('div'); bar.className = 'ch-rbar'; var fill = document.createElement('i');
          fill.style.width = (full ? 100 : p ? Math.round(p.d * 100 / p.n) : 4) + '%'; if (full) fill.style.background = '#0056d2'; bar.appendChild(fill);
          var meta = document.createElement('div'); meta.className = 'ch-rmeta';
          var d = new Date(x.at), when = (d.getMonth() + 1) + '월 ' + d.getDate() + '일';
          meta.textContent = (full ? '✔ 완료' : p ? p.d + ' / ' + p.n + ' 진행 중' : '열어 봤어요') + ' · ' + when;
          body.append(cat, t, bar, meta); a.append(num, body); row.appendChild(a);
        });
        sec.append(h, sub, row); hero.insertAdjacentElement('afterend', sec);
      }
    })();

    document.dispatchEvent(new Event('codingharu:record-ready'));
    var wb = window.CodingHaruWorkbook;
    if (!wb) return;
    var wbId = wb.id + '-v' + wb.version, metaKey = wb.key + '-meta';
    function meta() { try { return JSON.parse(localStorage.getItem(metaKey) || '{}') || {}; } catch (e) { return {}; } }
    function setMeta(m) { try { localStorage.setItem(metaKey, JSON.stringify(m)); } catch (e) {} }
    // 서버의 한 줄(시트 한 칸)은 45000자까지라서, 길면 값을 줄이지 않고 여러 줄로 나누어 저장한다. 첫 줄에 __parts(몇 줄인지)를 적는다.
    var LIMIT = 38000;
    function split(state) {
      if (JSON.stringify(state).length <= LIMIT) return [state];
      var out = [{}], size = 2;
      Object.keys(state).forEach(function (k) {
        var n = JSON.stringify(k).length + JSON.stringify(state[k]).length + 2;
        if (size + n > LIMIT && Object.keys(out[out.length - 1]).length) { out.push({}); size = 2; }
        out[out.length - 1][k] = state[k]; size += n;
      });
      return out;
    }
    function bodies() {
      var ps = split(wb.getState()), prog = wb.progress(), list = [];
      setProg(subKey(page.replace(/index\.html$/, '')), prog);
      for (var i = ps.length - 1; i >= 1; i--) list.push({ studentId: stu.id, workbook: wbId + '~' + (i + 1), title: wb.title + ' (이어서 ' + (i + 1) + ')', page: page, state: ps[i], progress: { done: 0, total: 0 } });
      var first = ps[0]; if (ps.length > 1) first.__parts = ps.length;
      list.push({ studentId: stu.id, workbook: wbId, title: wb.title, page: page, state: first, progress: prog });   // 첫 줄은 맨 마지막에 저장
      return list;
    }
    var timer = null, sending = false;
    function push() {
      clearTimeout(timer); timer = null;
      if (sending) { timer = setTimeout(push, 1500); return; }
      sending = true;
      bodies().reduce(function (p, b) { return p.then(function () { return CHRecord.api('save', b); }); }, Promise.resolve()).then(function (out) {
        setMeta({ updatedAt: out.updatedAt, dirty: false });
        status('선생님 기록에도 저장했어요');
      }, fail).then(function () { sending = false; });
    }
    function flush() {
      if (!meta().dirty) return;
      var bs = bodies(); if (bs.length > 1) return;   // 길어서 여러 줄이면 창을 닫을 때는 보내지 않고, 다음에 열 때 보낸다
      CHRecord.config().then(function (c) {
        var data = Object.assign({ action: 'save', token: dev && dev.token, sid: sess && sess.sid }, bs[0]);
        try { navigator.sendBeacon(c.apiUrl, new Blob([JSON.stringify(data)], { type: 'text/plain;charset=utf-8' })); } catch (e) {}
      });
    }
    document.addEventListener('codingharu:save', function () {
      setMeta({ updatedAt: Date.now(), dirty: true });
      status('저장하는 중…');
      clearTimeout(timer); timer = setTimeout(push, 1500);
    });
    addEventListener('online', function () { if (meta().dirty) push(); });
    addEventListener('pagehide', flush);

    // 처음 열 때: 서버 기록이 더 새로우면 화면에 채우고, 이 기기 것이 더 새로우면 서버로 보낸다
    status('기록을 불러오는 중…');
    function loadAll() {
      return CHRecord.api('load', { studentId: stu.id, workbook: wbId }).then(function (out) {
        var n = out.state && out.state.__parts;
        if (!(n > 1)) return out;
        var rest = []; for (var i = 2; i <= n; i++) rest.push(i);
        return rest.reduce(function (p, i) { return p.then(function () { return CHRecord.api('load', { studentId: stu.id, workbook: wbId + '~' + i }).then(function (o2) { Object.assign(out.state, o2.state || {}); }); }); }, Promise.resolve()).then(function () { delete out.state.__parts; return out; });
      });
    }
    loadAll().then(function (out) {
      var m = meta();
      if (out.state && out.updatedAt > (m.updatedAt || 0) && !m.dirty) {
        wb.applyState(out.state, { message: '선생님 기록에 있던 내용을 불러왔어요.' });
        setMeta({ updatedAt: out.updatedAt, dirty: false });
        status('기록을 불러왔어요');
      } else if (m.dirty || (!out.state && Object.keys(wb.getState()).length)) {
        push();
      } else status('기록과 같아요');
      syncRecentProjects();
    }, fail);
  });
})();

// 집 연습 모드(교안 비밀번호 없이 학생 로그인으로 연 기기): 맨 위에 안내 띠를 붙이고, 열 수 없는 수업 링크는 흐리게 하고 자물쇠를 단다
(function () {
  if (!window.CHRecord || !/\/v\//.test(location.pathname)) return;
  var root = CHRecord.base + 'v/';
  fetch(root + '__home.json', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d || !Array.isArray(d.home)) return;
    var home = d.home;
    function allowed(rel) {
      if (rel.indexOf('/') < 0 || rel.indexOf('assets/') === 0) return true;
      if (home.some(function (p) { return rel.indexOf(p) === 0; })) return true;
      if (/(^|\/)(index\.html)?$/.test(rel)) { var dir = rel.replace(/index\.html$/, ''); return home.some(function (p) { return p.indexOf(dir) === 0; }); }
      return false;
    }
    var st = document.createElement('style');
    st.textContent = '.ch-home-bar{position:fixed;left:12px;bottom:12px;z-index:2147483000;max-width:min(560px,calc(100% - 24px));background:#fff7d6;color:#4a3a00;border:1px solid #f0d878;border-radius:12px;box-shadow:0 6px 20px #0002;padding:8px 14px;font:600 14px/1.6 sans-serif}' +
      '.ch-home-bar a{color:#0b4fb3;margin:0 6px;white-space:nowrap}.ch-locked{opacity:.45;filter:grayscale(1)}.ch-locked::after{content:" 🔒";filter:none}';
    document.head.appendChild(st);
    var bar = document.createElement('div'); bar.className = 'ch-home-bar'; bar.setAttribute('role', 'note');
    bar.appendChild(document.createTextNode('집 연습 모드 · 선생님이 열어 둔 수업만 열려요: '));
    (d.items || home.map(function (p) { return { path: p, title: p }; })).forEach(function (it) {
      var a = document.createElement('a'); a.href = root + it.path; a.textContent = it.title; bar.appendChild(a);
    });
    document.body.appendChild(bar);
    document.querySelectorAll('a[href]').forEach(function (a) {
      if (bar.contains(a)) return;
      var u; try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return; }
      if (u.origin !== location.origin || u.pathname.indexOf(new URL(root).pathname) !== 0) return;
      var rel = decodeURIComponent(u.pathname.slice(new URL(root).pathname.length));
      if (!allowed(rel)) { a.classList.add('ch-locked'); a.title = '학원에서 여는 수업이에요'; }
    });
  }).catch(function () {});
})();
