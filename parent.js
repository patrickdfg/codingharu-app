// Only the latest requested, actually saved month may render, including after slow photo loads.
(function () {
  var q = new URLSearchParams(location.search), student = q.get('s'), token = q.get('t');
  var current = q.get('m') || '', months = [], requestId = 0, firstMonth = '2026-11';
  var $ = function (id) { return document.getElementById(id); };
  function label(m) { var p = m.split('-'); return p[0] + '년 ' + Number(p[1]) + '월'; }
  function neighbors() { return { previous: months.filter(function (m) { return m < current; }).pop(), next: months.filter(function (m) { return m > current; })[0] }; }
  function navigation() {
    var select = $('label'), options = document.createDocumentFragment();
    if (months.indexOf(current) < 0) { var placeholder = document.createElement('option'); placeholder.textContent = current ? label(current) + ' · 미작성' : '작성된 리포트 없음'; placeholder.value = current; placeholder.disabled = true; placeholder.selected = true; options.appendChild(placeholder); }
    months.forEach(function (m) { var option = document.createElement('option'); option.value = m; option.textContent = label(m); option.selected = m === current; options.appendChild(option); });
    select.replaceChildren(options); var n = neighbors(); $('prev').disabled = !n.previous; $('next').disabled = !n.next; $('nav').hidden = months.length === 0;
  }
  async function load(month) {
    var m = /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month || '') ? month : '';
    if (m && m < firstMonth) m = firstMonth;
    var id = ++requestId; current = m; navigation();
    $('msg').hidden = false; $('msg').textContent = '리포트를 불러오는 중이에요…'; $('out').replaceChildren();
    try {
      var d = await CHRecord.api('parentReport', { s: student, t: token, m: m });
      if (id !== requestId) return;
      months = (Array.isArray(d.availableMonths) ? d.availableMonths : d.report && d.month ? [d.month] : [])
        .filter(function (v, i, all) { return /^\d{4}-(?:0[1-9]|1[0-2])$/.test(v) && v >= firstMonth && all.indexOf(v) === i; }).sort();
      if (d.unavailable || !d.student || !d.report) {
        navigation(); $('msg').textContent = m ? label(m) + ' 리포트는 아직 작성되지 않았어요. 작성된 달을 선택해 주세요.' : '아직 작성된 리포트가 없어요. 학원에서 리포트를 작성하면 볼 수 있어요.'; return;
      }
      var selected = d.month || m;
      if ((m && selected !== m) || months.indexOf(selected) < 0) throw new Error('선택한 달과 다른 리포트가 도착했어요. 다시 열어 주세요.');
      var photos = await Promise.all((d.report.photos || []).map(function (src) { return new Promise(function (resolve) { var image = new Image(); image.onload = function () { resolve(image); }; image.onerror = function () { resolve(null); }; image.src = src; }); }));
      if (id !== requestId) return;
      photos = photos.filter(Boolean); current = selected;
      var info = { name: d.student.name, group: d.student.group, month: selected, plan: d.report.plan, comment: d.report.comment || '이 달의 선생님 한마디는 아직 없어요.', diagnosis: d.report.diagnosis, data: CHReport.collect(d, d.student, selected), photos: photos };
      var image = new Image(); image.alt = d.student.name + ' 학생 ' + label(selected) + ' 리포트'; image.src = CHReport.draw(info).toDataURL('image/png');
      var content = document.createDocumentFragment(); content.appendChild(image);
      var works=info.data.works||[];
      if(works.length){
        var section=document.createElement('section'),heading=document.createElement('h2');heading.textContent='작품 열어보기';section.appendChild(heading);
        works.forEach(function(w){var url=!w.file&&/^https:\/\/[^\s<>"']+$/i.test(w.url||'')?w.url:/^[a-z]{1,6}\d{0,3}$/.test(d.student.slug||'')?'https://codemaru.kr/'+d.student.slug:'';if(!url)return;
          var p=document.createElement('p'),a=document.createElement('a');a.textContent=w.title+(w.file?' · 포트폴리오에서 보기':' · 작품 열기');a.href=url;a.target='_blank';a.rel='noopener noreferrer';p.appendChild(a);section.appendChild(p);
        });content.appendChild(section);
      }
      $('out').replaceChildren(content); $('msg').hidden = true; navigation();
      history.replaceState(null, '', '?s=' + encodeURIComponent(student) + '&t=' + encodeURIComponent(token) + '&m=' + selected);
    } catch (error) { if (id !== requestId) return; $('out').replaceChildren(); $('msg').hidden = false; $('msg').textContent = error.message || '리포트를 불러오지 못했어요.'; }
  }
  if (!student || !token) { $('msg').textContent = '링크가 올바르지 않아요. 학원에서 받은 링크로 다시 열어 주세요.'; return; }
  $('prev').onclick = function () { var m = neighbors().previous; if (m) load(m); };
  $('next').onclick = function () { var m = neighbors().next; if (m) load(m); };
  $('label').onchange = function () { load(this.value); };
  load(current);
})();
