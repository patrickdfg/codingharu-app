import * as THREE from 'three';
import { art, featherFan, group, shadow, sides, ivory, honey, amber } from './camp-art.js';
import { sample } from './camp-rewards.js';
import { groundHeight } from '../map.js';

const ink='#201c2c';
function eyes(oval,w,y,z,r) {
  for(const s of sides) {
    oval(ink,s*w,y,z,r,r*1.17,r*.79);
    oval('#ffffff',s*w-r*.18,y+r*.36,z+r*.67,r*.33,r*.33,r*.28);
  }
}

function crow(g) {
  const body=group(g);
  const head=group(body,0,.102,.152);
  art(body,'crowBody',({oval})=>{
    oval('#28314d',0,0,0,.185,.172,.304,-.31);
    oval('#424c70',0,-.012,.096,.167,.156,.183);
    for(const s of sides) {
      oval('#1a253b',s*.048,-.098,-.281,.067,.043,.176,-.27,s*.26);
      oval(amber,s*.061,-.14,-.107,.027,.027,.074,.46);
    }
  });
  art(head,'crowHead',({oval,gem})=>{
    oval('#22293f',0,.017,0,.168,.157,.167);
    oval('#303b58',-.023,.146,-.044,.04,.073,.088,.74,0,-.43);
    gem(amber,0,-.035,.19,.081,.042,.118);
    gem(honey,0,-.008,.192,.081,.049,.128);
    for (const s of sides) oval('#8795bd',s*.089,.04,.122,.049,.058,.036);
    eyes(oval,.091,.04,.142,.039);
  });
  const wings=sides.map(s=>featherFan(body,s,false));
  return (t,phase)=>{
    const flap=t*9+.47*Math.sin(t*2);
    body.rotation.z=.115*Math.cos(phase);
    body.rotation.x=.08*Math.sin(flap);
    head.rotation.y=.235*Math.sin(t*2);
    for(let i=0;i<2;i++) wings[i].rotation.z=sides[i]*(.18+.65*Math.sin(flap));
  };
}

function boar(g) {
  const trunk=group(g,0,.33,0),head=group(trunk,0,.03,.315);
  art(trunk,'boarBody',({oval})=>{
    oval('#996044',0,0,-.043,.261,.237,.413);
    oval('#623c37',0,.148,-.018,.158,.124,.343);
    for(const s of sides) for(let i=0;i<3;i++)
      oval('#efb777',s*(.192-.014*i),.116,-.038-i*.09,.032,.033,.102,1.25,s*.42,.26);
  });
  art(head,'boarFace',({oval,shape})=>{
    oval('#95563d',0,0,0,.225,.213,.224);
    oval('#d59165',0,-.045,.098,.218,.158,.139);
    oval('#59322e',0,.119,.017,.125,.134,.141,-.34);
    oval('#f39980',0,-.056,.221,.131,.085,.062);
    for(const s of sides) {
      oval('#703a32',s*.046,-.053,.274,.022,.029,.012);
      shape('#54312d',[[.086,0,0,s*.125],[.144,.083,.066,s*.165],[.21,.067,.048,s*.187],[.278,0,0,s*.216]]);
      oval('#ee9d83',s*.186,.188,.043,.034,.055,.015,0,0,-.46*s);
      shape(ivory,[[-.125,0,0,s*.108,.16],[-.088,.038,.036,s*.142,.182],[-.038,.023,.027,s*.166,.199],[.013,0,0,s*.165,.204]]);
    }
    eyes(oval,.113,.044,.172,.039);
  });
  const tail=art(trunk,'boarTail',({rim,oval})=>{
    rim('#6f4033',0,.026,-.018,.045,.014,.32);
    oval('#6a3f32',0,-.019,0,.026,.026,.026);
  });
  tail.position.set(0,.072,-.451);
  const legs=[];
  for (const s of sides) for(const d of sides) {
    const leg=group(g,s*.143,.206,d*.22);
    art(leg,'boarLeg',({oval,box})=>{
      oval('#743c2d',0,-.051,0,.072,.13,.085);
      box('#452a2b',0,-.166,.013,.122,.087,.145,.031);
    });
    legs.push({leg,sign:s*d});
  }
  return (t,phase,speed)=>{
    const beat=t*(6.8+speed*2);
    trunk.position.y=.33+.025*Math.abs(Math.cos(beat));
    head.rotation.x=.1*Math.sin(beat)+.19*Math.max(0,Math.sin(t*2.1));
    head.rotation.y=.099*Math.sin(phase);
    tail.rotation.z=Math.sin(t*9);
    for(const {leg,sign} of legs) {
      leg.rotation.x=.48*sign*Math.sin(beat);
      leg.position.y=.206+.052*Math.max(0,sign*Math.cos(beat))-.021*Math.sin(beat)**2;
    }
  };
}

