import { el,field } from './profile-dom.js';
import { guideWorld,queueWorldEffect } from './world.js?v=signs1';
import { isShowcase, worldPlace } from './world-places.js';
import { privateMediaSource, rememberPlayback } from './media-upload.js';
import { QUEST_CAST, SAMPLE_FINALE } from './quest-cast.js';
import { fetchContentBlob } from './sermons-files.js';

export const states={LOCKED:'공개 대기',AVAILABLE:'시작 가능',IN_PROGRESS:'진행 중',PENDING_REVIEW:'확인 대기',COMPLETED:'완료',EXPIRED:'기간 종료'};
const giftNames={fish:'붕어빵',water:'약수',biscuit:'건빵'};

// 장식은 버튼 이름과 분리한다. 배역 대사와 임시 연출은 합성 견본에만 사용한다.
const lines={
  pin:'M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1 1 14 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  check:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM7 12l3.5 3.5L17 9',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  guide:'M5 17a9 9 0 1 1 7 4q-2 0-4-1l-5 1 2-4ZM8 10h8m-8 4h5',
  star:'M12 2l3 7 7 .5-5.5 5 1.8 7L12 18l-6.3 3.5 1.8-7-5.5-5L9 9z',
  time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2',
  letter:'M2 5h20v14H2zM2 6l10 8L22 6',
  note:'M12 22v-8m0 4L8 14m4 2 3-4M8 18c-6 0-7-7-3-9a7 7 0 0 1 14 0c4 2 3 9-3 9',
  water:'M12 2c-3 5-7 9-7 13a7 7 0 0 0 14 0c0-4-4-8-7-13ZM8 15q0 3 3 3',
  fish:'M6 12q8-13 16 0-8 13-16 0ZM6 12 2 8v8zM15 6q-3 6 0 12M17 11h.2',
  biscuit:'M4 6q0-2 2-2h12q2 0 2 2v12q0 2-2 2H6q-2 0-2-2zM8 8h.3m7.7 0h.3M12 12h.3M8 16h.3m7.7 0h.3',
  sun:'M2 17h20M6 17a6 6 0 0 1 12 0M5 21h14M12 3v4M3 7l3 3m12 0 3-3',
  moon:'M12 2a10 10 0 1 0 10 11A9 9 0 0 1 12 2ZM18 3v6m-3-3h6',
  arrow:'M4 12h16m-6-6 6 6-6 6',
};
export function icon(key) {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('width','20');svg.setAttribute('height','20');
  svg.setAttribute('aria-hidden','true');svg.setAttribute('class','journey-icon');
  const path=document.createElementNS(ns,'path');
  path.setAttribute('d',lines[key]??lines.star);
  svg.append(path);return svg;
}
export function meter(label,max) {
  const bar=el('progress',null,'journey-meter');
  bar.setAttribute('aria-label',label);bar.max=max;bar.value=0;
  return bar;
}
function caption(key,text,cls='') {
  const row=el('div',null,'journey-caption '+cls);
  row.append(icon(key),el('span',text));return row;
}
function voice(actor) {
  const copy=el('div',null,'journey-voice');
  copy.append(caption('guide',actor.name),el('p',actor.dialogue));return copy;
}
function sampleActor(ui,q) {
  return ui.trial && q.sample && q.version<=0 ? QUEST_CAST[q.id]?.[0] : null;
}

