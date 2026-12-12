import * as THREE from 'three';
import { Avatar } from '../avatar.js';
import { ANIM } from '../protocol.js';
import { FONT } from './text.js';
import { art, group, featherFan, sides, pine, deep, ivory, jade, honey, amber } from './camp-art.js';

const skin='#ffcc9f', hair='#422a29', chestnut='#573330', leather='#975334', navy='#24394b', white='#fffdf3';
const soccer='#138f82', shorts='#184960';

export function campLabel(text,style) {
  const mine=style==='mine',npc=style==='guide',place=style==='place';
  const c=document.createElement('canvas'),ctx=c.getContext('2d');
  const font='700 '+(mine?49:44)+'px '+FONT;
  ctx.font=font;
  const inset=npc || place?73:22;
  c.width=Math.min(930,Math.ceil(ctx.measureText(text).width+inset+26));
  c.height=94;
  ctx.font=font;
  ctx.textBaseline='middle';
  ctx.lineCap='round';
  ctx.lineJoin='round';
  ctx.fillStyle=npc?'#fff7e5':mine?'#103f3df7':'#103f3ded';
  ctx.strokeStyle=npc?'#bd8536':mine?honey:'#b1e7cf';
  ctx.lineWidth=3;
  ctx.beginPath();ctx.roundRect(3,3,c.width-6,76,38);ctx.fill();ctx.stroke();
  if (!place) {
    const x=c.width/2;
    ctx.beginPath();ctx.moveTo(x-13,76);ctx.lineTo(x,91);ctx.lineTo(x+13,76);
    ctx.fill();ctx.stroke();
  }
  if (npc || place) {
    ctx.strokeStyle=npc?pine:honey;
    ctx.lineWidth=5;
    ctx.beginPath();
    if (npc) {
      ctx.moveTo(42,21);ctx.quadraticCurveTo(45,39,60,41);
      ctx.quadraticCurveTo(45,43,42,61);ctx.quadraticCurveTo(39,43,24,41);
      ctx.quadraticCurveTo(39,39,42,21);
    } else {
      ctx.moveTo(42,62);ctx.bezierCurveTo(98,5,-14,5,42,62);
      ctx.moveTo(46,37);ctx.arc(42,37,4,0,Math.PI*2);
    }
    ctx.stroke();
  }
  ctx.fillStyle=npc?deep:ivory;
  ctx.fillText(text,inset,43,c.width-inset-22);
  const map=new THREE.CanvasTexture(c);
  map.colorSpace=THREE.SRGBColorSpace;
  const sprite=new THREE.Sprite(new THREE.SpriteMaterial({map,depthWrite:false,transparent:true,fog:false}));
  const h=place ? .63:mine ? .34:.39;
  sprite.userData={baseHeight:h,aspect:c.width/c.height};
  sprite.scale.set(h*sprite.userData.aspect,h,1);
  sprite.renderOrder=mine?6:5;
  return sprite;
}

