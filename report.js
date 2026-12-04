// 선생님 관리 메뉴의 학부모 월간 리포트: 기록(완료 수업·워크북 진도·포인트)과 선생님 한마디로 한 장짜리 그림을 만들어 카톡 등으로 보낸다
(function (g) {
  var W = 1080, PAD = 72;
  var C = { bg: '#f7f5ff', card: '#ffffff', ink: '#231d38', sub: '#5f586b', violet: '#5b3fa0', lime: '#d6ff83', line: '#e4dff2', night: '#15102c' };
  var FONT = '"Noto Sans KR","Apple SD Gothic Neo","Malgun Gothic",sans-serif';

  function el(tag, text, cls) { var e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; }
  function ym(ms) { var d = new Date(Number(ms) + 9 * 3600000); return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2); }
  function monthLabel(v) { var p = v.split('-'); return p[0] + '년 ' + Number(p[1]) + '월'; }
  function fileName(name,month,copy){var safe=String(name||'학생').replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').trim().replace(/[. ]+$/,'').slice(0,70)||'학생';return safe+'_'+Number(String(month).split('-')[1])+'월'+(copy>1?' ('+copy+')':'')+'.png';}
  // 교사가 작성한 월별 수업 횟수 문장만 사용한다. 앱 방문/완료 체크로 추정하지 않는다.
  function lessonCount(comment){var m=String(comment||'').match(/^이번 달에는 총 (\d{1,2})회 수업에 참여했습니다\./);return m?Number(m[1]):null;}
  function withLessonCount(comment,count){var body=String(comment||'').replace(/^이번 달에는 총 \d{1,2}회 수업에 참여했습니다\.\s*/,'').trim();return (count==null?'':'이번 달에는 총 '+count+'회 수업에 참여했습니다.\n\n')+body;}
  function cleanTitle(t) { return String(t || '').replace(/\s*[·|]\s*코드마루\s*$/, '').trim() || '이름 없는 수업'; }
  function bindPhotoDrop(target, addFiles, enabled) {
    target.classList.add('report-drop');
    target.appendChild(el('span', '사진을 여기로 끌어 놓거나 파일을 선택하세요.', 'report-drop-help'));
    function files(e) { return e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0; }
    ['dragenter','dragover'].forEach(function (type) { target.addEventListener(type, function (e) { if (!files(e)) return; e.preventDefault(); e.stopPropagation(); var ok=!enabled||enabled(); e.dataTransfer.dropEffect=ok?'copy':'none'; target.classList.toggle('drag-over',ok); }); });
    target.addEventListener('dragleave',function(e){if(!e.relatedTarget||!target.contains(e.relatedTarget))target.classList.remove('drag-over');});
    target.addEventListener('drop',function(e){if(!files(e))return;e.preventDefault();e.stopPropagation();target.classList.remove('drag-over');if(!enabled||enabled())addFiles(Array.prototype.slice.call(e.dataTransfer.files||[]));});
  }

  // 한 학생의 한 달 기록을 모은다
  function collect(d, student, month) {
    var done = [], progress = [], seen = {};
    var robot = d.workbooks.filter(function (w) { return w.studentId === student.id && w.workbook === 'python-robot-v1' && w.unit === '차시'; })[0];
    var robotAdded = false;
    d.workbooks.forEach(function (w) {
      if (w.studentId !== student.id || !w.updatedAt || ym(w.updatedAt) !== month) return;
      var wb = String(w.workbook);
      if (/^coding-games-easy-v\d/.test(wb) || /^(?:done:)?(?:coding\/(?:block-games|bounceball|parkour)(?:\/|$)|games\/)/.test(wb)) return;
      if (w.project && w.total && w.done >= w.total) { done.push({title:cleanTitle(w.title),at:w.updatedAt}); return; }
      if (wb === 'python-robot-v1' || /^done:python\/robot\/(?:index\.html)?$/.test(wb)) {
        if (robotAdded) return; robotAdded = true;
        var r = robot || w;
        if (robot && !robot.needsReview && robot.done === 12) done.push({title: '파이썬 로봇 코딩', at: r.updatedAt});
        else progress.push({title: '파이썬 로봇 코딩', done: robot ? robot.done : 0, total: 12, unit: '차시', needsReview: !robot || robot.needsReview, at: r.updatedAt});
        return;
      }
      if (wb.indexOf('done:') === 0) { if (w.done > 0) done.push({ title: cleanTitle(w.title), at: w.updatedAt }); return; }
      if (wb === 'done-index' || /~\d+$/.test(wb)) return;
      var t = cleanTitle(w.title);
      if (seen[t]) return; seen[t] = 1;
      if (w.total && w.done >= w.total) return;   // 다 끝낸 워크북은 '진행 중'에 넣지 않는다
      progress.push({ title: t, done: w.done || 0, total: w.total || 0, unit:w.unit, needsReview:w.needsReview, at: w.updatedAt });
    });
    done.sort(function (a, b) { return a.at - b.at; });
    progress.sort(function (a, b) { return b.at - a.at; });
    var earned = 0;
    (d.pointHistory || []).forEach(function (r) { if (r.studentId === student.id && r.at && ym(r.at) === month && r.amount > 0) earned += r.amount; });
    var works=(Array.isArray(d.works)?d.works:[]).filter(function(w){return String(w.studentId)===String(student.id)&&String(w.day||'').slice(0,7)===month;});
    return { done: done, progress: progress, works:works,slug:student.slug||'',earned: earned, points: student.points || 0, typing: Array.isArray(d.typing) ? d.typing : [], studyDays:Array.isArray(d.studyDays)?d.studyDays.length:null };
  }

  // 글을 폭에 맞춰 어절(띄어쓰기) 단위로 줄을 나눈다. 한 어절이 한 줄보다 길 때만 글자 단위로 끊는다
  function wrap(ctx, text, width) {
    var lines = [];
    String(text || '').split('\n').forEach(function (para) {
      var line = '';
      para.split(/\s+/).filter(Boolean).forEach(function (word) {
        var next = line ? line + ' ' + word : word;
        if (ctx.measureText(next).width <= width) { line = next; return; }
        if (line) lines.push(line);
        line = '';
        Array.from(word).forEach(function (ch) {
          if (ctx.measureText(line + ch).width > width && line) { lines.push(line); line = ch; } else line += ch;
        });
      });
      lines.push(line);
    });
    return lines;
  }

  function draw(info) {
    var c = document.createElement('canvas'), ctx = c.getContext('2d');
    var inner = W - PAD * 2;
    // 먼저 높이를 계산하기 위해 두 번 그린다 (1번: 재기, 2번: 그리기)
    function paint(real) {
      var y = 0;
      function text(t, x, size, color, weight) { if (real) { ctx.font = (weight || 400) + ' ' + size + 'px ' + FONT; ctx.fillStyle = color; ctx.fillText(t, x, y); } }
      function setFont(size, weight) { ctx.font = (weight || 400) + ' ' + size + 'px ' + FONT; }
      // 머리
      if (real) { ctx.fillStyle = C.night; ctx.fillRect(0, 0, W, 250); }
      y = 92; text('코드마루 월간 리포트', PAD, 30, C.lime, 700);
      y = 160; text(info.name + ' 학생', PAD, 54, '#ffffff', 800);
      y = 212; text(monthLabel(info.month) + (info.group ? ' · ' + info.group : ''), PAD, 28, '#c9bfdc', 500);
      y = 250;
      // 학부모에게 의미 있는 이번 달 기록만 표시한다. 앱 기록을 출석 일수로 부르지 않는다.
      y += 44;
      var stats=[];
      var lessons=lessonCount(info.comment);
      if(lessons!==null)stats.push(['이번 달 참여한 수업',lessons+'회']);
      if(info.data.earned>0)stats.push(['이번 달 학습 포인트','+'+info.data.earned.toLocaleString()]);
      var works=info.data.works||[];if(works.length)stats.push(['이번 달 만든 작품',works.length+'개']);
      var boxW = stats.length?(inner-16*(stats.length-1))/stats.length:inner;
      stats.forEach(function (s, i) {
        var x = PAD + i * (boxW + 16);
        if (real) { ctx.fillStyle = C.card; roundRect(ctx, x, y, boxW, 150, 22); ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke(); }
        var yy = y; y = yy + 56; text(s[0], x + 28, 26, C.sub, 500); y = yy + 118; text(s[1], x + 28, 46, C.violet, 800); y = yy;
      });
      if(stats.length)y+=150+54;
      // 선생님의 실제 관찰과 다음 계획을 하나의 성장 이야기로 전달한다.
      if(withLessonCount(info.comment,null)||info.plan){
        text('선생님이 전하는 성장 이야기',PAD,34,C.ink,800);y+=22;
        if(real){ctx.fillStyle=C.lime;ctx.fillRect(PAD,y,64,6);}y+=30;setFont(30,400);
        var story=[withLessonCount(info.comment,null),info.plan?'다음 배움: '+info.plan:''].filter(Boolean).join('\n\n');
        var lines=wrap(ctx,story,inner-64),boxH=lines.length*48+56;
        if(real){ctx.fillStyle='#efeaff';roundRect(ctx,PAD,y,inner,boxH,22);ctx.fill();}
        var y0=y;y+=62;lines.forEach(function(ln){text(ln,PAD+32,30,C.ink,400);y+=48;});y=y0+boxH+56;
      }
      function section(title, items, empty) {
        text(title, PAD, 34, C.ink, 800); y += 22;
        if (real) { ctx.fillStyle = C.lime; ctx.fillRect(PAD, y, 64, 6); }
        y += 46;
        setFont(30, 400);
        if (!items.length) { text(empty, PAD, 30, C.sub, 400); y += 52; }
        items.forEach(function (it) {
          wrap(ctx, it, inner - 40).forEach(function (ln, i) { if (i === 0) text('•', PAD, 30, C.violet, 800); text(ln, PAD + 34, 30, C.ink, 400); y += 46; });
          y += 8;
        });
        y += 34;
      }
      if(info.data.done.length)section('이번 달 마무리한 배움',info.data.done.slice(0,12).map(function(x){return x.title;}).concat(info.data.done.length>12?['그 밖에 '+(info.data.done.length-12)+'개']:[]),'');
      var progress=info.data.progress.filter(function(x){return !x.needsReview&&x.done>0;});
      if(progress.length)section('차근차근 배우고 있어요',progress.slice(0,12).map(function(x){return x.title+(x.total?' · '+x.done+'/'+x.total+(x.unit||'항목'):'');}),'');
      if(works.length){section('이번 달 만든 작품',works.map(function(w){var lines=[w.title];if(w.desc)lines.push(w.desc);var process=w.process||{};[['usage','사용방법·조작법'],['question','탐구한 질문'],['improvement','직접 개선한 점'],['explanation','스스로 설명할 수 있는 부분'],['next','다음 도전']].forEach(function(field){if(process[field[0]])lines.push(field[1]+' · '+String(process[field[0]]).slice(0,200));});return lines.join('\n');}),'');
        if(/^[a-z]{1,6}\d{0,3}$/.test(info.data.slug||'')){setFont(24,400);text('작품 모아 보기 · codemaru.kr/'+info.data.slug,PAD,24,C.sub,500);y+=42;}
      }
      var typing = (info.data.typing || []).filter(function (r) { return (r.lang === 'ko' || r.lang === 'en') && Number.isFinite(r.speed) && r.speed > 0 && r.speed < 2000 && r.accuracy >= 0 && r.accuracy <= 100; });
      if (typing.length) section('타자 연습', typing.map(function (r) { return (r.lang === 'ko' ? '한글' : '영어') + (r.best ? ' 최고 ' : ' 최근 ') + r.speed + '타/분 · 정확도 ' + r.accuracy + '%'; }), '');
      // 과거 저장된 diagnosis도 학부모 이미지에는 넣지 않는다.
      // 이번 달 수업 사진(넣은 장수만큼): 1장이면 넓게, 2장 이상이면 두 칸씩. 홀수면 마지막 한 장을 넓게. 칸에 맞게 가운데를 잘라 채운다
      var photos = (info.photos || []).filter(function (im) { return im && (im.naturalWidth || im.width); });
      if (photos.length) {
        text('이번 달 수업 사진', PAD, 34, C.ink, 800); y += 22;
        if (real) { ctx.fillStyle = C.lime; ctx.fillRect(PAD, y, 64, 6); }
        y += 30;
        var cols = photos.length === 1 ? 1 : 2, gap = 16, cw = (inner - gap * (cols - 1)) / cols, ch = Math.round(cw * (cols === 1 ? 0.66 : 0.75));
        photos.forEach(function (im, i) {
          if (!real) return;
          var x = PAD + (i % cols) * (cw + gap), yy = y + Math.floor(i / cols) * (ch + gap), w = cw;
          if (cols === 2 && i === photos.length - 1 && photos.length % 2 === 1) { x = PAD; w = inner; }
          var iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height, sc = Math.max(w / iw, ch / ih), sw = w / sc, sh = ch / sc;
          ctx.save(); roundRect(ctx, x, yy, w, ch, 18); ctx.clip();
          ctx.drawImage(im, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, yy, w, ch); ctx.restore();
        });
        y += Math.ceil(photos.length / cols) * (ch + gap) - gap + 56;
      }
      // 바닥
      text('코드마루 코딩·AI 탐구학원 · 010-9855-1322', PAD, 24, C.sub, 500); y += 40;
      return y + 20;
    }
    c.width = W; c.height = 400; ctx.textBaseline = 'alphabetic';
    var h = paint(false);
    c.height = Math.ceil(h);
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, c.height);
    paint(true);
    return c;
  }
  function roundRect(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  // 관리 메뉴 안에 리포트 칸을 붙인다. d = admin 응답, students = 지금 반 필터에 맞는 학생
  function mount(box, d, students, say) {
    var wrapEl = el('div', null, 'report-box');
    wrapEl.appendChild(el('h3', '학부모 월간 리포트', 'sec'));
    var form = el('form'), who = el('select'), month = el('input'), plan = el('input'), comment = el('textarea'), make = el('button', '리포트 만들기');
    who.setAttribute('aria-label', '학생 선택'); who.required = true;
    var blank = el('option', '학생을 선택하세요'); blank.value = ''; who.appendChild(blank);
    students.forEach(function (s) { var o = el('option', s.name + (s.group ? ' · ' + s.group : '')); o.value = s.id; who.appendChild(o); });
    month.type = 'month'; month.min = '2026-11'; month.max = ym(Date.now()); month.value = ym(d.now || Date.now()); month.required = true; month.setAttribute('aria-label', '리포트 달');
    plan.type = 'text'; plan.maxLength = 120; plan.placeholder = '다음 달 계획 (선택)'; plan.setAttribute('aria-label', '다음 달 계획');
    comment.maxLength = 400; comment.rows = 3; comment.placeholder = '이번 달 배운 내용, 칭찬할 모습, 다음 배움'; comment.setAttribute('aria-label', '선생님이 전하는 성장 이야기'); comment.required = true;
    make.type = 'submit';
    // 수업 사진(선택, 8장까지): 기기에서 가로·세로 1280 이하 JPEG 로 줄여 둔다. 리포트 그림·학부모 링크·이메일에 함께 들어간다
    var photoBox = el('div', null, 'report-photos'), pick = el('input'), thumbs = el('div', null, 'report-thumbs');
    var photos = [], photosChanged = false, MAXP = 8, photoVersion = 0, buildVersion = 0;
    pick.type = 'file'; pick.accept = 'image/*'; pick.multiple = true; pick.setAttribute('aria-label', '수업 사진 고르기 (8장까지)');
    var pickLabel = el('label', '수업 사진 (선택 · 8장까지) ', 'report-pick'); pickLabel.appendChild(pick);
    photoBox.append(pickLabel, thumbs);
    function shrink(file) {
      return new Promise(function (resolve) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          var sc = Math.min(1, 1280 / Math.max(im.naturalWidth, im.naturalHeight)), cv = document.createElement('canvas');
          cv.width = Math.round(im.naturalWidth * sc); cv.height = Math.round(im.naturalHeight * sc);
          var cx = cv.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, cv.width, cv.height); cx.drawImage(im, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          var data = cv.toDataURL('image/jpeg', 0.82); if (data.length > 1900000) data = cv.toDataURL('image/jpeg', 0.6);
          var out = new Image(); out.onload = function () { resolve({ url: data, img: out }); }; out.onerror = function () { resolve(null); }; out.src = data;
        };
        im.onerror = function () { URL.revokeObjectURL(url); resolve(null); };
        im.src = url;
      });
    }
    function drawThumbs() {
      thumbs.textContent = '';
      photos.forEach(function (p, i) {
        var f = el('figure'), im = el('img'), x = el('button', '✕');
        im.src = p.url; im.alt = '수업 사진 ' + (i + 1); x.type = 'button'; x.setAttribute('aria-label', '사진 ' + (i + 1) + ' 빼기');
        x.onclick = function () { photoVersion++; make.disabled = false; photos.splice(i, 1); photosChanged = true; invalidate(); drawThumbs(); };
        f.append(im, x); thumbs.appendChild(f);
      });
      pick.disabled = photos.length >= MAXP;
    }
    function addPhotos(selected) {
      var files = Array.prototype.slice.call(selected || []).filter(function (f) { return /^image\//.test(f.type); });
      if (!files.length) { say('사진 파일을 골라 주세요.'); return; }
      var version = ++photoVersion; invalidate(); make.disabled = true; pick.disabled = true;
      if (photos.length + files.length > MAXP) say('사진은 ' + MAXP + '장까지예요. 앞의 ' + (MAXP - photos.length) + '장만 넣었어요.');
      files = files.slice(0, MAXP - photos.length); pick.value = '';
      Promise.all(files.map(shrink)).then(function (list) { if (version !== photoVersion) return; list.forEach(function (p) { if (p) photos.push(p); }); photosChanged = true; make.disabled = false; invalidate(); drawThumbs(); });
    }
    pick.onchange = function () { addPhotos(pick.files); };
    bindPhotoDrop(pickLabel,addPhotos,function(){return !pick.disabled;});
    function resetSelection() { photoVersion++; photos = []; photosChanged = false; make.disabled = false; comment.value = ''; refresh.checked = false; drawThumbs(); invalidate(); }
    who.onchange = resetSelection;
    var refresh = el('input'), refreshLab = el('label', null, 'report-refresh'); refresh.type = 'checkbox';
    refreshLab.append(refresh, document.createTextNode(' 지난 달 숫자를 지금 기록으로 다시 계산 (보통은 그대로 두세요)'));
    function refreshUi() { refreshLab.hidden = !(month.value && month.value < ym(Date.now())); if (refreshLab.hidden) refresh.checked = false; }
    month.addEventListener('change', function () { resetSelection(); refreshUi(); }); refreshUi();
    form.append(who, month, plan, comment, photoBox, refreshLab, make);
    var out = el('div', null, 'report-out');
    wrapEl.append(form, out);
    box.appendChild(wrapEl);
    function invalidate() { buildVersion++; make.disabled = false; if (out) out.replaceChildren(); }
    plan.addEventListener('input', invalidate); comment.addEventListener('input', invalidate); refresh.addEventListener('change', invalidate);
    form.onsubmit = function (e) {
      e.preventDefault();
      var s = students.filter(function (x) { return x.id === who.value; })[0]; if (!s) return;
      // 지난 달은 저장해 둔 기록(보낸 날의 숫자·목록)으로 그린다. '다시 계산'을 고르면 지금 기록으로 새로 만든다
      if (!/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month.value) || (month.value < '2026-11' || month.value > ym(Date.now()))) { say('리포트는 2026년 11월부터 작성할 수 있어요.'); return; }
      var job = { version: ++buildVersion, student: s, month: month.value, plan: plan.value.trim(), comment: comment.value.trim(), refresh: refresh.checked, sending: photosChanged ? photos.slice() : null };
      out.replaceChildren(); make.disabled = true; say('선택한 달의 기록을 확인하고 리포트를 만드는 중이에요…');
      // Use the server's full monthly data, not the admin summary's latest 200 point rows.
      saveJob(job, false).then(function (saved) {
        if (job.version !== buildVersion) return;
        if (!saved.link) throw new Error('학부모 링크를 받지 못했어요. 다시 만들어 주세요.');
        var params = new URL(saved.link, location.href).searchParams;
        if (params.get('s') !== s.id) throw new Error('리포트 학생 정보가 맞지 않아요. 다시 만들어 주세요.');
        return CHRecord.api('parentReport', { s: params.get('s'), t: params.get('t'), m: job.month }).then(function (data) {
          if (job.version !== buildVersion) return;
          if (data.unavailable || data.month !== job.month || !data.student || data.student.id !== s.id) throw new Error('선택한 학생·달의 리포트를 확인하지 못했어요.');
          return Promise.all(((data.report && data.report.photos) || []).map(function (src) { return new Promise(function (resolve) { var image = new Image(); image.onload = function () { resolve(image); }; image.onerror = function () { resolve(null); }; image.src = src; }); })).then(function (images) {
            if (job.version !== buildVersion) return;
            build(job, data, images.filter(Boolean), saved.link);
          });
        });
      }).catch(function (error) { if (job.version === buildVersion) say(error.message || '리포트를 만들지 못했어요.'); }).then(function () { if (job.version === buildVersion) make.disabled = false; });
    };
    function saveJob(job, email) {
      var req = { auth: CHRecord.auth(), studentId: job.student.id, month: job.month, plan: job.plan, comment: job.comment, email: !!email, refresh: job.refresh };
      var sending = job.sending;
      if (sending) req.photos = sending.map(function (p) { return p.url; });
      return CHRecord.api('reportSave', req).then(function (result) { job.sending = null; if (sending && job.version === buildVersion) photosChanged = false; return result; });
    }
    function build(job, data, images, readyLink) {
      var s = job.student;
      var info = { name: data.student.name, group: data.student.group, month: job.month, plan: data.report ? data.report.plan : job.plan, comment: data.report ? data.report.comment : job.comment, diagnosis: data.report && data.report.diagnosis, data: collect(data, data.student, job.month), photos: images };
      var canvas = draw(info);
      out.textContent = '';
      var img = el('img'); img.alt = info.name + ' 학생 ' + monthLabel(job.month) + ' 리포트'; img.src = canvas.toDataURL('image/png'); out.appendChild(img);
      var fname = fileName(info.name,job.month);
      // 카톡 보내기 한 번에 그림 + 안내글(학부모 링크 포함)을 넘긴다.
      // navigator.share 는 누른 순간에 바로 불러야 해서(서버를 기다리면 막힌다) 그림 파일과 링크를 미리 준비해 둔다.
      var file = null, link = readyLink, linkNote = el('p', '학부모 링크 준비됨 · 안내글에 함께 들어가요', 'report-link');
      canvas.toBlob(function (blob) { file = new File([blob], fname, { type: 'image/png' }); }, 'image/png');
      function message() {
        var summary=[],lessons=lessonCount(info.comment);if(lessons!==null)summary.push('이번 달 수업 '+lessons+'회');if(info.data.earned>0)summary.push('학습 포인트 +'+info.data.earned.toLocaleString());
        return '[코드마루] ' + info.name + ' 학생 ' + monthLabel(info.month) + ' 리포트를 보내드려요.\n' +
          summary.join(' · ') +
          (link ? '\n\n리포트 자세히 보기(언제든 다시 열 수 있어요)\n' + link : '');
      }
      function copy(text) { return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text) : Promise.reject(); }
      var bar = el('div', null, 'bar'), share = el('button', '카톡으로 보내기 (그림 + 안내글)'), copyBtn = el('button', '안내글만 복사'), save = el('a', '그림 저장');
      share.type = copyBtn.type = 'button'; copyBtn.className = 'ghost';
      save.href = img.src; save.download = fname; save.className = 'ghost-link';
      share.onclick = function () {
        var text = message();
        copy(text).catch(function () {});           // 카톡이 그림만 받고 글을 빼먹을 때 붙여 넣을 수 있게 먼저 복사(공유는 누른 기회를 써 버린다)
        if (file && navigator.canShare && navigator.canShare({ files: [file], text: text })) {
          navigator.share({ files: [file], text: text, title: fname })
            .then(function () { say('보냈어요. 카톡에 글이 안 보이면 대화창을 길게 눌러 붙여넣기 하면 안내글이 들어가요.', true); }, function () {});
        } else {
          save.click();
          say('이 기기는 바로 보내기를 지원하지 않아 그림을 저장하고 안내글을 복사했어요. 카톡에서 사진을 보내고 안내글을 붙여 넣어 주세요.', true);
        }
      };
      copyBtn.onclick = function () {
        var text = message();
        copy(text).then(function () { say('안내글을 복사했어요. 카톡 대화창에 붙여 넣어 주세요.', true); }, function () { window.prompt('이 글을 복사해 보내 주세요', text); });
      };
      bar.append(share, copyBtn, save);
      // 이메일로 보내기와 다음 학생으로 넘어가기
      var bar2 = el('div', null, 'bar'), mailBtn = el('button', '학부모 이메일로도 보내기'), nextBtn = el('button', '다음 학생 →');
      mailBtn.type = nextBtn.type = 'button'; mailBtn.className = nextBtn.className = 'ghost';
      function saveReport(email) {
        return saveJob(job, email)
          .catch(function (err) { throw new Error(/알 수 없는 요청/.test(err.message) ? '기록 서버(Apps Script)를 새 버전으로 배포해야 학부모 링크·이메일을 쓸 수 있어요. 그림은 지금도 보낼 수 있어요.' : err.message); });
      }
      mailBtn.onclick = function () {
        mailBtn.disabled = true; say('저장하고 보내는 중…', true);
        saveReport(true).then(function (r) { say(r.sent ? '학부모 이메일 ' + r.sent + '곳에 보냈어요.' : '시트 \'학부모\' 탭에 이 학생의 이메일과 수신 동의(Y)가 없어 이메일은 보내지 않았어요.', !!r.sent); }, function (err) { say(err.message); })
          .then(function () { mailBtn.disabled = false; });
      };
      var idx = who.selectedIndex, last = idx >= who.options.length - 1;
      nextBtn.disabled = last; if (last) nextBtn.textContent = '마지막 학생이에요';
      nextBtn.onclick = function () {   // 달·계획은 그대로 두고 학생과 한마디만 바꾼다
        who.selectedIndex = idx + 1; resetSelection(); say('');
        comment.focus(); wrapEl.scrollIntoView({ block: 'start', behavior: 'smooth' });
      };
      bar2.append(mailBtn, nextBtn);
      out.append(linkNote, bar, bar2);
      if (!info.data.done.length && !info.data.progress.length) say('이 달에는 기록이 없어요. 선생님의 관찰을 담은 성장 이야기를 중심으로 작성해 주세요.');
    }
  }

  g.CHReport = { mount: mount, collect: collect, draw: draw, monthOf: ym, bindPhotoDrop:bindPhotoDrop,lessonCount:lessonCount,withLessonCount:withLessonCount,fileName:fileName };
})(window);
