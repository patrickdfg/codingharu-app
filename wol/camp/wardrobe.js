import { el,button } from './profile-dom.js';

// 월드와 같은 캠프 모델을 독립적으로 그린다. 아이템 원장과 공개 프로필에는 접근하지 않는다.
export function mountWardrobe(slot,summary) {
  const frame=el('iframe',null,'fitting-model');
  frame.title='캠프 캐릭터 3D 미리보기';
  frame.srcdoc=`<!doctype html><html lang="ko"><head><meta charset="utf-8">
    <meta http-equiv="Content-Security-Policy" content="default-src 'self';script-src 'self' 'unsafe-inline';style-src 'unsafe-inline';img-src 'self' data:;connect-src 'self'">
    <script type="importmap">{"imports":{"three":"/wol/vendor/three/build/three.module.js","three/addons/":"/wol/vendor/three/examples/jsm/"}}</script>
    <script type="module">import { stage } from '/wol/camp/wardrobe.js';window.buildStage=stage;</script>
    <style>body{margin:0;font:600 16px system-ui;color:#255550;text-align:center}canvas{display:block;width:100vw;height:100dvh;touch-action:pan-y;cursor:grab}canvas:active{cursor:grabbing}</style>
    </head><body><p>캐릭터를 준비하고 있어요.</p></body></html>`;
  const controls=el('div',null,'fitting-controls');
  const picked=el('h3','내 장착품');
  const explanation=el('p');
  const options=el('div',null,'outfits');
  const actual=summary.inventory.filter(i=>i.equipped).map(i=>i.id);
  const sets=[
    ['내 장착품',actual,'현재 탐방에 적용된 장착품입니다.'],
    ['망토',['cape','glow'],'50점부터 망토와 동물 포획 효과를 받을 수 있어요.'],
    ['면류관',['cape','crown','glow'],'새벽 미션을 8회 인정받으면 면류관을 받을 수 있어요.'],
    ['전투복',['armor'],'특별 의상으로 제안된 시연용 전투복입니다.'],
    ['교사 별',['star'],'교사에게 표시되는 별 배지 시안입니다.']
  ];
  let selected,disposed=false,viewer;
  function select(i){
    selected=i;
    const [name,ids,note]=sets[i];
    picked.textContent=i?name+' 미리보기':name;
    explanation.textContent=note;
    for(const [j,b] of [...options.children].entries())b.setAttribute('aria-pressed',String(i===j));
    viewer?.dress(ids,i===1);
  }
  sets.forEach(([name],i)=>options.append(button(name,()=>select(i))));
  select(0);
  const turn=button('뒤돌아보기',()=>viewer?.turn(),'turn-model');
  controls.append(el('span','3D 옷장','eyebrow'),picked,explanation,options,turn,
    el('small','미리보기는 점수나 장착 기록을 바꾸지 않습니다.'));
  frame.addEventListener('load',async()=>{
    try{
      if(disposed)return;
      viewer=await frame.contentWindow.buildStage();
      if(disposed)viewer.destroy();
      else select(selected);
    }catch{
      if(!disposed){frame.remove();turn.disabled=true;explanation.textContent='3D를 사용할 수 없습니다. 의상을 선택해 획득 조건을 확인하세요.';}
    }
  },{once:true});
  slot.append(frame,controls);
  return ()=>{disposed=true;viewer?.destroy();frame.remove();};
}

export async function stage(){
  const [T,{CampAvatar},{decorate}]=await Promise.all([
    import('three'),import('../js/scene/camp-avatar.js'),import('../js/scene/camp-rewards.js')]);
  const render=new T.WebGLRenderer({alpha:true,antialias:true,powerPreference:'low-power'});
  const canvas=render.domElement;
  canvas.setAttribute('aria-label','좌우로 끌어 캐릭터 돌리기');
  document.body.replaceChildren(canvas);
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,40);
  const avatar=new CampAvatar(1,'','mine');
  const key=new T.DirectionalLight(0xffefdc,1.95);
  key.position.set(-3,5,4);
  const rim=new T.DirectionalLight(0xffdc85,1.6);
  rim.position.set(2,2,-2);
  scene.add(avatar.root,key,rim,new T.HemisphereLight(0xfffded,0xc8efd9,1.86));
  for(const [radius,y,h,color] of [[.94,-.125,.075,0x145050],[.934,-.074,.028,0xffd779],[.91,-.034,.066,0x74b8a2]]){
    const disc=new T.Mesh(new T.CylinderGeometry(radius,radius,h,64),new T.MeshStandardMaterial({color,roughness:.87}));
    disc.position.y=y;
    scene.add(disc);
  }
  const loop=new T.Mesh(new T.TorusGeometry(.77,.009,6,64),new T.MeshBasicMaterial({color:0xffeda9}));
  loop.rotation.x=Math.PI/2;
  scene.add(loop);
  function size(){
    render.setPixelRatio(Math.min(1.75,devicePixelRatio));
    render.setSize(innerWidth,innerHeight,false);
    camera.aspect=innerWidth/Math.max(1,innerHeight);
    camera.position.set(0,1.61,Math.max(4.18,3.31/camera.aspect));
    camera.lookAt(0,.92,0);
    camera.updateProjectionMatrix();
  }
  size();
  window.addEventListener('resize',size);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last=0,rotation=.29,target=rotation,drag;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=e.clientX;};
  canvas.onpointermove=e=>{if(drag==null)return;target+=(e.clientX-drag)*.022;drag=e.clientX;};
  canvas.onlostpointercapture=()=>{drag=null;};
  render.setAnimationLoop(now=>{
    const dt=Math.min((now-last)/1000,.1);
    if(document.hidden||dt<1/32)return;
    last=now;
    rotation=reduce?target:T.MathUtils.damp(rotation,target,10,dt);
    avatar.setLocal(0,0,0,rotation,0,0);
    avatar.update(dt,camera.position,{labels:false,bubbles:false,reduced:reduce});
    render.render(scene,camera);
  });
  return {
    turn(){target+=Math.PI;},
    dress(ids,back){decorate(avatar,ids,{});target=back?2.63:.29;},
    destroy(){window.removeEventListener('resize',size);render.setAnimationLoop(null);avatar.dispose();render.dispose();render.forceContextLoss();}
  };
}