function snake(g) {
  const head=group(g,0,.234,.387);
  art(head,'snakeHead',({oval})=>{
    oval('#53a467',0,0,0,.166,.122,.186);
    oval('#f7df91',0,-.049,.054,.149,.082,.157);
    oval('#70bd65',0,.009,.059,.158,.086,.164);
    for (const s of sides) {
      oval(ivory,s*.095,.044,.133,.051,.057,.041);
      oval('#286248',s*.034,.006,.215,.012,.009,.007);
    }
    eyes(oval,.093,.044,.157,.036);
  });
  const tongue=art(head,'tongue',({box})=>{
    box('#e1505e',0,0,.043,.025,.012,.102);
    for (const s of sides) box('#e1505e',s*.009,0,.108,.011,.01,.053,0,0,s*.31);
  });
  tongue.position.set(0,-.045,.188);
  const segments=Array.from({length:15},(_,i)=>{
    const mesh=art(g,i%2?'greenScale':'limeScale',({oval})=>{
      oval(i%2?'#388752':'#57ad5e',0,0,0,.091,.085,.123);
      if(i%2) oval('#c4de64',0,.074,0,.038,.018,.044);
    });
    const r=1-.78*(i/14)**2;
    mesh.scale.set(r,r,Math.max(.55,r));
    return mesh;
  });
  return t=>{
    const wave=t*5.3;
    head.position.set(.073*Math.sin(wave),.236+.024*Math.sin(t*3),.393);
    head.rotation.y=.176*Math.cos(wave);
    tongue.scale.z=.12+Math.max(0,Math.sin(wave))**4;
    for(let i=0;i<segments.length;i++) {
      const mesh=segments[i],a=wave-i*.51;
      mesh.position.set((.084+.065*Math.sin(i*.23))*Math.sin(a),
        mesh.scale.y*.083+.088*Math.exp(-i*.87),.303-i*.072);
      mesh.rotation.y=.58*Math.cos(a);
    }
  };
}

export function animalModel(type,src,attach) {
  const root=new THREE.Group(),pivot=group(root),body=group(pivot);
  const flying=type==='crow';
  const shade=shadow(root,type==='boar'?1.08:.81,flying ? .71:1.47);
  const up=new THREE.Vector3(0,1,0),normal=new THREE.Vector3(),local=new THREE.Vector3();
  let lastX=Infinity,lastZ=Infinity;
  function alignShadow() {
    const {x,y,z}=root.position;
    if (Math.abs(x-lastX)+Math.abs(z-lastZ)>.24) {
      // 경사로에서도 반쪽만 그려지지 않도록 근처 두 지점에서 기울기를 구한다.
      const clamp=d=>THREE.MathUtils.clamp(d/.25,-.36,.36);
      normal.set(clamp(y-groundHeight(x+.25,z)),1,clamp(y-groundHeight(x,z+.25))).normalize();
      lastX=x;lastZ=z;
    }
    shade.quaternion.setFromUnitVectors(up,local.copy(normal).applyAxisAngle(up,-root.rotation.y));
  }
  let animate=({crow,boar,snake})[type](body);
  attach(pivot,src,flying ? .48:type==='boar' ? .66:.36,(model,gltf)=>{
    if (sample(gltf,type)) return false;
    if (flying) model.position.y=-.2;
    body.visible=false;
    animate=null;
    const clip=gltf.animations.find(c=>/fly|slither|move|walk/i.test(c.name))??gltf.animations[0];
    if(clip) {
      root.userData.mixer=new THREE.AnimationMixer(model);
      root.userData.mixer.clipAction(clip).play();
    }
  });
  root.userData.move=(dt,now,phase,speed,reduced,near)=>{
    if(near) alignShadow();
    const t=reduced?0:now*.001;
    if (flying) pivot.position.y=reduced?1.2:1.22+.103*Math.sin(phase)+.044*Math.sin(t*9);
    if (!reduced) root.userData.mixer?.update(dt);
    animate?.(t,reduced?0:phase,speed);
  };
  return root;
}