function face(a,style) {
  const teacher=style==='teacher',angel=style==='angel';
  const base=angel?'#a76534':teacher?'#332930':hair;
  const lock=angel?'#d69952':teacher?'#46353a':chestnut;
  const head=a.headPivot;
  art(head,'face-'+style,({shape,oval,box,rim,add})=>{
    shape(skin,[[.018,0,0,0,.035],[.038,.137,.148,0,.042],[.092,.236,.2,0,.047],
      [.19,.298,.258,0,.023],[.29,.31,.285],[.42,.284,.239],[.515,.17,.17],[.54,0,0]],24);
    for(const s of sides) {
      oval(skin,s*.294,.202,0,.049,.068,.047);
      oval('#e79276',s*.317,.203,.028,.021,.039,.022);
      oval('#fc9985',s*.18,.171,.216,.043,.02,.009,0,s*.63,0);
      oval(base,s*.12,.306,.267,.054,.013,.011,0,s*.38,-s*.09);
      if (teacher) {
        rim('#78512d',s*.116,.236,.288,.084,.009,0,s*.17);
        box('#78512d',s*.248,.25,.156,.018,.014,.246,0,0,s*-.43);
      }
    }
    if(teacher) box('#78512d',0,.245,.301,.071,.014,.014);
    add(new THREE.TorusGeometry(.049,.009,6,14,1.9), '#8a4535',0,.167,.277,0,0,-2.52);
    // 뒷머리는 끝이 가늘어지도록 길이와 명암을 다르게 겹친다.
    oval(base,0,.323,-.09,.331,.281,.262);
    oval(lock,0,.408,-.036,.346,.223,.339,.13);
    for(let i=-3;i<=3;i++) {
      const x=i*.079,z=-.323+.011*i*i;
      const y=.073+.01*Math.abs(i)+.018*(i%2);
      shape(i%2?base:lock,[[y,0,0,x+.06,z+.109],[y+.096,.083,.069,x,z+.041],
        [.244,.103,.069,x-.014,z],[.389,.094,.062,x-.02,z+.014],[.48,0,0,x-.04,z+.066]],10);
    }
    for(const s of sides) {
      shape(base,[[.124,0,0,s*.292,.109],[.222,.043,.07,s*.286,.109],[.362,.071,.11,s*.268,.097],[.5,0,0,s*.22,.06]]);
      oval(lock,s*.245,.415,.124,.096,.16,.099,0,0,s*.39);
    }
    // 비대칭 앞머리와 정수리의 한 가닥
    for(const [x,y,dx,w] of [[-.254,.268,.15,.099],[-.157,.321,.18,.115],[-.028,.285,.146,.112],[.122,.353,.041,.087],[.234,.275,-.12,.09]]) {
      const z=.309-Math.abs(x)*.28;
      shape(x<0?lock:base,[[y,0,0,x,z],[y+.084,w*.78,.052,x+dx*.35,z+.017],
        [.49,w,.082,x+dx*.69,z-.032],[.56,w*.8,.078,x+dx*.89,z-.098],[.616,0,0,x+dx,z-.19]],12);
    }
    shape(lock,[[.537,.092,.079,0,-.042],[.626,.063,.067,.025,-.02],[.681,.031,.038,.082,.003],[.704,0,0,.15,.019]]);
    if (style==='mine') {
      oval(jade,-.243,.372,-.298,.041,.085,.017,0,.62,.86);
      oval('#5bae84',-.195,.401,-.326,.036,.072,.017,0,.62,-.18);
      oval(honey,-.178,.344,-.339,.036,.036,.034);
    }
  });
  a.eyes=group(head,0,.226,0);
  art(a.eyes,'camp-eyes',({oval})=>{
    for(const s of sides) {
      oval('#311f24',s*.113,0,.268,.034,.05,.022,0,s*.33);
      oval('#95553a',s*.115,-.019,.286,.018,.016,.007,0,s*.33);
      oval(white,s*.113-.01,.018,.288,.012,.013,.007);
    }
  });
}