export async function attachMedia(ui,node,path,attachment) {
  let src=path;
  let blob;
  if (attachment?.file.streaming) {
    const source=await privateMediaSource(ui.ctx.api,attachment.item,attachment.file);
    if (ui.alive()) { rememberPlayback(node,source); node.src=source.url; }
    return;
  }
  if (attachment) blob=await fetchContentBlob(ui.ctx.api,attachment.item,attachment.file);
  else if (node instanceof HTMLMediaElement && /^\/wol\/camp\/samples\/[\w.-]+$/.test(path)) {
    const credentials=document.documentElement?.dataset?.stage==='r6'?'same-origin':'omit';
    const response=await fetch(path,{credentials,redirect:'error'});
    if (!response.ok) throw Error('시험 미디어를 불러올 수 없습니다.');
    blob=await response.blob();
  }
  if (blob) {
    if (!ui.alive()) return;
    src=URL.createObjectURL(blob);
    ui.dispose(()=>URL.revokeObjectURL(src));
  }
  if (src && ui.alive()) node.src=src;
}
function textInput(ui,parent,label,max) {
  const input=el('textarea');
  input.maxLength=max;
  input.rows=3;
  const count=el('small','0 / '+max,'journey-count');
  input.addEventListener('input',()=>{count.textContent=input.value.length+' / '+max;});
  parent.append(field(label,input),count);
  const consent=el('input');consent.type='checkbox';
  if(ui.data.policy.storeText) {
    const choice=el('label',null,'check-label');
    choice.append(consent,document.createTextNode('이 글을 현재 브라우저에 저장합니다.'));
    parent.append(choice);
  }
  parent.append(el('small',ui.data.policy.storeText?'선택하지 않으면 완료 여부만 브라우저에 저장합니다.':'글은 이 화면에만 머물고 작성 완료 여부만 전송합니다.'));
  return ()=>{
    if(!input.value.trim()) {input.focus();throw Error('글을 먼저 작성해 주세요.');}
    if(consent.checked && ui.data.policy.storeText) return {written:true,text:input.value,consentToStore:true,policyVersion:ui.data.policy.version};
    return {written:true};
  };
}
export function mediaPlayer(ui,panel,q,payload,action='quest-media') {
  const s=q.current,node=el(s.type==='AUDIO_PLAY'?'audio':'video');
  node.controls=true;node.playsInline=true;node.preload='metadata';
  node.setAttribute('aria-label',s.title??'온라인 참여 자료');
  const progress=el('p',null,'journey-time'),bar=meter('인정된 재생 시간',s.seconds*1000);
  const hint=el('small');
  panel.append(node,progress,bar,hint);
  let queue=Promise.resolve(),playing=false,lastSent=0,credit=q.mediaMs??0,submit;
  const update=()=>{
    const ready=credit>=bar.max;
    bar.value=credit;
    progress.textContent='인정된 재생 시간 '+Math.floor(credit/1000)+'초 / '+s.seconds+'초';
    hint.textContent=ready?'재생 시간을 채웠습니다. 아래 버튼으로 진행하세요.':
      node.ended?'인정 시간이 남았습니다. 다시 재생해 주세요.':
      playing?'현재 브라우저에서 확인한 재생 시간을 저장합니다.':'재생 버튼을 눌러 남은 시간을 채워 주세요.';
    if(submit && !submit.hasAttribute('aria-busy')) submit.disabled=!ready;
  };
  update();
  function report(op) {
    const positionMs=Math.floor(node.currentTime*1000);
    const send=async()=>{
      if (!ui.alive()) return;
      const r=await ui.ctx.api(action,{...payload,op,positionMs});
      if (ui.alive() && Number.isFinite(r.mediaMs)) {credit=r.mediaMs;q.mediaMs=credit;update();}
    };
    queue=queue.then(send).catch(e=>ui.note(e.message));
    return queue;
  }
  node.addEventListener('loadedmetadata',()=>{
    if(credit && credit<bar.max && Number.isFinite(node.duration)) node.currentTime=Math.min(credit/1000,node.duration);
  });
  node.addEventListener('playing',()=>{playing=true;lastSent=performance.now();update();report('start');});
  node.addEventListener('timeupdate',()=>{
    if(playing && credit<bar.max && performance.now()-lastSent>=Math.min(1500,Math.max(350,bar.max-credit))) {
      lastSent=performance.now();report('pulse');
    }
  });
  const pause=()=>{
    if (playing) {playing=false;report('pause');}
    update();
  };
  node.addEventListener('seeked',()=>{if (playing) report('start');});
  node.addEventListener('pause',pause);node.addEventListener('ended',pause);node.addEventListener('waiting',pause);
  node.addEventListener('error',()=>ui.note('재생할 수 없습니다. 연결을 확인하고 다시 열어 주세요.'));
  attachMedia(ui,node,s.src,s.attachment).catch(e=>ui.note(e.message));
  const keepPosition=()=>{
    if (playing) void ui.ctx.api(action,{...payload,op:'pause',positionMs:Math.floor(node.currentTime*1000)}).catch(()=>{});
  };
  window.addEventListener('pagehide',keepPosition);
  ui.dispose(()=>{
    keepPosition();window.removeEventListener('pagehide',keepPosition);
    playing=false;node.pause();node.removeAttribute('src');node.load();
  });
  return {
    bind(button){submit=button;update();},
    async flush(){if(playing) await report('pulse');await queue;},
  };
}

