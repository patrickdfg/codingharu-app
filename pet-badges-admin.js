/* Teacher-only certificate confirmation, mounted in member management. */
(() => {
 function el(tag,text,cls){const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;}
 window.CHPetBadges={mount(box,student,api){
  const section=el('section',null,'ad-pf'),head=el('h3','자격증 훈장'),status=el('p','취득한 자격증을 확인하는 중…','ad-note'),list=el('div'),form=el('form',null,'ad-tools'),pick=el('select'),date=el('input'),submit=el('button','취득 확인 · 훈장 등록','ad-btn small');pick.setAttribute('aria-label','취득 자격증');date.type='date';date.required=true;date.setAttribute('aria-label','자격증 취득일');date.max=new Date(Date.now()+9*3600000).toISOString().slice(0,10);date.value=date.max;submit.type='submit';form.append(pick,date,submit);form.hidden=true;section.append(head,status,list,form);box.append(section);
  let data,busy=false;
  function render(out){data=out;status.textContent='취득 확인된 '+out.badges.length+' / '+out.catalog.length+'개 · 학생이 직접 등록할 수 없어요.';list.replaceChildren();pick.replaceChildren();out.catalog.forEach(c=>{const earned=out.badges.find(x=>x.id===c.id),row=el('p'),option=el('option',c.name+(earned?' · 취득':''));option.value=c.id;pick.append(option);row.append(el('b',c.name+' '),el('span',earned?' · '+earned.date+' 취득':' · 아직 취득 전'));if(earned){const revoke=el('button','정정 · 취소','ad-btn small ghost');revoke.type='button';revoke.onclick=async()=>{if(busy||!confirm(student.name+' 학생의 '+c.name+' 훈장 등록을 취소할까요? 취득 정보 정정에만 사용해 주세요.'))return;await run('petBadgeRevoke',{badgeId:c.id});};row.append(' ',revoke);}list.append(row);});form.hidden=false;}
  async function run(action,args){if(busy)return;busy=true;section.inert=true;try{const out=await api(action,Object.assign({studentId:student.id},args));render(out);}catch(e){status.textContent=/알 수 없는 요청/.test(e.message)?'자격증 훈장 연결을 준비 중이에요. 서버 업데이트 후 등록할 수 있어요.':e.message;}finally{busy=false;section.inert=false;}}
  form.onsubmit=async e=>{e.preventDefault();const c=data.catalog.find(x=>x.id===pick.value);if(!c||!confirm(student.name+' 학생의 '+c.name+' 취득을 확인했나요?\n취득일: '+date.value))return;await run('petBadgeAward',{badgeId:c.id,date:date.value});};run('petBadgeList',{});
 }};
})();