function clothes(a,style) {
  const sport=style==='sport',guide=style==='teacher',angel=style==='angel';
  const coat=sport?soccer:angel?white:guide?ivory:style==='peer'?'#346885':pine;
  const trim=guide?pine:angel?honey:ivory;
  art(a.torso,'coat-'+style,({shape,box,oval,star})=>{
    shape(coat,[[-.016,0,0],[-.01,.205,.154],[.044,.228,.169],[.19,.21,.16],[.42,.236,.167],[.487,.208,.145],[.527,.142,.124],[.53,0,0]]);
    shape(guide?pine:angel?honey:deep,[[.016,.218,.165],[.029,.234,.178],[.067,.233,.176],[.075,.219,.166]]);
    oval(skin,0,.529,0,.098,.105,.098);
    if (sport) {
      for(const s of sides) {
        box(white,s*.069,.444,.163,.179,.029,.019,.008,0,0,s*.56);
        for(const z of [-.044,.044]) box(white,s*.224,.251,z,.02,.35,.034,.007);
      }
      for(const s of sides) {
        const k=s>0 ? .65:1;
        box(white,0,.361,s*.17,.157*k,.038*k,.019,.008);
        box(white,s*.007,.268+(1-k)*.093,s*.174,.043*k,.19*k,.018,.008,0,0,s*-.49);
      }
    } else {
      box(guide?pine:deep,0,.248,.166,.023,.357,.014,.006);
      for(let i=0;i<3;i++) oval(honey,0,.129+i*.089,.179,.016,.016,.009);
      for(const s of sides) {
        box(guide?pine:deep,s*.115,.14,.143,.122,.073,.025,.012,0,s*.38);
        box(trim,s*.115,.167,.149,.121,.018,.026,.007,0,s*.38);
      }
      if (guide || angel) {
        for(const s of sides) box(trim,s*.074,.422,.156,.066,.218,.026,.011,0,0,-s*.71);
        star(honey,-.119,.362,.181,.056);
      } else {
        for(const s of sides) box(leather,s*.146,.34,.123,.054,.327,.043,.017,0,s*.49,s*-.087);
        oval(amber,0,.506,0,.228,.076,.188);
        oval(honey,0,.531,0,.232,.062,.203);
        for(const s of sides) box(honey,s*.038,.414,.187,.066,.176,.032,.012,0,0,s*.36);
        oval(amber,0,.476,.2,.061,.048,.034);
        oval(honey,0,.486,.217,.05,.04,.021);
      }
    }
  });
  if (style==='mine' || style==='peer') {
    a.bag=art(a.torso,'satchel',({box,oval,rim})=>{
      for(const s of sides) box(leather,s*.139,.404,-.128,.057,.201,.061,.02,0,0,s*.23);
      box('#74412c',0,.232,-.21,.389,.361,.178,.06);
      box('#ba7038',0,.231,-.248,.374,.337,.155,.052);
      box('#edaa54',0,.302,-.284,.391,.176,.131,.05);
      box('#894825',0,.205,-.344,.067,.144,.024,.012);
      rim(honey,0,.208,-.365,.057,.011);
      oval(deep,0,.208,-.364,.054,.054,.012);
      oval(jade,.002,.212,-.381,.016,.035,.007,0,0,-.71);
      for(const s of sides) {
        oval(honey,s*.134,.292,-.349,.014,.014,.008);
        box('#f3bd74',s*.097,.117,-.325,.07,.011,.009,.004);
      }
    });
  }
  if (angel) {
    art(a.torso,'angelRobe',({shape})=>{
      shape(white,[[-.44,0,0],[-.43,.312,.26],[-.34,.30,.25],[.08,.212,.17],[.17,.199,.155]]);
      shape(honey,[[-.411,.316,.264],[-.382,.312,.261]]);
      shape(honey,[[.135,.217,.165],[.19,.216,.163]]);
    });
    a.wings=sides.map(s=>featherFan(a.torso,s,true));
    art(a.headPivot,'halo',({rim,gem})=>{
      rim(honey,0,.778,0,.232,.018,Math.PI/2);
      gem(ivory,0,.79,.23,.037,.066,.033);
    },false);
  }
  for(const s of sides) {
    const arm=s<0?a.armL:a.armR;
    arm.position.set(.241*s,.421,0);
    art(arm,'sleeve-'+style,({oval,shape})=>{
      oval(coat,0,-.068,0,.093,.154,.101);
      shape(sport?white:guide?pine:deep,[[-.189,.078,.079],[-.157,.091,.092],[-.144,.087,.087]]);
      if (sport) shape(skin,[[-.237,.056,.058],[-.178,.073,.073]]);
    });
    const elbow=group(arm,0,-.205,0);
    art(elbow,'forearm-'+style,({shape,oval})=>{
      oval(sport?skin:angel?white:ivory,0,-.056,0,.071,.166,.072);
      shape(sport?white:pine,[[-.18,.069,.069],[-.129,.075,.075]]);
      oval(skin,0,-.219,.008,.07,.084,.07);
      oval(skin,0,-.202,.068,.036,.048,.031);
    });
    if(s>0) a.hand=group(elbow,0,-.215,.047);
    a.elbows.push(elbow);
    const thigh=s<0?a.legL:a.legR;
    thigh.position.set(s*.107,0,0);
    art(thigh,sport?'shorts':'trousers',({shape,oval})=>{
      oval(sport?skin:navy,0,-.12,0,.091,.182,.097);
      shape(sport?shorts:navy,[[-.206,.094,.102],[-.174,.102,.118],[-.044,.107,.13],[.023,.09,.108]]);
      if(sport) shape(jade,[[-.203,.097,.105],[-.184,.104,.118]]);
    });
    const shin=group(thigh,0,-.248,0);
    art(shin,sport?'socks':'pants',({oval,shape})=>{
      oval(sport?white:navy,0,-.08,0,.081,.145,.085);
      shape(sport?pine:'#426171',[[-.177,.078,.079],[-.13,.086,.089]]);
      if(sport) shape(soccer,[[-.067,.084,.088],[-.043,.083,.088]]);
    });
    const shoe=group(shin,0,-.232,0);
    art(shoe,sport?'cleats':'boots',({oval,box})=>{
      box(sport?navy:leather,0,-.026,.033,.177,.126,.266,.055);
      box(ivory,0,-.079,.034,.184,.052,.275,.02);
      box(pine,0,-.104,.034,.182,.018,.272,.008);
      oval(sport?jade:honey,0,-.021,-.098,.047,.032,.009);
      for (const z of [.048,.089]) box(white,0,.036,z,.118,.015,.019,.006);
    });
    a.knees.push(shin);a.boots.push(shoe);
  }
}