function countdown(ui,panel,q,submit) {
  const bar=meter('활동 시간',q.current.seconds*1000),remaining=el('p',null,'journey-time');
  panel.append(remaining,bar);
  function tick() {
    bar.value=Math.max(0,ui.serverNow()-q.stepMs);
    const left=Math.ceil((bar.max-bar.value)/1000);
    remaining.textContent=left?'남은 시간 '+left+'초':'다음 단계로 이동할 수 있습니다.';
    if(!submit.hasAttribute('aria-busy')) submit.disabled=left>0;
  }
  tick();
  const timer=setInterval(tick,300);
  ui.dispose(()=>clearInterval(timer));
}

function quiz(panel,q) {
  const s=q.current;
  const attempt=el('div',null,'journey-attempt'),answered=el('small');
  attempt.append(el('strong',(q.attempts+1)+'번째 도전'),answered);
  panel.append(attempt);
  if(q.bonus==='first' && q.bonusPoints && (!q.attempts || q.retry)) {
    panel.append(el('small',q.attempts?'재도전에서는 기본 점수를 받을 수 있어요.':'첫 도전에 모두 맞히면 보너스 '+q.bonusPoints+'점이 추가됩니다.'));
  }
  const inputs=s.questions.map((question,i)=>{
    const input=el(question.choices?.length?'select':'input');
    if(question.choices?.length) {
      const prompt=el('option','보기를 선택해 주세요');prompt.value='';input.append(prompt);
      for(const choice of question.choices) input.append(el('option',choice));
    } else {input.maxLength=120;input.autocomplete='off';}
    input.required=true;
    input.addEventListener('input',()=>{input.removeAttribute('aria-invalid');update();});
    panel.append(field((i+1)+'. '+question.prompt,input));return input;
  });
  function update() {
    answered.textContent=inputs.filter(i=>i.value.trim()).length+' / '+inputs.length+'문항 작성';
  }
  update();
  return ()=>{
    const empty=inputs.find(i=>!i.value.trim());
    if(empty) {
      empty.setAttribute('aria-invalid','true');empty.focus();
      throw Error('모든 문항에 응답해 주세요.');
    }
    return inputs.map(i=>i.value);
  };
}
function drawStep(ui,panel,q) {
  const s=q.current,payload={questId:q.id,version:q.version,step:q.step};
  const actor=sampleActor(ui,q);
  const head=el('h4',(q.step+1)+' / '+q.stepCount+' · '+s.title);
  const steps=el('div',null,'journey-steps');
  steps.setAttribute('aria-hidden','true');
  q.sequence.forEach((_,i)=>steps.append(el('i',null,i<q.step?'done':i===q.step?'current':'')));
  panel.append(head,steps);
  if(s.type==='NPC_DIALOGUE' && actor) panel.append(voice(actor));
  if(s.text) panel.append(el('p',s.text,'journey-copy'));
  if(s.image || s.imageAttachment) {
    const image=el('img');image.alt=s.title+' 참고 이미지';panel.append(image);
    attachMedia(ui,image,s.image,s.imageAttachment).catch(e=>ui.note(e.message));
  }
  let player,answers,writing;
  if(s.type==='VIDEO_PLAY' || s.type==='AUDIO_PLAY') player=mediaPlayer(ui,panel,q,payload);
  if(s.questions) answers=quiz(panel,q);
  if(s.type==='TEXT_SUBMISSION') writing=textInput(ui,panel,s.title,s.maxLength);
  if(s.effect || s.item) {
    panel.append(caption(s.effect??s.item,s.item?'미션을 마치면 '+giftNames[s.item]+' 선물을 받아요.':s.title,'journey-emblem'));
  }
  if(q.attempts && !q.retry && s.questions) {panel.append(el('p','재도전이 닫혀 있습니다. 담당자에게 문의해 주세요.'));return;}
  const submit=ui.button(s.questions?'답안 제출':writing?'글 제출':q.step+1===q.stepCount?'완료 확인':'다음 단계',async()=>{
    if(player) await player.flush();
    if(!ui.alive()) return;
    const b={...payload};
    if(answers) {b.answers=answers();b.attempt=q.attempts+1;}
    if(writing) Object.assign(b,writing());
    const r=await ui.ctx.api('quest-step',b);
    if(!ui.alive()) return;
    if(s.effect || s.item) queueWorldEffect(ui.ctx,q.placeId,s.effect??s.item);
    if(r.state==='COMPLETED') await completed(ui);
    else await ui.reload(r.correct===false?r.feedback:'');
  },'primary');
  if(player) player.bind(submit);
  if(s.type==='DOCUMENT_READ' || s.type==='TIMER') countdown(ui,panel,q,submit);
  panel.append(submit);
  if(q.sequence[q.step+1]) panel.append(el('small','다음 · '+q.sequence[q.step+1],'journey-next'));
}

