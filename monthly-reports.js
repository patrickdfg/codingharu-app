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
  function diagnose(data, profile) {
    var d=CHReport.collect(data,data.student,data.month),lines=[];
    if(d.studyDays!==null)lines.push('공부한 날: '+d.studyDays+'일이 기록되어 있습니다.');
    lines.push('학습 상태: '+(d.done.length ? '이번 달 완료로 표시된 학습 항목은 '+d.done.length+'개입니다.' : '이번 달 저장된 기록에는 완료 표시가 없습니다. 진행 중인 활동을 중심으로 확인합니다.'));
    if(d.progress.length){var p=d.progress[0];lines.push('현재 진도: '+p.title+(p.needsReview?'은 세부 완료 기록 확인이 필요합니다.':p.total?' · '+p.done+'/'+p.total+(p.unit||'항목')+' 진행 중입니다.':'을 진행 중입니다.'));}
    if(d.typing.length)lines.push('타자 기록: '+d.typing.map(function(t){return (t.lang==='ko'?'한글':'영어')+' '+t.speed+'타/분, 정확도 '+t.accuracy+'%';}).join(' · ')+'.');
    var low=/^초\s*[123]/.test(profile.grade||'');
    lines.push('다음 학습: '+(low?'짧은 활동을 한 가지씩 끝내고, 사용한 순서와 조건을 말로 설명해 보는 연습을 권합니다.':'현재 활동을 끝낸 뒤 풀이 이유를 설명하고, 조건을 바꾼 응용 문제로 이해를 확인하는 것을 권합니다.'));
    if(profile.goal)lines.push('학습 목표: '+profile.goal);
    if(profile.observation)lines.push('수업 관찰: '+profile.observation);
    return lines.join('\n').slice(0,1200);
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
    box.appendChild(el('h4','월간 리포트 사진·학습 진단'));
    [['grade','학년',20],['goal','학습 목표',120],['observation','수업 관찰',400],['extraDays','앱 기록이 빠진 공부 날짜',2400]].forEach(function(f){var l=el('label',f[1]),input=el(f[0]==='observation'?'textarea':'input');input.maxLength=f[2];input.setAttribute('aria-label',student.name+' '+f[1]);if(f[0]==='extraDays')input.placeholder='예: 2026-11-24, 2026-11-30 (앱을 연 날은 자동 기록)';l.appendChild(input);fields[f[0]]=input;box.appendChild(l);});
    var diagnosis=el('textarea');diagnosis.maxLength=1200;diagnosis.rows=6;diagnosis.setAttribute('aria-label',student.name+' 학습 진단');box.append(button('학습 진단 초안 만들기',function(){ready.then(function(){diagnosis.value=diagnose(data,profile());saveDraft();}).catch(showError);}),el('p','실제 기록을 정리한 초안입니다. 선생님이 검토·수정한 내용이 리포트에 들어가요.','ad-note'),diagnosis);
    var pickLabel=el('label','수업 사진 (8장까지)'),pick=el('input'),thumbs=el('div',null,'report-thumbs');pick.type='file';pick.accept='image/*';pick.multiple=true;pick.setAttribute('aria-label',student.name+' 수업 사진');pickLabel.appendChild(pick);box.append(pickLabel,thumbs,status);page.appendChild(box);
    var data=null,urls=[],changed=false,photoTask=Promise.resolve(),busy=false,draftKey='codemaru-report-draft-'+month+'-'+student.id,draftBase='';
    function saveDraft(){try{localStorage.setItem(draftKey,JSON.stringify({base:draftBase,value:diagnosis.value}));}catch(e){}}
    diagnosis.addEventListener('input',saveDraft);
    function showError(e){status.textContent=e.message||'불러오지 못했어요.';}
    function profile(){return {id:student.id,grade:fields.grade.value.trim(),goal:fields.goal.value.trim(),observation:fields.observation.value.trim(),extraDays:fields.extraDays.value.split(/[,\s]+/).filter(Boolean)};}
    function renderPhotos(){thumbs.replaceChildren();urls.forEach(function(src,i){var figure=el('figure'),image=el('img');image.src=src;image.alt=student.name+' 수업 사진 '+(i+1);figure.append(image,button('✕',function(){if(busy)return;urls.splice(i,1);changed=true;renderPhotos();}));thumbs.appendChild(figure);});}
    var ready=queued(async function(){data=initialData||await api('reportDraft',{studentId:student.id,month:month});if(!data.student||data.student.id!==student.id||data.month!==month)throw Error('학생·달이 다른 기록을 받았어요.');var r=data.report||{},p=data.profile||{};Object.keys(fields).forEach(function(k){fields[k].value=k==='extraDays'?(p.extraDays||[]).join(', '):p[k]||'';});draftBase=r.diagnosis||'';diagnosis.value=draftBase;try{var local=JSON.parse(localStorage.getItem(draftKey)||'null');if(local&&local.base===draftBase)diagnosis.value=local.value;}catch(e){}notes.restore(r);urls=(r.photos||[]).slice();renderPhotos();status.textContent='사진·의견·진단은 아래 일괄 저장 버튼을 누르면 월간 리포트에 저장됩니다.';return data;});ready.catch(showError);
    function addPhotos(selectedFiles){if(busy)return;var files=Array.from(selectedFiles||[]).filter(function(f){return /^image\//.test(f.type);});pick.value='';if(!files.length){status.textContent='사진 파일을 골라 주세요.';return;}photoTask=photoTask.catch(function(){}).then(async function(){await ready;if(urls.length+files.length>8)throw Error('사진은 학생마다 8장까지 골라 주세요.');pick.disabled=true;var selected=await Promise.all(files.map(photo));urls=urls.concat(selected);changed=true;renderPhotos();status.textContent='사진 '+urls.length+'장 준비됨';}).catch(function(e){showError(e);throw e;}).finally(function(){pick.disabled=busy;});photoTask.catch(function(){});}
    pick.onchange=function(){addPhotos(pick.files);};
    CHReport.bindPhotoDrop(pickLabel,addPhotos,function(){return !busy;});
    return {
      student:student,month:month,ready:ready,
      lock:function(value){busy=value;box.querySelectorAll('input,textarea,button').forEach(function(n){n.disabled=value;});notes.lock(value);},
      profile:profile,
      snapshot:async function(){await ready;await photoTask;var n=notes.read();if(n.comment.length>400||n.plan.length>120)throw Error(student.name+': 의견은 400자, 계획은 120자까지 써 주세요.');var p=profile();return {student:student,month:month,comment:n.comment,plan:n.plan,diagnosis:diagnosis.value.trim()||diagnose(data,p),profile:p,photos:changed?urls.slice():null};},
      commit:function(savedDiagnosis){changed=false;draftBase=savedDiagnosis||'';try{localStorage.removeItem(draftKey);}catch(e){}},
      diagnose:async function(){await ready;if(!diagnosis.value.trim()){diagnosis.value=diagnose(data,profile());saveDraft();}}
    };
  }
  function safeName(text){return String(text).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,70);}
  async function exportBatch(editors, say, progress){
    if(!editors.length)throw Error('먼저 기록표를 만들어 주세요.');
    editors.forEach(function(e){e.lock(true);});
    try{
      var jobs=await Promise.all(editors.map(function(e){return e.snapshot();}));
      if(document.fonts)await document.fonts.ready;
      await api('reportProfilesSave',{profiles:jobs.map(function(j){return j.profile;})});
      var files=[],failures=[];
      for(var i=0;i<jobs.length;i++){
        var job=jobs[i];say((i+1)+'/'+jobs.length+' · '+job.student.name+' 리포트 저장·이미지 생성 중…');
        try{
          var body={studentId:job.student.id,month:job.month,comment:job.comment,plan:job.plan,diagnosis:job.diagnosis,email:false,refresh:false};if(job.photos!==null)body.photos=job.photos;
          await api('reportSave',body);
          var d=await api('reportDraft',{studentId:job.student.id,month:job.month});
          if(d.student.id!==job.student.id||d.month!==job.month||!d.report)throw Error('저장한 학생·달의 리포트와 다릅니다.');
          var images=await Promise.all((d.report.photos||[]).map(loadImage));
          var canvas=CHReport.draw({name:d.student.name,group:d.student.group,month:d.month,comment:d.report.comment,plan:d.report.plan,diagnosis:d.report.diagnosis,photos:images,data:CHReport.collect(d,d.student,d.month)});
          var blob=await new Promise(function(resolve){canvas.toBlob(resolve,'image/png');});if(!blob)throw Error('이미지를 만들지 못했어요.');
          files.push({name:job.month+'/'+safeName(job.student.name)+'_'+safeName(job.student.id)+'.png',blob:blob});editors[i].commit(d.report.diagnosis);if(progress)progress(job,blob);
        }catch(e){failures.push(job.student.name+': '+e.message);}
      }
      if(!files.length)throw Error('이미지를 만들지 못했어요. '+failures.join(' / '));
      var result='완료 '+files.length+'명 / 선택 '+jobs.length+'명'+(failures.length?'\n실패(재시도 필요):\n'+failures.join('\n'):'\n모든 학생 리포트 저장·이미지 생성 완료');
      files.push({name:'처리결과.txt',blob:new Blob([result],{type:'text/plain;charset=utf-8'})});
      var archive=await zip(files),url=URL.createObjectURL(archive),a=el('a');a.href=url;a.download='코드마루_월간리포트_'+jobs[0].month+'.zip';document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url);},60000);say(result);return {count:files.length-1,failures:failures};
    }finally{editors.forEach(function(e){e.lock(false);});}
  }
  g.CHMonthlyReports={attach:attach,exportBatch:exportBatch,diagnose:diagnose,zip:zip};
})(window);