function emblem(a,spirit) {
  a.symbol=group(a.hips,0,.47,0);
  art(a.symbol,spirit?'dove':'sunlight',({oval,gem,rim,star})=>{
    rim(honey,0,0,0,.344,.015);
    rim(ivory,0,0,0,.394,.006);
    if (spirit) {
      oval(white,0,-.031,0,.172,.09,.074,0,0,-.22);
      oval(white,.117,.044,0,.074,.074,.071);
      gem(honey,.195,.04,0,.052,.022,.024);
      for(const s of sides) for(let i=0;i<4;i++)
        oval(i%2?ivory:jade,s*(.063+i*.043),.118+i*.019,-.028,.046,.154,.034,0,0,-s*.79);
    } else {
      star(honey,0,0,0,.283,.057,8);
      star(ivory,0,0,.043,.182,.026,4);
    }
  },false);
  art(a.hips,'lotus',({add,rim})=>{
    for(let i=0;i<8;i++) {
      const phi=i*Math.PI/4;
      const petal=new THREE.SphereGeometry(1,10,8).scale(.086,.241,.049).rotateX(.84).rotateY(phi);
      add(petal,i%2?jade:ivory,.143*Math.sin(phi),-.18,.143*Math.cos(phi));
    }
    rim(honey,0,-.341,0,.184,.021,Math.PI/2);
  });
}