async function completed(ui,prefix='') {
  const before=ui.data;
  const after=await ui.ctx.api('missions');
  const added=after.inventory.filter(i=>!before.inventory.some(old=>i.id===old.id)).map(i=>i.name);
  await ui.reload(prefix+'퀘스트 완료 · 기본 '+(after.base-before.base)+'점 · 보너스 '+(after.bonus-before.bonus)+'점'+(added.length?' · '+added.join(', '):''),after);
}
function galleryPage(ui,panel,q) {
  const {ctx}=ui,scope=JSON.stringify([ctx.state.session.id,ctx.state.user.id]);
  const reading=ctx.state.readingWork;
  const selected=(reading?.scope===scope && reading.questId===q.id && reading.version===q.version
    && q.works.find(w=>w.id===reading.workId)) || q.works.find(w=>w.startedMs!=null && !w.completed);
  const list=el('ul',null,'journey-works');
  const count=q.works.filter(w=>w.completed).length;
  const titleLine=el('div',null,'journey-attempt');
  titleLine.append(el('h4','작품 팻말'),el('strong',count+' / '+q.works.length+'편'));
  panel.append(titleLine,el('p',q.placeName+'의 작품 제목 팻말을 눌러 감상을 시작하세요. 작품 후기 보너스는 이 퀘스트에서 최대 '+q.workBonusCap+'점입니다.'),list);
  for(const w of q.works) {
    const row=el('li',null,w.completed?'done':'');
    row.append(icon(w.completed?'check':'book'));
    const state=w.completed?'감상 완료':w.startedMs!=null?'감상 중':'미감상';
    row.append(el('span',w.title+' · '+state+' · '+w.seconds+'초'+(w.reviewed?' · 후기 제출 ('+w.awarded+'점)':'')));
    if (w !== selected) row.append(ui.button((w.completed ? '다시 읽기 · ' : '읽기 · ') + w.title, async () => {
      await ctx.api('quest-work-open',{questId:q.id,version:q.version,workId:w.id});
      ctx.state.readingWork={scope,questId:q.id,workId:w.id,version:q.version};
      await ui.reload();
    }));
    list.append(row);
  }
  if (count === q.works.length && q.state === 'IN_PROGRESS' && q.current) {
    const reflection = el('section',null,'stack journey-reader');
    drawStep(ui,reflection,q);
    panel.append(reflection);
  }
  if(!selected || selected.text==null) return;
  ctx.state.readingWork={scope,questId:q.id,workId:selected.id,version:q.version};
  const article=el('article',null,'stack journey-reader'), title=el('h4',selected.title), body=el('p',selected.text);
  body.className='journey-copy';article.append(title,body);
  const finish=panel.querySelector('.journey-finish');
  if(finish)finish.after(article);else panel.prepend(article);
  title.tabIndex=-1;
  requestAnimationFrame(()=>{
    if(!ui.alive())return;
    if(finish && ui.notice.textContent.includes('퀘스트 완료')){
      finish.tabIndex=-1;
      finish.focus({preventScroll:true});
      ui.notice.scrollIntoView({block:'start'});
    } else {
      title.focus({preventScroll:true});article.scrollIntoView({block:'start'});
    }
  });
  if(!selected.completed && q.state==='IN_PROGRESS') {
    const payload={questId:q.id,version:q.version,workId:selected.id};
    const wait=el('div',null,'journey-time'),bar=meter('작품 감상 시간',selected.seconds*1000);
    let elapsed=selected.elapsedMs??0,anchor=null,queue=Promise.resolve(),finishing=false,inView=false;
    const report=action=>{
      const send=async()=>{
        if (!ui.alive() || finishing || (action==='quest-work-pulse' && (document.hidden || !inView))) return;
        const r=await ctx.api(action,payload);
        const recorded=r.elapsedMs??r.works?.find(w=>w.id===selected.id)?.elapsedMs;
        if(Number.isFinite(recorded)) elapsed=recorded;
        anchor=action==='quest-work-pulse' && !document.hidden && inView?performance.now():null;
        if(ui.alive()) tick();
      };
      queue=queue.then(send).catch(e=>{anchor=null;if(ui.alive())ui.note(e.message);});
      return queue;
    };
    const finish=ui.button('감상 완료',async()=>{
      finishing=true;
      try {
        await queue;
        if(!ui.alive()) return;
        const result=await ctx.api('quest-work-finish',payload);
        if(!ui.alive()) return;
        if(result.state==='COMPLETED') await completed(ui,'작품 감상을 기록했습니다. ');
        else await ui.reload('작품 감상을 기록했습니다.');
      } finally {finishing=false;}
    },'primary');
    function tick() {
      const extra=anchor==null || document.hidden || !inView?0:Math.min(4000,performance.now()-anchor);
      bar.value=elapsed+extra;
      const left=Math.ceil((bar.max-bar.value)/1000);
      wait.textContent=left?(inView?'남은 감상 시간 '+left+'초':'본문을 화면에 표시하면 감상 시간이 이어집니다. 남은 시간 '+left+'초'):'감상 완료를 기록할 수 있습니다.';
      finish.disabled=finishing || left>0;
    }
    const pause=()=>{anchor=null;tick();return report('quest-work-pause');};
    const visibility=()=>document.hidden || !inView?pause():report('quest-work-pulse');
    const observer=new IntersectionObserver(([entry])=>{
      if(inView===entry.isIntersecting)return;
      inView=entry.isIntersecting;void visibility();
    });
    observer.observe(body);
    const heartbeat=setInterval(()=>{if(!document.hidden && !finishing)void report('quest-work-pulse');},4000);
    const timer=setInterval(tick,350);
    tick();
    document.addEventListener('visibilitychange',visibility);
    window.addEventListener('pagehide',pause);
    ui.dispose(()=>{
      clearInterval(timer);clearInterval(heartbeat);observer.disconnect();
      document.removeEventListener('visibilitychange',visibility);
      window.removeEventListener('pagehide',pause);
      // 화면을 나가는 순간에는 기존 화면의 API가 정리되기 전에 전송한다.
      if(!finishing && elapsed<bar.max) void ctx.api('quest-work-pause',payload).catch(()=>{});
    });
    article.append(wait,bar,finish);
  } else if (!selected.reviewed && q.completionSource!=='manual' && ['IN_PROGRESS','COMPLETED'].includes(q.state)) {
    const paid=q.works.reduce((total,w)=>total+w.awarded,0);
    const available=Math.max(0,Math.min(selected.bonusPoints,q.workBonusCap-paid,ui.data.policy.bonusCap-ui.data.bonus));
    article.append(el('small','이 작품의 후기 보너스 '+available+'점'));
    const input=textInput(ui,article,'시인께 후기 남기기',1000);
    article.append(ui.button('작품 후기 제출',()=>ui.mutate('quest-reply',{questId:q.id,version:q.version,key:'work/'+selected.id,...input()},'작품 후기를 기록했습니다.')));
  }
  if(selected.reviewed) article.append(caption('check','후기 제출 완료 · '+selected.awarded+'점'));
  if(selected.completed && count<q.works.length) article.append(el('strong','다음 작품 · '+q.works.find(w=>!w.completed).title));
  article.append(ui.button('팻말로 돌아가기',()=>guideWorld(ctx,q.placeId,q.id)));
}
function questBrief(ui,q,site) {
  const brief=el('div',null,'journey-brief stack');
  const badge=el('small',q.releaseDay+'일차 · '+states[q.state]+(q.sample?' · 시험용 대체 자료':''));
  brief.append(badge,el('h3',q.title));
  if(q.version==null) {brief.append(el('p',q.description));return brief;}
  const name=site ? site.name+(site.provisional?' · 임시 위치':'') : q.placeName;
  const facts=el('div',null,'journey-facts');
  facts.append(caption('pin','장소 · '+name+'　기본 '+q.base+'점'),
    caption('time','전체 '+q.stepCount+'단계'+(q.estimatedSeconds?' · 최소 활동 '+q.estimatedSeconds+'초':'')));
  brief.append(facts);
  const details=el('details');details.append(el('summary','진행 순서와 보상'));
  const copy=el('p',q.description);
  if(ui.trial && q.sample) details.append(copy);
  else brief.append(copy);
  if(q.id==='q7') brief.append(el('p',q.sample?'브라우저 체험에서는 짧은 준비운동을 합니다.':'운영 운동 시간은 15분 이상입니다.'));
  const list=el('ol');
  q.sequence.forEach((t,i)=>{
    const li=el('li',t);
    if(q.works && i>0) {
      if(q.works[i-1]?.completed) li.prepend(icon('check'));
    } else if(q.state==='COMPLETED' || i<q.step) li.prepend(icon('check'));
    else if(i===q.step) li.setAttribute('aria-current','step');
    list.append(li);
  });
  details.append(list);
  if(q.bonusPoints && !q.works?.length) details.append(el('p',(q.bonus==='first'?'첫 도전 전체 정답':q.bonus==='perDocument'?'작품별 후기':'완료 후 후기 또는 답장')+' · 보너스 '+q.bonusPoints+'점'));
  if(q.items.length) details.append(el('p','획득 아이템 · '+q.items.map(i=>giftNames[i]).join(', ')));
  brief.append(details);
  return brief;
}

