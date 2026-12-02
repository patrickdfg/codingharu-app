/* 월말 기록표 → 학생별 학습 진단·사진·월간 PNG → ZIP. 외부 전송은 기존 기록 서버 저장뿐이다. */
(function (g) {
  'use strict';
  function el(tag, text, cls) { var n=document.createElement(tag); if(text!=null)n.textContent=text; if(cls)n.className=cls; return n; }
  function button(text, fn) { var b=el('button',text,'ad-btn small ghost');b.type='button';b.onclick=fn;return b; }
  function api(action, body) { return CHRecord.api(action,Object.assign({auth:CHRecord.auth()},body)); }
  function loadImage(src) { return new Promise(function(resolve,reject){var i=new Image();i.onload=function(){resolve(i);};i.onerror=function(){reject(new Error('사진을 읽지 못했어요. 사진을 다시 골라 주세요.'));};i.src=src;}); }
  async function photo(file) {
    if (!/^image\//.test(file.type)) throw new Error('사진 파일을 골라 주세요.');
    var url=URL.createObjectURL(file),im;try{im=await loadImage(url);}finally{URL.revokeObjectURL(url);}
    var scale=Math.min(1,1280/Math.max(im.width,im.height)),c=document.createElement('canvas');c.width=Math.round(im.width*scale);c.height=Math.round(im.height*scale);
    var x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(im,0,0,c.width,c.height);return c.toDataURL('image/jpeg',0.82);
  }
  // 학생·월별로 표현을 순환해 바로 전 초안과 겹치지 않게 한다. 학습 사실은 같은 기록을 사용한다.
  var diagnosisTurns=Object.create(null);
  function gradeRank(grade){var s=String(grade||'').replace(/\s/g,''),m=s.match(/^(초(?:등(?:학교)?)?|중(?:학교)?|고(?:등학교)?)([1-6])/);return m?(/초/.test(m[1])?0:/중/.test(m[1])?10:20)+Number(m[2]):/유아|유치/.test(s)?0:99;}
  // 기본 교정은 원문의 관찰·수치·계획을 보존한다. 미리보기에서 교사가 확인한 뒤 적용한다.
  function polishComment(text,student,roster){
    var value=String(text||'').trim(),name=student.name,changedName=false;
    (roster||[student]).some(function(s){return [s.name,s.name.slice(1)].some(function(n){
      if(!n)return false;var start=new RegExp('^'+n+'(?:이는|은|는|이가|가|\\s*학생은|\\s*학생이)(?=\\s)');
      if(!start.test(value))return false;value=value.replace(start,name+' 학생은');changedName=s.name!==name;return true;
    });});
    var rules=[[/감사하빈다/g,'감사합니다'],[/따라 오/g,'따라오'],[/다음달\s*부터/g,'다음 달부터'],[/내년부는/g,'내년부터는'],[/준비과정/g,'준비 과정'],[/텍스트코딩/g,'텍스트 코딩'],[/바이브코딩/g,'바이브 코딩'],[/블록코딩/g,'블록 코딩'],[/로봇수업/g,'로봇 수업'],[/기초수업/g,'기초 수업'],[/센서활용등/g,'센서 활용 등'],[/여러가지/g,'여러 가지'],[/할수/g,'할 수'],[/될듯\s*합니다/g,'될 듯합니다'],[/끝이나서/g,'끝나서'],[/볼때마다/g,'볼 때마다'],[/초등고학년/g,'초등 고학년'],[/파이썬을배워/g,'파이썬을 배워'],[/높은거\s*같습니다/g,'높은 것 같습니다'],[/창의력있는/g,'창의력 있는'],[/창의력 있게 학생/g,'창의력 있는 학생'],[/2권남/g,'2권 남'],[/잘 수업 따라오/g,'수업을 잘 따라오'],[/잘 하고 있습니다/g,'잘하고 있습니다'],[/만들어 낼/g,'만들어 낼'],[/지도하도록 하겠습니다/g,'지도하겠습니다'],[/수업을 같이 진행됩니다/g,'수업을 함께 진행하고 있습니다'],[/기초 수업을 같이 진행됩니다/g,'기초 수업을 함께 진행하고 있습니다'],[/코딩의 기념 개념/g,'코딩의 기본 개념'],[/\bai\s*를/gi,'AI를'],[/\bai\s*교육/gi,'AI 교육'],[/\biot\s*도/gi,'IoT도'],[/\bpc\b/gi,'PC']];
    rules.forEach(function(r){value=value.replace(r[0],r[1]);});
    value=value.replace(/[ \t]+/g,' ').replace(/\s+([,.!?])/g,'$1').replace(/\.{2,}/g,'.').replace(/\n{3,}/g,'\n\n').trim();
    if(value&&!/[.!?。！？」]$/.test(value))value+='.';
    return {text:value,nameCorrected:changedName};
  }
  function diagnose(data, profile) {
    profile=profile||{};
    var d=CHReport.collect(data,data.student,data.month),grade=String(profile.grade||'').replace(/\s/g,''),
      low=/^(?:초(?:등(?:학교)?)?[123]|유치|유아)/.test(grade),teen=/^(?:중|고)/.test(grade),
      key=JSON.stringify([data.student.id,data.month]),turn=diagnosisTurns[key];
    if(turn==null)turn=Math.floor(Math.random()*4);
    diagnosisTurns[key]=turn+1;
    function pick(a){return a[turn%a.length];}
    var name=(data.student.name||'우리 학생')+' 학생',paras=[],learning=[],next=[],p=d.progress[0];
    var opening=low?[
      name+'의 배움 이야기를 전해드려요. 작은 도전 하나하나를 소중히 응원하고 있어요!',
      name+'의 코딩 여행, 이번 달에는 어떤 발자국이 남았을까요? 배움의 한 걸음을 함께 살펴봐 주세요.',
      name+'이 자기만의 속도로 배워 갈 수 있도록 따뜻하게 응원하고 있어요. 이번 달 활동을 전해드릴게요!',
      name+'의 작은 배움도 반짝이는 경험이 될 수 있도록 함께하고 있어요. 이번 달 기록을 소개해 드려요.'
    ]:teen?[
      name+'의 이번 달 학습을 수행 기록과 다음 과제를 중심으로 정리했습니다.',
      name+'의 학습 현황을 바탕으로, 성취한 내용과 개념 적용의 다음 단계를 살펴보았습니다.',
      name+'의 이번 달 학습 과정에서 확인되는 성취와 앞으로의 학습 방향을 안내드립니다.',
      name+'의 수행 기록을 검토하고, 문제 해결 역량을 확장하기 위한 학습 방향을 정리했습니다.'
    ]:[
      name+'의 이번 달 배움을 따뜻한 응원과 함께 전합니다.',
      name+'의 학습 발걸음을 살펴보며, 다음 도전으로 이어 갈 내용을 정리해 보았습니다.',
      name+'의 이번 달 활동을 소개합니다. 하나씩 쌓아 가는 배움이 좋은 밑거름이 되도록 함께하겠습니다.',
      name+'의 배움 과정에서 확인된 내용과 앞으로의 도전을 함께 전해드립니다.'
    ];
    paras.push(pick(opening));
    if(d.done.length){
      var titles=d.done.slice(-2).map(function(x){return '「'+x.title+'」';}).join(', ');
      learning.push('이번 달에는 '+titles+' 등을 포함해 '+d.done.length+'개 학습 항목을 마쳤'+(teen?'습니다.':'어요.'));
      learning.push(pick(low?['하나씩 마친 활동에 큰 박수를 보내요!','완료까지 이어 간 배움의 발걸음이 참 기특해요!','작은 완주가 모여 다음 도전의 힘이 될 거예요.','끝까지 마무리한 경험을 듬뿍 칭찬해 주세요!']:teen?['과제를 완료한 성취는 다음 개념을 적용하는 데 유용한 기반이 됩니다.','학습 항목을 마무리한 점은 긍정적으로 평가할 수 있습니다.','이번 성취를 풀이 과정의 설명과 응용으로 연결해 나가겠습니다.','완료한 활동의 핵심 원리를 정리하면 이번 성취를 더욱 단단하게 만들 수 있습니다.']:['활동을 하나씩 마무리한 성취를 함께 칭찬해 주세요.','마무리까지 이어 간 경험에 따뜻한 박수를 보냅니다.','쌓아 온 성취가 다음 도전을 위한 힘이 되길 응원합니다.','완료한 활동은 앞으로의 배움에 든든한 밑거름이 될 것입니다.']));
    }
    if(p){
      if(p.needsReview)learning.push('「'+p.title+'」은 세부 수행 기록을 더 확인한 뒤 학습 내용을 함께 살펴보겠'+(teen?'습니다.':'어요.'));
      else if(p.total&&p.done>0){
        learning.push('「'+p.title+'」은 '+p.done+'/'+p.total+(p.unit||'항목')+'까지 진행했'+(teen?'습니다.':'어요.'));
        if(!d.done.length)learning.push(low?'차곡차곡 쌓인 배움의 발자국에 박수를 보내요!':teen?'진행한 학습을 바탕으로 핵심 개념을 점검하고 다음 과제로 연결하겠습니다.':'진행한 만큼의 작은 성취도 소중히 격려하겠습니다.');
      }else learning.push('「'+p.title+'」의 다음 활동을 함께 살펴볼 예정'+(teen?'입니다.':'이에요.'));
    }
    if(!d.done.length&&!(p&&!p.needsReview&&p.done>0))learning.push(low?'작은 도전부터 편안하게 시작하고, 해낸 순간을 함께 기뻐해 주겠어요.':teen?'현재 저장된 기록만으로 이해도를 단정하지 않고, 수업 중 수행 과정과 설명을 함께 확인하겠습니다.':'완료 기록만으로 배움을 판단하지 않고, 수업 속 작은 도전도 함께 살피겠습니다.');
    if(d.studyDays>0)learning.push('앱에 남은 학습 날짜는 '+d.studyDays+'일'+(teen?'입니다.':'이에요.'));
    if(d.typing.length)learning.push(d.typing.map(function(t){return (t.lang==='ko'?'한글':'영어')+' 타자는 '+t.speed+'타/분'+(Number.isFinite(t.accuracy)?', 정확도 '+t.accuracy+'%':'');}).join(' · ')+(teen?'로 기록되어 있습니다. 정확한 입력 습관을 함께 점검하겠습니다.':low?'로 기록됐어요. 빠르기보다 바른 손가락 자리와 정확한 입력을 응원할게요!':'로 기록됐어요. 속도와 함께 정확한 입력 습관도 살펴보겠습니다.'));
    paras.push(learning.join(' '));
    if(profile.observation)paras.push('수업에서 함께 살펴본 모습: '+profile.observation);
    next.push(pick(low?[
      '다음에는 짧은 활동을 한 가지씩 해내며, 블록 친구들이 어떤 순서로 움직이는지 말로 들려주는 연습을 해볼 거예요.',
      '다음 시간에는 짧은 활동을 하나 고르고, 순서와 조건을 바꿨을 때 어떤 일이 생길지 함께 맞혀 볼 거예요.',
      '짧은 활동을 마친 뒤 “왜 이렇게 움직였을까?”를 이야기하며, 작은 발견을 함께 즐겨 보려고 해요.',
      '다음에는 짧은 활동 속 순서와 조건을 말로 풀어 보고, 한 가지를 바꿔 다시 도전해 볼 거예요.'
    ]:teen?[
      '다음 단계에서는 풀이의 근거를 설명하고, 조건을 바꾼 응용 문제로 개념의 전이와 이해도를 점검하겠습니다.',
      '이후에는 문제를 입력·처리·결과로 나누어 분석하고, 응용 문제에서 해결 전략을 검증하도록 지도하겠습니다.',
      '다음 수업은 핵심 원리의 설명, 응용 문제의 설계, 실행 결과의 검증을 연결하는 방향으로 진행하겠습니다.',
      '앞으로는 해결 과정을 논리적으로 정리하고, 응용 문제의 조건 변화에 맞춰 전략을 조정하는 연습을 하겠습니다.'
    ]:[
      '다음에는 풀이 이유를 자기 말로 설명하고, 조건을 조금 바꾼 응용 문제에 도전하며 배움을 넓혀 가겠습니다.',
      '다음 시간에는 배운 원리를 말로 정리한 뒤 응용 문제에서 직접 확인하는 경험을 쌓아 가겠습니다.',
      '앞으로는 결과를 먼저 예상하고 실행해 본 뒤, 응용 문제에서도 같은 원리를 찾아보도록 돕겠습니다.',
      '다음 도전은 풀이를 설명하고 응용 문제의 조건을 하나씩 바꿔 보는 것입니다. 작은 성공을 함께 응원하겠습니다.'
    ]));
    if(profile.goal)next.push('학습 목표인 「'+profile.goal+'」도 함께 이어 가겠'+(teen?'습니다.':'어요.'));
    next.push(pick(low?['우리 아이의 다음 반짝이는 도전도 기대해 주세요!','작은 성공마다 “해냈구나!” 하고 다정하게 응원해 주세요.','한 걸음씩 자라나는 배움을 함께 응원해 주세요!','스스로 해낸 순간을 함께 기뻐하며 다음 배움도 도와주겠어요.']:teen?['성취를 구체적으로 인정하면서, 스스로 해결 전략을 세울 수 있도록 지원하겠습니다.','학습 결과와 사고 과정을 균형 있게 살피며 다음 성장을 돕겠습니다.','현재의 성취를 기반으로 분석과 적용의 깊이를 더해 가겠습니다.','문제 해결 과정의 강점을 발견하고, 보완할 부분은 구체적인 과제로 안내하겠습니다.']:['다음 배움도 자신 있게 이어 갈 수 있도록 따뜻하게 함께하겠습니다.','작은 성취를 충분히 칭찬하며 다음 걸음도 응원하겠습니다.','자기만의 속도로 도전하며 성장할 수 있도록 돕겠습니다.','해낸 경험을 소중히 여기며 다음 도전도 함께하겠습니다.']));
    paras.push(next.join(' '));
    return paras.join('\n\n').slice(0,1200);
  }
  // UTF-8 이름을 지원하는 무압축 ZIP. PNG는 이미 압축되어 있어 재압축하지 않는다.
  var crcTable=Array.from({length:256},function(_,n){for(var j=0;j<8;j++)n=(n>>>1)^((n&1)?0xedb88320:0);return n>>>0;});
  function crc32(bytes){var c=0xffffffff;for(var i=0;i<bytes.length;i++)c=(c>>>8)^crcTable[(c^bytes[i])&255];return (c^0xffffffff)>>>0;}
  async function zip(files) {
    var parts=[],central=[],offset=0,encoder=new TextEncoder();
    for(var i=0;i<files.length;i++){
      var f=files[i],name=encoder.encode(f.name),bytes=new Uint8Array(await f.blob.arrayBuffer()),crc=crc32(bytes),h=new Uint8Array(30+name.length),v=new DataView(h.buffer);
      v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,name.length,true);h.set(name,30);
      var ch=new Uint8Array(46+name.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x800,true);cv.setUint16(14,33,true);cv.setUint32(16,crc,true);cv.setUint32(20,bytes.length,true);cv.setUint32(24,bytes.length,true);cv.setUint16(28,name.length,true);cv.setUint32(42,offset,true);ch.set(name,46);central.push(ch);parts.push(h,bytes);offset+=h.length+bytes.length;
    }
    var size=central.reduce(function(n,c){return n+c.length;},0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,size,true);ev.setUint32(16,offset,true);
    return new Blob(parts.concat(central,[end]),{type:'application/zip'});
  }
  var waiting=[],active=0;
  function queued(fn){return new Promise(function(resolve,reject){waiting.push({fn:fn,resolve:resolve,reject:reject});pump();});}
  function pump(){while(active<3&&waiting.length){var q=waiting.shift();active++;Promise.resolve().then(q.fn).then(q.resolve,q.reject).then(function(){active--;pump();});}}
  function attach(page,student,month,notes,initialData){
    var box=el('div',null,'mr-report-editor no-print'),status=el('p','저장된 리포트와 학생 정보를 확인하는 중…','ad-note'),fields={};
    box.appendChild(el('h4','사진·다음 배움 준비'));
    [['grade','학년',20],['goal','학습 목표',120],['observation','수업 관찰',400],['extraDays','앱 기록이 빠진 공부 날짜',2400]].forEach(function(f){var l=el('label',f[1]),input=el(f[0]==='observation'?'textarea':'input');input.maxLength=f[2];input.setAttribute('aria-label',student.name+' '+f[1]);if(f[0]==='extraDays')input.placeholder='예: 2026-11-24, 2026-11-30 (앱을 연 날은 자동 기록)';l.appendChild(input);fields[f[0]]=input;box.appendChild(l);});
    var teacherNotes=el('details'),summary=el('summary','교사용 기록 참고 · 학부모 리포트에는 표시하지 않아요');teacherNotes.appendChild(summary);
    var diagnosis=el('textarea');diagnosis.maxLength=1200;diagnosis.rows=6;diagnosis.setAttribute('aria-label',student.name+' 학습 진단');teacherNotes.append(button('학습 진단 초안 만들기',function(){ready.then(function(){diagnosis.value=diagnose(data,profile());saveDraft();}).catch(showError);}),el('p','기록 확인을 위한 교사용 참고 메모예요. 성장 이야기와 분리해 이 기기에만 보관해요.','ad-note'),diagnosis);box.appendChild(teacherNotes);
    var pickLabel=el('label','수업 사진 (8장까지)'),pick=el('input'),thumbs=el('div',null,'report-thumbs');pick.type='file';pick.accept='image/*';pick.multiple=true;pick.setAttribute('aria-label',student.name+' 수업 사진');pickLabel.appendChild(pick);box.append(pickLabel,thumbs,status);page.appendChild(box);
    var data=null,urls=[],changed=false,photoTask=Promise.resolve(),busy=false,draftKey='codemaru-report-draft-'+month+'-'+student.id,draftBase='';
    function saveDraft(){try{localStorage.setItem(draftKey,JSON.stringify({base:draftBase,value:diagnosis.value}));}catch(e){}}
    diagnosis.addEventListener('input',saveDraft);
    function showError(e){status.textContent=e.message||'불러오지 못했어요.';}
    function profile(){return {id:student.id,grade:fields.grade.value.trim(),goal:fields.goal.value.trim(),observation:fields.observation.value.trim(),extraDays:fields.extraDays.value.split(/[,\s]+/).filter(Boolean)};}
    function renderPhotos(){thumbs.replaceChildren();urls.forEach(function(src,i){var figure=el('figure'),image=el('img');image.src=src;image.alt=student.name+' 수업 사진 '+(i+1);figure.append(image,button('✕',function(){if(busy)return;urls.splice(i,1);changed=true;renderPhotos();}));thumbs.appendChild(figure);});}
    var ready=queued(async function(){data=initialData||await api('reportDraft',{studentId:student.id,month:month});if(!data.student||data.student.id!==student.id||data.month!==month)throw Error('학생·달이 다른 기록을 받았어요.');var r=data.report||{},p=data.profile||{};Object.keys(fields).forEach(function(k){fields[k].value=k==='extraDays'?(p.extraDays||[]).join(', '):p[k]||'';});draftBase=r.diagnosis||'';diagnosis.value=draftBase;try{var local=JSON.parse(localStorage.getItem(draftKey)||'null');if(local&&local.base===draftBase)diagnosis.value=local.value;}catch(e){}notes.restore(r);urls=(r.photos||[]).slice();renderPhotos();status.textContent='성장 이야기·다음 배움·사진을 검토한 뒤 저장해 주세요. 교사용 메모는 학부모 리포트에 들어가지 않아요.';return data;});ready.catch(showError);
    function addPhotos(selectedFiles){if(busy)return;var files=Array.from(selectedFiles||[]).filter(function(f){return /^image\//.test(f.type);});pick.value='';if(!files.length){status.textContent='사진 파일을 골라 주세요.';return;}photoTask=photoTask.catch(function(){}).then(async function(){await ready;if(urls.length+files.length>8)throw Error('사진은 학생마다 8장까지 골라 주세요.');pick.disabled=true;var selected=await Promise.all(files.map(photo));urls=urls.concat(selected);changed=true;renderPhotos();status.textContent='사진 '+urls.length+'장 준비됨';}).catch(function(e){showError(e);throw e;}).finally(function(){pick.disabled=busy;});photoTask.catch(function(){});}
    pick.onchange=function(){addPhotos(pick.files);};
    CHReport.bindPhotoDrop(pickLabel,addPhotos,function(){return !busy;});
    return {
      student:student,month:month,ready:ready,
      lock:function(value){busy=value;box.querySelectorAll('input,textarea,button').forEach(function(n){n.disabled=value;});notes.lock(value);},
      profile:profile,
      saveComment:async function(){
        await ready;var comment=notes.read().comment;if(comment.length>400)throw Error('의견은 400자까지 써 주세요.');
        var current=await api('reportDraft',{studentId:student.id,month:month});
        await api('reportSave',{studentId:student.id,month:month,comment:comment,plan:current.report?current.report.plan:'',email:false,refresh:false});
        var saved=await api('reportDraft',{studentId:student.id,month:month});
        if(!saved.report||saved.report.comment!==comment)throw Error('저장 결과를 확인하지 못했어요. 다시 확인해 주세요.');
        status.textContent='성장 이야기를 저장했어요. 사진과 다음 달 계획은 그대로 유지했어요.';
      },
      snapshot:async function(){await ready;await photoTask;var n=notes.read();if(n.comment.length>400||n.plan.length>120)throw Error(student.name+': 성장 이야기는 400자, 계획은 120자까지 써 주세요.');return {student:student,month:month,comment:n.comment,plan:n.plan,profile:profile(),photos:changed?urls.slice():null};},
      commit:function(){changed=false;},
      diagnose:async function(){await ready;if(!diagnosis.value.trim()){diagnosis.value=diagnose(data,profile());saveDraft();}}
    };
  }
  async function exportBatch(editors, say, progress){
    if(!editors.length)throw Error('먼저 기록표를 만들어 주세요.');
    editors.forEach(function(e){e.lock(true);});
    try{
      var jobs=await Promise.all(editors.map(function(e){return e.snapshot();}));
      if(document.fonts)await document.fonts.ready;
      await api('reportProfilesSave',{profiles:jobs.map(function(j){return j.profile;})});
      var files=[],failures=[],usedNames=Object.create(null);
      for(var i=0;i<jobs.length;i++){
        var job=jobs[i];say((i+1)+'/'+jobs.length+' · '+job.student.name+' 리포트 저장·이미지 생성 중…');
        try{
          var body={studentId:job.student.id,month:job.month,comment:job.comment,plan:job.plan,email:false,refresh:false};if(job.photos!==null)body.photos=job.photos;
          await api('reportSave',body);
          var d=await api('reportDraft',{studentId:job.student.id,month:job.month});
          if(d.student.id!==job.student.id||d.month!==job.month||!d.report)throw Error('저장한 학생·달의 리포트와 다릅니다.');
          var images=await Promise.all((d.report.photos||[]).map(loadImage));
          var canvas=CHReport.draw({name:d.student.name,group:d.student.group,month:d.month,comment:d.report.comment,plan:d.report.plan,diagnosis:d.report.diagnosis,photos:images,data:CHReport.collect(d,d.student,d.month)});
          var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/png');});if(!blob)throw Error('이미지를 만들지 못했어요.');
          var copy=1,fileName=CHReport.fileName(job.student.name,job.month);while(usedNames[fileName.toLowerCase()])fileName=CHReport.fileName(job.student.name,job.month,++copy);usedNames[fileName.toLowerCase()]=true;
          files.push({name:job.month+'/'+fileName,blob:blob});editors[i].commit(d.report.diagnosis);if(progress)progress(job,blob);
        }catch(e){failures.push(job.student.name+': '+e.message);}
      }
      if(!files.length)throw Error('이미지를 만들지 못했어요. '+failures.join(' / '));
      var result='완료 '+files.length+'명 / 선택 '+jobs.length+'명'+(failures.length?'\n실패(재시도 필요):\n'+failures.join('\n'):'\n모든 학생 리포트 저장·이미지 생성 완료');
      files.push({name:'처리결과.txt',blob:new Blob([result],{type:'text/plain;charset=utf-8'})});
      var archive=await zip(files),url=URL.createObjectURL(archive),a=el('a');a.href=url;a.download='코드마루_월간리포트_'+jobs[0].month+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);say(result);return {count:files.length-1,failures:failures};
    }finally{editors.forEach(function(e){e.lock(false);});}
  }
  g.CHMonthlyReports={attach:attach,exportBatch:exportBatch,diagnose:diagnose,zip:zip,polishComment:polishComment,gradeRank:gradeRank};
})(window);
