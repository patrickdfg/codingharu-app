import * as THREE from 'three';
import { art, group, sides, tau, pine, deep, jade, ivory, honey, amber } from './camp-art.js';

const gold='#fcb849',sun='#ffea92',blue='#55ccde',night='#183c56';
function cape({add,star,oval,gem}) {
  // 어깨에서 밑단으로 갈수록 주름이 넓어지는 천과 이중 금실 테두리
  const cols=24;
  function panel(c,lo,hi,start=0,end=cols) {
    const p=[],idx=[];
    const rows=Math.ceil((hi-lo)*10),w=end-start+1;
    for(let j=0;j<=rows;j++) for(let i=start;i<=end;i++) {
      const u=2*i/cols-1,v=lo+(hi-lo)*j/rows;
      p.push(u*(.179+.195*v**.75),-v*(.814-.116*u*u+.017*Math.cos(u*10)),
        -.038-v*.167+(.092+.017*v)*u*u+.028*Math.cos(u*12)*(.15+v));
      if(i>start && j>0) {
        const a=j*w+i-start;
        idx.push(a-w-1,a-w,a,a-w-1,a,a-1);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(p,3));
    geo.setIndex(idx);geo.computeVertexNormals();
    add(geo,c);
    const back=geo.clone();
    back.setIndex(idx.slice().reverse());back.computeVertexNormals();
    add(back,c);
  }
  panel(gold,0,.052);panel(pine,.052,.878,1,23);
  panel(honey,.052,.878,0,1);panel(honey,.052,.878,23,24);
  panel(sun,.878,.901);panel(deep,.901,.953);panel(gold,.953,1);
  star(honey,0,-.338,-.117,.144,.024,4);
  gem(whiteGold,0,-.339,-.146,.032,.063,.017);
  for(const s of sides) for(let i=0;i<4;i++)
    oval(i%2?jade:ivory,s*(.066+.044*i),-.52+.017*i*i,-.174+.007*i,.023,.058,.015,0,0,s*.57);
}

const whiteGold='#fff9c9';
function crown({rim,gem,shape,oval}) {
  shape(gold,[[-.049,.275,.275],[.01,.269,.269],[.041,.261,.261]],32);
  for (const y of [-.05,.037]) rim(sun,0,y,0,y<0?.275:.261,.014,Math.PI/2);
  for (let i=0;i<10;i++) {
    const a=i*tau/10,x=Math.sin(a)*.263,z=Math.cos(a)*.263;
    const height=i%5?.071:.116;
    gem(i%2?gold:honey,x,.052,z,.083,height,.044,0,a);
    oval(sun,x,height+.055,z,.024,.024,.024);
    gem(i%5?whiteGold:pine,x*1.065,-.005,z*1.065,.034,.048,.021,0,a);
  }
}

function armor({shape,box,oval,star,gem}) {
  const steel='#7197a6',silver='#bdd9db';
  shape(night,[[-.15,.274,.203],[.072,.252,.189],[.224,.234,.181],[.429,.267,.202],[.502,.241,.177]]);
  shape(steel,[[.132,.245,.196],[.34,.284,.227],[.434,.276,.209],[.507,.237,.178]]);
  for(const y of [.125,.187,.428]) shape(honey,[[y,.25+y*.079,.207],[y+.024,.256+y*.076,.212]]);
  shape('#85482e',[[.046,.257,.20],[.117,.256,.201]]);
  for(const s of sides) {
    box(gold,0,.083,s*.208,.105,.079,.024,.01);
    gem(night,0,.314,s*.237,.164,.155,.026);
    star(honey,0,.314,s*.268,.106,.015,4);
    for(const dir of sides) box(silver,s*.124,.328,dir*.206,.044,.244,.036,.01,0,s*dir*.42,-s*.46);
    oval(night,s*.282,.388,0,.132,.12,.174);
    oval(honey,s*.28,.431,0,.152,.089,.184,0,0,-s*.39);
    oval(silver,s*.272,.473,0,.143,.092,.181,0,0,-s*.39);
  }
  for(let i=0;i<10;i++) {
    const t=i*tau/10;
    box(i%2?deep:pine,.258*Math.sin(t),-.058,.193*Math.cos(t),.137,.174,.027,.01,-.14,t);
    oval(honey,.28*Math.sin(t),-.105,.216*Math.cos(t),.017,.017,.017);
  }
}

const props={
  fish({oval,shape,box}) {
    oval('#c46929',.06,0,0,.328,.214,.104);
    oval('#f2a342',.069,.02,0,.316,.19,.114);
    shape('#dc8535',[[-.199,0,0,-.383],[-.139,.063,.05,-.343],[0,.133,.077,-.289],[.132,.063,.053,-.343],[.207,0,0,-.381]]);
    for(const s of sides) {
      oval('#763b1f',.224,.057,s*.092,.031,.036,.017);
      for(let i=-1;i<2;i++) for(const d of sides)
        box('#c5762c',i*.088-.027,.02,s*(.117-.008*Math.abs(i)),.016,.171,.008,.004,0,0,d*.61);
    }
  },
  water({shape,oval,rim,gem}) {
    shape(blue,[[-.35,0,0],[-.321,.15,.15],[-.267,.179,.179],[.115,.17,.17],[.238,.093,.093],[.298,.084,.084]]);
    shape(ivory,[[-.176,.181,.181],[.06,.178,.178]]);
    shape(deep,[[.242,.118,.118],[.325,.119,.119],[.34,0,0]]);
    rim(honey,0,.24,0,.102,.016,Math.PI/2);
    for(const s of sides) {
      oval(pine,0,-.081,s*.18,.055,.056,.011);
      gem(pine,0,-.039,s*.18,.051,.064,.011);
    }
  },
  biscuit({box,oval}) {
    box('#b77635',0,0,0,.61,.477,.176,.075);
    for(const s of sides) {
      box('#ffca71',0,0,s*.034,.599,.469,.181,.079);
      for(let i=-1;i<2;i++) for(const d of sides)
        oval('#9c592d',i*.165,d*.083,s*.128,.032,.032,.009);
    }
  },
  letter({box,star}) {
    box(ivory,0,0,0,.43,.266,.033,.015);
    for(const s of sides) box(amber,s*.103,.048,.019,.237,.014,.008,0,0,0,s*.53);
    star(pine,0,-.024,.031,.054);
  },
  mailbox({box,rim,star}) {
    box('#a26138',0,-.24,0,.091,.373,.084,.01);
    box(pine,0,.104,0,.641,.473,.397,.065);
    box(honey,0,.334,0,.69,.077,.441,.029);
    for(const s of sides) {
      box(deep,0,.194,s*.203,.443,.058,.012,.005);
      star(ivory,0,.031,s*.211,.099);
    }
    rim(honey,0,.017,.212,.119,.009);
  },
  note({box,oval}) {
    box('#e9833a',0,.389,0,.032,.286,.028,.012);
    box(ivory,0,.042,0,.652,.438,.05,.02);
    for(const s of sides) {
      oval(pine,s*.07,.262,0,.067,.134,.035,0,0,-s*.89);
      for(let i=0;i<3;i++) box(amber,0,.127-i*.088,s*.028,.455-i*.038,.02,.009);
    }
  },
  gift({box,oval}) {
    box(pine,0,-.055,0,.526,.455,.444,.038);
    box(jade,0,.139,0,.571,.099,.49,.027);
    box(honey,0,-.044,0,.113,.493,.495,.011);
    for(const s of sides) oval(gold,.086*s,.249,0,.122,.068,.072,0,0,s*.46);
  },
  star({star,gem}) {
    star(amber,0,0,0,.31,.082);
    star(honey,0,0,.037,.282,.06);
    gem(whiteGold,0,.016,.071,.054,.109,.04);
  },
};

export function gift(parent,slot,size=1) {
  const g=art(parent,'gift-'+slot,props[slot]??props.gift);
  g.scale.setScalar(size);
  return g;
}

export function decorate(a,ids,models,attach) {
  const sig=ids.join(',');
  if (sig===a.campEquipment) return;
  a.campEquipment=sig;
  for(const o of a.campProps??[]) o.removeFromParent();
  a.campProps=[];
  a.cape=null;
  a.crowned=ids.includes('crown');
  a.holding=ids.some(id=>['fish','biscuit','water'].includes(id));
  if(a.bag) a.bag.visible=!ids.includes('cape') && !ids.includes('armor');
  function mount(parent,...pos) {
    const g=group(parent,...pos);
    a.campProps.push(g);
    return g;
  }
  for(const id of ids) {
    let anchor,model,height;
    if(id==='cape' && !ids.includes('armor')) {
      anchor=mount(a.torso,0,.485,-.157);
      model=art(anchor,'cape',cape);
      a.cape=anchor;
      height=.81;
    } else if(id==='armor') {
      anchor=mount(a.torso,0,.19,0);
      model=art(anchor,'armor',armor);
      model.position.y=-.19;
      height=.73;
    } else if(id==='crown') {
      anchor=mount(a.headPivot,0,.599,-.028);
      model=art(anchor,'crown',crown);
      height=.226;
    } else if(id==='star') {
      anchor=mount(a.torso,-.148,.383,ids.includes('armor')?.244:.18);
      model=gift(anchor,id,.287);
      anchor.rotation.y=-.28;
      height=.167;
    } else if(['fish','biscuit','water'].includes(id)) {
      anchor=mount(a.hand,.045,.047,.078);
      model=gift(anchor,id,id==='water'?.423:.399);
      height={fish:.194,biscuit:.184,water:.292}[id];
    } else if(id==='glow') {
      art(mount(a.root,0,.077,0),'glow',({rim,gem})=>{
        rim(honey,0,0,0,.453,.013,Math.PI/2);
        rim(jade,0,0,0,.408,.005,Math.PI/2);
        for(const s of sides) gem(ivory,.455*s,0,0,.05,.078,.05);
      },false);
      art(mount(a.elbows[1],0,-.154,0),'bangle',({rim})=>rim(blue,0,0,0,.078,.016,Math.PI/2),false);
    }
    if(anchor && models[id] && attach) attach(anchor,models[id],height,(root,gltf)=>{
      if (id==='cape' && gltf.scene.name==='armor' && gltf.asset.generator===demoGenerator) {
        anchor.position.set(0,0,0);
        anchor.rotation.set(0,0,0);
        a.cape=null;
        art(anchor,'armor',armor);
        model.visible=false;
        return false;
      }
      if (sample(gltf,id)) return false;
      model.visible=false;
      root.position.y=id==='cape'?-height:id==='crown'?-.044:-height/2;
    });
  }
}

// 프로젝트에서 만든 고정 시연 도형만 관절형으로 보완한다. 승인된 외부 모델·클립은 그대로 사용한다.
const demoGenerator='SS camp demo prop builder (procedural)';
export function sample(gltf,slot) {
  if(gltf.animations.length) return false;
  if(gltf.asset.generator===demoGenerator) return gltf.scene.name===slot;
  return gltf.asset.generator==='SS camp synthetic prop builder' &&
    ['cape','crown','star','fish','water','biscuit','mailbox','note'].includes(slot);
}

// 전망대의 쪽지를 거는 나무. 가지 끝과 매듭을 같은 좌표계에 두고 도착한 쪽지를 여기 고정한다.
export function wishTree(scene,x,y,z) {
  const tree=group(scene,x,y,z);
  art(tree,'wishTree',({shape,oval,box,rim})=>{
    const wood='#80472b';
    shape(wood,[[-.24,.165,.153],[.22,.123,.112],[.86,.073,.091,.064],
      [1.21,.082,.085,-.038],[1.69,.069,.069,-.082],[2.07,.034,.038,.022]]);
    for (const s of sides) {
      box(wood,.185*s,1.45,0,.099,.772,.097,.039,0,0,-s*.67);
      box(wood,.414*s,1.685,.076,.075,.46,.091,.032,.35,0,-s*.88);
      oval('#3e8d53',.43*s,1.94,.09,.375,.314,.359);
      oval('#70b95d',.528*s,2.06,.171,.254,.182,.226);
      oval('#46935a',.306*s,2.221,-.055,.347,.347,.392);
      oval('#a0cd66',.324*s,2.402,-.011,.281,.179,.243);
      for(let i=0;i<3;i++) oval(jade,.19*s+i*.087,2.213+i*.048,.349,.113,.055,.057,.12,0,s*.38);
    }
    oval('#30734a',0,2.024,-.025,.49,.344,.407);
    oval('#66ae51',-.041,2.379,.087,.373,.354,.362);
    oval('#9ac85c',-.089,2.584,.135,.29,.181,.286);
    // 앞쪽으로 뻗은 가지와 금색 고리
    box(wood,.151,1.561,.21,.55,.079,.085,.026,0,-.88,.31);
    rim(honey,.315,1.594,.394,.065,.014);
    for(const s of sides) oval('#f8ac41',.315+s*.046,1.576,.444,.066,.031,.028,0,0,s*.51);
    for(let i=0;i<6;i++) {
      const a=i*tau/6;
      oval('#487e47',.231*Math.sin(a),.081,.205*Math.cos(a),.11,.192,.09,.53,a,.3);
    }
  });
  return group(tree,.315,1.135,.414);
}