function finishCard(ui,panel,q,finale) {
  const {ctx,data}=ui;
  const manual=q.completionSource==='manual';
  const gifts=q.items.filter(id=>data.inventory.some(i=>i.id===id));
  const result=el('div',null,'journey-finish stack');
  result.append(caption(gifts[0]??finale?.effect??'check',gifts.length?'선물 획득 · '+gifts.map(id=>giftNames[id]).join(', '):'퀘스트 완료','journey-emblem'));
  if(manual) result.append(el('p','운영자가 수동으로 인정한 퀘스트입니다.'));
  else if(finale) result.append(el('p',finale.message));
  const reward=ui.trial?'체험 기록':data.nextReward?'망토까지 '+data.nextReward+'점':'망토 점수 기준 도달';
  result.append(el('strong','누적 '+data.total+'점 · 완료 '+data.questCount+'/10 · '+reward));
  const available=data.quests.filter(e=>e.state==='IN_PROGRESS' || e.state==='AVAILABLE').sort((a,b)=>a.releaseDay-b.releaseDay);
  const next=available.find(e=>e.state==='IN_PROGRESS')??available.find(e=>e.releaseDay>q.releaseDay)??available[0];
  if(data.questCount===10) result.append(el('p','열 곳의 R퀘스트를 모두 마쳤어요. 체크표에서 여정을 돌아보세요.'));
  if(next) {
    const go=ui.button((next.state==='IN_PROGRESS'?'이어 하기':'다음 미션')+' · '+next.releaseDay+'일차',()=>ui.select(next.id),'primary');
    go.append(icon('arrow'));result.append(go);
  }
  const actions=el('div',null,'journey-actions');
  actions.append(ui.button('미션 체크표 보기',()=>ctx.open('score')));
  if(gifts.length) actions.append(ui.button('선물 장착하러 가기',()=>ctx.open('rewards')));
    else if(ui.trial && data.questCount===10)actions.append(ui.button('망토와 면류관 입어 보기',()=>ctx.open('rewards')));
  result.append(actions);panel.append(result);
}

