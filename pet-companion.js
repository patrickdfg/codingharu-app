/* Compact companion in the existing lesson header. No extra floating game overlay. */
(async () => {
 'use strict';
 const base=CHRecord.base,bar=document.getElementById('ch-student');if(!bar)return;
 if(!window.PetKit)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=base+'pet-kit.js';s.onload=resolve;s.onerror=reject;document.head.append(s);}).catch(()=>{});
 if(!window.PetKit)return;const K=PetKit,user=K.student();if(!user)return;
 const link=document.createElement('link');link.rel='stylesheet';link.href=base+'pets.css';document.head.append(link);
 const wrap=K.el('div','pet-companion'),home=K.el('a',null,'내 친구');home.href=base+'pets.html';wrap.append(home);bar.append(wrap);
 let view,button,dialog,refreshing=false;
 function paint(out){if(K.student()?.id!==user.id)return;view=out;button?.remove();button=null;if(!view.pet.character||!view.pet.visible)return;
  button=K.el('button','pet-companion-open');button.type='button';button.setAttribute('aria-label',(view.pet.nickname||'나의 친구')+' 만나기');const stage=K.scene(view.pet,view.catalog);if(view.pet.motion)stage.classList.add('pet-breathe');button.append(stage);button.onclick=open;wrap.prepend(button);
 }
 async function refresh(){if(refreshing||K.student()?.id!==user.id)return;refreshing=true;try{paint(await K.request('petGet'));}catch(e){home.title='연결되면 저장된 친구을 다시 불러와요.';}finally{refreshing=false;}}
 function open(){dialog?.remove();dialog=K.el('dialog','pet-mini-dialog');dialog.setAttribute('data-ch-app','');const title=K.el('h2',null,view.pet.nickname),close=K.el('button','pet-mini-close','×');close.type='button';close.setAttribute('aria-label','친구 창 닫기');close.onclick=()=>dialog.close();title.id='petMiniTitle';dialog.setAttribute('aria-labelledby',title.id);dialog.append(close,title,K.scene(view.pet,view.catalog));const message=K.el('p','pet-mini-message','오늘도 작은 도전부터 함께 해 보자!');dialog.append(message);
  const play=K.el('button',null,'응원 받기');play.type='button';play.onclick=()=>{const pose=view.catalog.levels.find(x=>x.level===view.growth.level)?.pose||1;dialog.querySelector('.pet-scene').replaceWith(K.scene(view.pet,view.catalog,pose));message.textContent=['한 번에 안 돼도 괜찮아. 다시 해 보면 되지!','네가 고친 부분, 나도 봤어. 멋진 발견이야!','잠깐 쉬어도 괜찮아. 준비되면 함께 가자.'][Math.floor(Math.random()*3)];};dialog.append(play);
  const edit=K.el('a',null,'친구 바꾸기 · 꾸미기');edit.href=base+'pets.html';dialog.append(edit);const hide=K.el('button','pet-hide','수업 화면에서 숨기기');hide.type='button';hide.onclick=async()=>{hide.disabled=true;try{const pet=JSON.parse(JSON.stringify(view.pet));pet.visible=false;const out=await K.request('petSave',{pet,revision:pet.revision});paint(out);dialog.close();}catch(e){message.textContent=e.message;hide.disabled=false;}};dialog.append(hide);dialog.addEventListener('close',()=>{button?.focus();});document.documentElement.append(dialog);dialog.showModal();
 }
 window.addEventListener('codingharu:pet',e=>{if(e.detail?.studentId===user.id)paint(e.detail.view);});
 window.addEventListener('codingharu:account',()=>{wrap.remove();dialog?.remove();});
 window.addEventListener('online',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
 refresh();
})();
