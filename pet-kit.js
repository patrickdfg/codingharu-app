/* Shared pet artwork and account-scoped API. Prices and ownership come from the server. */
(() => {
 'use strict';
 const base = new URL('./', document.currentScript.src).href;
 const chars = [
  ['maru','마루','주황 씨앗 탐험가','#ffebd8',640,585,48,34,488,543],
  ['nuri','누리','길을 그리는 민트콩','#e0f5ef',640,585,172,79,337,506],
  ['tori','토리','뚝딱뚝딱 도토리 발명가','#f4e7d9',640,585,171,70,296,444],
  ['lumi','루미','마음을 살피는 작은 별','#f0e6ff',640,585,147,91,340,453],
  ['coco','코코','다정한 버섯 정원사','#fff2ca',585,640,109,50,458,507],
  ['mongi','몽이','바람을 듣는 구름 친구','#e2f0ff',640,585,59,17,510,540]
 ].map(([id,name,identity,color,w,h,x,y,cw,ch])=>({id,name,identity,color,w,h,x,y,cw,ch}));
 const svg = {
  leaf:'<path d="M45 80Q35 30 12 20Q5 65 45 80M45 80Q45 15 86 12Q94 65 45 80" fill="#65c78e" stroke="#287d5d" stroke-width="4"/><path d="M45 90V54M45 64L66 38M45 73L26 46" fill="none" stroke="#287d5d" stroke-width="4"/>',
  crown:'<path d="M15 30L32 49L50 15L69 49L86 30L78 83H23Z" fill="#ffdb61" stroke="#b7762b" stroke-width="4" stroke-linejoin="round"/><path d="M25 69H77" stroke="#ff9d57" stroke-width="9"/><path d="M50 48L55 58L50 68L45 58Z" fill="#bb8ff0"/><circle cx="15" cy="27" r="6" fill="#fff2b2"/><circle cx="50" cy="12" r="6" fill="#fff2b2"/><circle cx="87" cy="27" r="6" fill="#fff2b2"/>',
  cap:'<path d="M16 70Q12 15 55 19Q91 26 82 70Z" fill="#e3bd87" stroke="#8b6241" stroke-width="4"/><ellipse cx="50" cy="72" rx="46" ry="13" fill="#efd2a6" stroke="#8b6241" stroke-width="4"/><path d="M19 58Q51 67 82 56" stroke="#7cbba2" stroke-width="10" fill="none"/><path d="M48 35L57 44L48 53L39 44Z" fill="#fff3a9"/>',
  wizard:'<path d="M22 74L48 8Q57 28 67 34L78 74Z" fill="#a68ad2" stroke="#62508d" stroke-width="4"/><ellipse cx="50" cy="78" rx="46" ry="12" fill="#bfa4e2" stroke="#62508d" stroke-width="4"/><path d="M52 32L56 41L66 42L58 49L60 60L51 54L41 60L43 49L36 42L47 41Z" fill="#ffe58a"/>',
  scarf:'<path d="M17 25Q50 46 83 25L85 48Q50 66 15 48ZM56 53L78 55L74 95L51 89Z" fill="#7ed9c2" stroke="#348a77" stroke-width="4" stroke-linejoin="round"/><path d="M59 78L75 82M58 86L73 90" stroke="#fff3bd" stroke-width="5"/>',
  bow:'<path d="M47 47Q8 7 9 47Q3 85 47 59M53 47Q92 7 91 47Q97 85 53 59M43 56L28 95L50 82L69 95L59 56" fill="#ee8f9d" stroke="#ae4e6a" stroke-width="4" stroke-linejoin="round"/><circle cx="50" cy="52" r="12" fill="#ffbfbc" stroke="#ae4e6a" stroke-width="4"/>',
  cape:'<path d="M35 17L8 91Q50 73 91 91L65 17Z" fill="#c6a1e1" stroke="#786098" stroke-width="4"/><path d="M37 29L22 83M48 31L45 79M60 30L72 84" stroke="#f7cda2" stroke-width="9"/><path d="M28 17Q50 29 72 17" fill="none" stroke="#f8e7a9" stroke-width="11"/>',
  wand:'<path d="M48 39L30 95" stroke="#9476b2" stroke-width="8" stroke-linecap="round"/><path d="M60 4L69 23L90 25L74 39L79 61L60 50L41 61L46 39L30 25L51 23Z" fill="#ffe187" stroke="#bd8536" stroke-width="4"/><path d="M11 13V29M3 21H19M86 71V87M78 79H94" stroke="#b6a0da" stroke-width="4"/>',
  flowers:'<path d="M20 43L52 90L78 41M50 35V90" stroke="#65a47a" stroke-width="6"/><path d="M34 61L41 97H68L76 61L54 72Z" fill="#f1cea5" stroke="#b38e68" stroke-width="3"/><g fill="#e996ba" stroke="#bb6a99" stroke-width="2"><circle cx="20" cy="28" r="14"/><circle cx="39" cy="28" r="14"/><circle cx="29" cy="14" r="14"/><circle cx="29" cy="40" r="14"/></g><g fill="#fff0a6" stroke="#d6ae53" stroke-width="2"><circle cx="61" cy="33" r="13"/><circle cx="82" cy="33" r="13"/><circle cx="72" cy="19" r="13"/><circle cx="72" cy="44" r="13"/></g><circle cx="29" cy="28" r="8" fill="#ffe4a4"/><circle cx="72" cy="33" r="7" fill="#e8a385"/>'
 };
 function el(tag,cls,text){const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
 function icon(art){const e=el('span','pet-item-art');if(svg[art])e.innerHTML=`<svg viewBox="0 0 100 100" aria-hidden="true">${svg[art]}</svg>`;else{e.classList.add('pet-landscape','pet-bg-'+art);e.textContent={forest:'🌱',sunset:'☀',night:'✦',cloud:'☁'}[art]||'✦';}return e;}
 function medal(badge,earned=true){
  const e=el('span','pet-medal'+(earned?' earned':''));e.style.setProperty('--medal',badge.color);e.innerHTML='<svg viewBox="0 0 100 120" aria-hidden="true"><path d="M22 7L46 7L58 49L35 60Z M54 7H78L65 60L42 49Z" fill="var(--medal)" stroke="#735f7a" stroke-width="2"/><circle cx="50" cy="72" r="37" fill="'+(earned?'#f7db8d':'#eee9e1')+'" stroke="'+(earned?'#b99753':'#d8cfc4')+'" stroke-width="3"/><circle cx="50" cy="72" r="29" fill="none" stroke="'+(earned?'#fff4c8':'#ded7cf')+'" stroke-width="3"/><path d="M50 48L57 63L74 65L61 77L64 94L50 86L35 94L38 77L26 65L43 63Z" fill="'+(earned?'var(--medal)':'#d4ccc3')+'"/></svg>';return e;
 }
 function scene(pet,catalog,pose){
  const c=chars.find(x=>x.id===pet.character)||chars[0],stage=el('div','pet-scene');stage.setAttribute('role','img');
  const items=(catalog?.items||[]),outfit=Object.values(pet.equipped||{}).map(id=>items.find(x=>x.id===id)).filter(Boolean);
  const bg=outfit.find(x=>x.slot==='background');stage.classList.add('pet-bg-'+(bg?.art||'forest'));stage.style.setProperty('--pet-wash',c.color);
  stage.setAttribute('aria-label',`${pet.nickname||c.name} · ${c.name}${outfit.length?' · '+outfit.map(x=>x.name).join(', '):''}`);
  const ground=el('span','pet-ground');stage.append(ground);
  if(Number.isInteger(pose)){
   const art=el('div','pet-action-pose');art.style.backgroundImage=`url(${base}characters/poses/${c.id}.webp)`;art.style.backgroundPosition=`${pose%4*100/3}% ${pose>=4?100:0}%`;stage.append(art);
  }else{
   const image=el('img','pet-body');image.alt='';image.src=base+'characters/'+c.id+'.webp';
   const scale=Math.min(68/c.cw,70/c.ch);image.style.cssText=`width:${c.w*scale}%;height:${c.h*scale}%;left:${50-(c.cw/2+c.x)*scale}%;top:${90-(c.y+c.ch)*scale}%`;
   stage.append(image);
   outfit.filter(x=>x.slot!=='background').forEach(item=>{const art=icon(item.art);art.classList.add('pet-wear','pet-wear-'+item.slot);if(item.slot==='head')art.style.top=(90-c.ch*scale-8)+'%';if(item.slot==='outfit'){art.style.top=({maru:56,nuri:50,tori:51,lumi:57,coco:58,mongi:58}[c.id])+'%';if(item.art==='cape')art.classList.add('pet-wear-cape');}stage.append(art);});
  }
  const badge=catalog?.badges?.find(x=>x.id===pet.badge);if(badge){stage.setAttribute('aria-label',stage.getAttribute('aria-label')+' · '+badge.name+' 훈장');const m=medal(badge);m.classList.add('pet-worn-medal');stage.append(m);}
  stage.append(el('span','pet-scene-star','✦'),el('span','pet-scene-star second','✧'));return stage;
 }
 function student(){const s=window.CHRecord?.session(),u=window.CHRecord?.student();return s?.role==='student'&&s.sid&&u&&String(s.sid).split('.')[0]===String(u.id)?u:null;}
 let compatibility=false,publicCatalog;
 const raw=(action,data)=>CHRecord.api(action,data,{timeoutMs:20000}).catch(e=>{e.message=String(e.message).replace(/펫이/g,'친구가').replace(/펫을/g,'친구를').replace(/펫으로/g,'친구로').replace(/펫/g,'친구');throw e;});
 async function compatGet(id){
  if(!publicCatalog){const r=await fetch(base+'pets/catalog.json');if(!r.ok)throw Error('친구 꾸미기를 불러오지 못했어요.');publicCatalog=await r.json();}
  const [record,balance]=await Promise.all([raw('load',{studentId:id,workbook:'codemaru-pet-v1'}),raw('pointsBalance',{studentId:id})]);
  const saved=record.state||{},free=publicCatalog.items.filter(x=>x.price===0&&x.level===1).map(x=>x.id);
  const pet={character:chars.some(c=>c.id===saved.character)?saved.character:'',nickname:String(saved.nickname||'').slice(0,24),equipped:{},badge:'',visible:saved.visible!==false,motion:saved.motion!==false,revision:record.updatedAt||0};
  ['head','outfit','hand','background'].forEach(slot=>{const key=saved.equipped?.[slot];pet.equipped[slot]=publicCatalog.items.some(x=>x.id===key&&x.slot===slot&&free.includes(key))?key:(slot==='background'?'forest-room':'');});
  return {pet,points:balance.points,owned:free,catalog:publicCatalog,badges:[],shopReady:false,growth:{level:1,name:'처음 만난 친구',count:0,next:publicCatalog.levels[1]}};
 }
 async function request(action,data){
  const u=student();if(!u)throw Error('학생으로 로그인해 주세요.');const sid=CHRecord.session().sid;let out;
  const payload=Object.assign({},data,{studentId:u.id});
  if(action==='petGet'){
   try{out=await raw(action,payload);compatibility=false;}catch(e){if(!/알 수 없는 요청/.test(e.message))throw e;compatibility=true;out=await compatGet(u.id);}
  }else if(compatibility){
   if(action!=='petSave')throw Error('포인트 상점은 곧 열려요. 무료 옷장부터 즐겨 주세요.');
   const latest=await compatGet(u.id);if(latest.pet.revision!==data.revision)throw Error('다른 화면에서 친구가 바뀌었어요. 다시 불러온 뒤 저장해 주세요.');
   if(student()?.id!==u.id||CHRecord.session()?.sid!==sid)throw Error('계정이 바뀌었어요. 다시 열어 주세요.');
   const pet=data.pet;if(!chars.some(c=>c.id===pet.character)||!pet.nickname?.trim()||Array.from(pet.nickname.trim()).length>12||/[<>\x00-\x1f]/.test(pet.nickname))throw Error('친구와 1~12글자의 별명을 확인해 주세요.');
   const equipped={};['head','outfit','hand','background'].forEach(slot=>{const key=pet.equipped?.[slot]||'';if(key&&!latest.catalog.items.some(x=>x.id===key&&x.slot===slot&&latest.owned.includes(key)))throw Error('무료 옷장의 아이템을 골라 주세요.');equipped[slot]=key;});
   await raw('save',{studentId:u.id,workbook:'codemaru-pet-v1',title:'내 친구 · 코드마루',page:'pets.html',progress:{done:0,total:0},state:{character:pet.character,nickname:pet.nickname.trim(),equipped,badge:'',visible:!!pet.visible,motion:!!pet.motion}});out=await compatGet(u.id);
  }else out=await raw(action,payload);
  if(student()?.id!==u.id||CHRecord.session()?.sid!==sid)throw Error('계정이 바뀌었어요. 다시 열어 주세요.');
  if(out.pet){window.dispatchEvent(new CustomEvent('codingharu:pet',{detail:{studentId:u.id,view:out}}));window.dispatchEvent(new CustomEvent('codingharu:points-balance',{detail:{points:out.points}}));}return out;
 }
 window.PetKit={base,chars,el,icon,scene,medal,student,request};
})();