// Avatar의 입력·동기화·감정 표현은 유지하고, 캠프 프레임에만 전용 관절과 의상을 입힌다.
export class CampAvatar extends Avatar {
  constructor(id,name,style) {
    super({id,name:'',color:pine,isMe:style==='mine'});
    this.style=style;
    this.setProfile(name);
    this.hips.clear();
    this.torso.clear();
    this.headPivot.clear();
    this.hips.add(this.torso,this.legL,this.legR);
    this.torso.add(this.headPivot,this.armL,this.armR);
    for(const limb of [this.armL,this.armR,this.legL,this.legR]) limb.clear();
    this.headPivot.position.y=.534;
    this.meshes=[];
    this.elbows=[];this.knees=[];this.boots=[];
    this.elapsed=0;
    this.stride=0;
    this.phase=0;
    this.blob.scale.set(1.32,1,1.08);
    this.blob.position.y=.029;
    this.blob.material.polygonOffset=true;
    this.blob.material.polygonOffsetFactor=-3;
    this.blob.position.z=-.035;
    this.blob.raycast=()=>{};
    if (style==='god' || style==='spirit') emblem(this,style==='spirit');
    else if (style==='sign') {
      this.signFallback=art(this.hips,'camp-sign',({box,star})=>{
        box('#825535',0,.03,0,.104,1.27,.104,.017);
        box('#dbad60',0,.664,0,1.04,.48,.111,.03);
        box(deep,0,.664,.057,.985,.427,.034,.016);
        star(honey,0,.664,.097,.154);
      });
    } else {
      face(this,style);
      clothes(this,style);
    }
  }
  setProfile(name) {
    if(this.name===name) return;
    if(this.label) {
      this.label.material.map.dispose();
      this.label.material.dispose();
      this.label.removeFromParent();
    }
    this.name=name;
    this.label=name?campLabel(name,this.isMe?'mine':this.style==='peer'?'peer':'guide'):null;
    if(this.label) this.root.add(this.label);
  }
  update(dt,cam,options) {
    this.reduced=options.reduced;
    super.update(dt,cam,options);
    const scale=this.modelScale??1;
    this.root.scale.setScalar(scale);
    if (this.label) {
      const d=cam.distanceTo(this.pos);
      const h=this.label.userData.baseHeight*THREE.MathUtils.clamp(d/7.75,.49,3.4)/scale;
      const lower=this.anim===ANIM.SIT ? .32:this.anim===ANIM.PRAY ? .22:0;
      const top=this.style==='sign'?1.53:this.symbol?1.61:this.wings?1.99:this.crowned?2.01:1.83;
      this.label.scale.set(h*this.label.userData.aspect,h,1);
      this.label.position.y=top+h*.71-lower;
    }
  }
  animate(dt,dist) {
    if(this.reduced) this.emote=null;
    if(!this.reduced) this.elapsed+=dt;
    const t=this.elapsed,b=this.reduced?0:Math.sin(t*2.5+this.id);
    if(this.symbol || this.signFallback) {
      this.hips.position.y=.59;
      if (this.symbol) {
        this.symbol.position.y=.53+b*.048;
        this.symbol.rotation.z=b*.072;
      }
      return;
    }
    super.animate(dt,dist);
    const run=this.anim===ANIM.RUN;
    const moving=(run || this.anim===ANIM.WALK) && this.speed>.25;
    const posed=[ANIM.PRAY,ANIM.SIT,ANIM.AIR].includes(this.anim);
    const stride=this.stride=THREE.MathUtils.damp(this.stride,moving?1:0,17,dt);
    const swing=Math.sin(this.phase)*stride;
    const gait=run ? .325:.245;
    this.hips.rotation.y=swing*.105;
    this.hips.position.x=.024*Math.cos(this.phase)*stride;
    this.torso.rotation.y=-swing*.23;
    this.headPivot.rotation.y=swing*.1;
    this.headPivot.rotation.x=this.j.headX-(run ? .128:.031)*stride;
    if (this.emote==='bow' && this.offering) this.torso.rotation.x*=.22;
    this.torso.position.y=b*.006;
    this.eyes.scale.y=this.reduced?1:1-.94*Math.max(0,1-Math.abs((t+this.id*.76)%3.84-2)*13);
    if (!posed) this.hips.position.y=.59-stride*(.035+.052*swing*swing)+(run ? .047*stride:0);
    else this.hips.position.y=this.j.hipY+.054;
    for (let i=0;i<2;i++) {
      const s=sides[i],leg=i?this.legR:this.legL,arm=i?this.armR:this.armL;
      const knee=this.knees[i],boot=this.boots[i],elbow=this.elbows[i];
      if (!posed) {
        // 발목을 기준으로 두 마디의 각도를 풀어, 디디는 동안 밑창이 수평으로 남는다.
        const lift=Math.max(0,s*Math.cos(this.phase))*stride;
        const z=s*gait*swing;
        const y=this.hips.position.y-.113-lift*(run ? .209:.122);
        const bend=Math.acos(Math.min(1,Math.hypot(y,z)/.48));
        leg.rotation.x=-Math.atan2(z,y)-bend;
        knee.rotation.x=2*bend;
        boot.rotation.x=-leg.rotation.x-knee.rotation.x+lift*(run ? .56:.23);
      } else {
        knee.rotation.x=this.anim===ANIM.PRAY ? .06:this.anim===ANIM.AIR ? .58:.22;
        boot.rotation.x=-.18;
      }
      if (!this.emote && !posed) {
        arm.rotation.set(s*swing*(run ? .91:.58)+.11,0,s*(.107+.022*b));
        elbow.rotation.x=-.21-stride*(run ? .97:.27);
        if (this.holding && i===1) {
          arm.rotation.x=-.28;arm.rotation.z=.26;elbow.rotation.x=-.98;
        }
      } else if (this.emote==='bow') {
        const reach=Math.sin(Math.PI*this.emoteT/1.5);
        arm.rotation.set(-reach*(this.offering?1.06:.55),0,-s*.25*reach);
        elbow.rotation.x=-(this.offering ? .71:.81)*reach;
      } else {
        elbow.rotation.x=this.emote==='wave'?-.46:-.15;
      }
      if (this.wings) this.wings[i].rotation.set(0,s*(.35+.15*b),s*(.09+.071*b));
    }
    if(this.hand) this.hand.rotation.x=-this.armR.rotation.x-this.elbows[1].rotation.x;
    if(this.bag) this.bag.position.y=.016*stride*Math.sin(this.phase*2);
    if(this.cape) {
      this.cape.rotation.x=.12+.26*stride+b*.047+.062*swing;
      this.cape.rotation.z=.057*swing;
    }
  }
}