function travel(ui,q,showcase,effect) {
  const {ctx}=ui;
  const area=el('div',null,'stack journey-travel');
  const available=q.state==='AVAILABLE',arrived=ui.nearby(q.placeId);
  const start=available && !q.works?.length && ui.button('이 장소에서 시작',()=>ui.mutate('quest-start',{questId:q.id}),arrived?'primary':'secondary');
  if(available) {
    const actor=sampleActor(ui,q);
    if(actor && (!arrived || q.works?.length)) area.append(voice(actor));
    area.append(el('p',q.works?.length?'작품 팻말을 누르거나 ‘작품 팻말 선택’에서 읽을 작품을 고르세요.':
      arrived?'장소에 도착했어요. 아래에서 미션을 시작하세요.':
      (actor?'도착하면 ‘안내 듣기’로 배역을 만나고 ':'도착하면 ')+'‘R퀘스트 열기’를 눌러 주세요.'));
  }
  if(start && arrived) area.append(start);
  if(showcase && !['LOCKED','EXPIRED'].includes(q.state)) {
    area.append(ui.button(effect?'보상 연출 보기':'시연 장소로 바로 이동',()=>{
      if(effect) queueWorldEffect(ctx,q.placeId,effect);
      return guideWorld(ctx,q.placeId,q.id,true);
    },available && (!arrived || q.works?.length)?'primary':'secondary'));
  }
  area.append(ui.button('지도에서 장소 찾기',()=>guideWorld(ctx,q.placeId,q.id),available && !showcase && !arrived?'primary':'secondary'));
  if(start && !arrived) area.append(start);
  if(q.canRestart) area.append(ui.button('새 공개 판으로 처음부터 시작',()=>ui.mutate('quest-restart',{questId:q.id,version:q.version})));
  return area;
}

export function questPage(ui) {
  const {data,root,ctx}=ui;
  const top=el('div',null,'journey-title');
  top.append(el('h2','오늘의 R퀘스트'));
  const q=data.quests.find(q=>q.id===ui.selection)??data.quests.find(q=>q.releaseDay===data.day)??data.quests[0];
  const pick=el('select');
  for(const entry of data.quests) {
    const o=el('option',entry.releaseDay+'일차 · '+entry.title+' · '+states[entry.state]);o.value=entry.id;pick.append(o);
  }
  pick.value=q.id;
  pick.onchange=()=>ui.select(pick.value);
  top.append(field('퀘스트 선택',pick));
  const panel=el('section',null,'panel stack journey-board');
  const showcase=isShowcase(ctx.state.session);
  const brief=questBrief(ui,q,showcase && worldPlace(q.placeId));
  const action=el('div',null,'stack journey-action');
  action.append(ui.notice);
  panel.append(brief,action);
  root.append(top,panel);

  if(q.message) action.append(el('p',q.message));
  if(q.state==='LOCKED' && !q.message) action.append(caption('time',q.releaseDay+'일차 공개를 기다려 주세요.'));
  if(q.state==='EXPIRED' && !q.message) action.append(caption('time','활동 기간이 끝났습니다.'));
  const done=q.state==='COMPLETED';
  const finale=done && sampleActor(ui,q) && q.completionSource!=='manual' && SAMPLE_FINALE[q.id];
  if(done) finishCard(ui,action,q,finale);
  if(q.version!=null) {
    const effect=done && (q.items[0]??finale?.effect??({q5:'letter',q8:'note'}[q.id]));
    const guide=travel(ui,q,showcase,effect);
    if(q.state==='AVAILABLE' || done) action.append(guide);
    else panel.append(guide);
  }
  if(q.works?.length) {galleryPage(ui,action,q);return;}
  if(q.state==='IN_PROGRESS') drawStep(ui,action,q);
  for(const o of q.bonusOptions) {
    if(o.submitted) {action.append(caption('check',o.title+' 제출 완료'));continue;}
    const bonus=el('div',null,'stack journey-bonus');
    bonus.append(caption('star','선택 활동 · 보너스 최대 '+q.bonusPoints+'점'));
    const input=textInput(ui,bonus,o.title,1000);
    bonus.append(ui.button('보너스 글 제출',()=>ui.mutate('quest-reply',{questId:q.id,version:q.version,key:o.key,...input()},'글을 제출했습니다.')));
    action.append(bonus);
  }
}
