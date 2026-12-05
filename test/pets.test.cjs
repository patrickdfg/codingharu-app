const fs=require('fs'),vm=require('vm'),assert=require('assert');
const ctx=vm.createContext({console,Date,JSON,Number,String,Array,Object,Error,Math,Set});
const addon=process.env.PET_TEST_ADDON==='1';
vm.runInContext(addon?(process.env.PET_SERVER_BASE?fs.readFileSync(process.env.PET_SERVER_BASE,'utf8'):require('child_process').execFileSync('git',['show','033d042:server/record.gs'],{encoding:'utf8'})):fs.readFileSync('server/record.gs','utf8'),ctx);
if(addon){vm.runInContext(fs.readFileSync('server/pets-addon.gs','utf8'),ctx);vm.runInContext(`const PET_CATALOG_=PET_CATALOG_ADDON_;['petGet','petSave','petBuy','petBadgeList','petBadgeAward','petBadgeRevoke'].forEach(k=>ACTIONS_[k]=petAction_(k));`,ctx);}
vm.runInContext(`
var db={points:[],pets:[],petBadges:[]},locked=false,failWrite=false;
checkSid_=(sid,id)=>{if(sid!=='sid:'+id)throw Error('인증');};student_=id=>{if(!['1','2'].includes(String(id)))throw Error('학생');return [String(id),'학생'];};
rows_=k=>db[k]||[];findWorkbook_=()=>null;teacher_=a=>{if(a!=='teacher')throw Error('권한');return {email:'teacher@example.test'};};Utilities={formatDate:()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10)};sheet_=k=>({appendRow:r=>{if(failWrite){failWrite=false;throw Error('저장 실패');}db[k].push(r);},getRange:(row)=>({setValues:values=>{db[k][row-2]=values[0];}}),deleteRow:row=>db[k].splice(row-2,1)});
withLock_=fn=>{assertLock(!locked);locked=true;try{return fn();}finally{locked=false;}};
function assertLock(ok){if(!ok)throw Error('중첩잠금');}
`,ctx);
if(addon)vm.runInContext('petAddonRows_=rows_;petAddonSheet_=sheet_;',ctx);
const run=x=>vm.runInContext(x,ctx),call=(action,x)=>{ctx.input=x;return run(`ACTIONS_[${JSON.stringify(action)}](input)`);};
const req={sid:'sid:1',studentId:'1'};
assert.deepStrictEqual(JSON.parse(JSON.stringify(run('PET_CATALOG_'))),JSON.parse(fs.readFileSync('pets/catalog.json')));
assert.throws(()=>call('petGet',{studentId:'1'}));assert.throws(()=>call('petGet',{sid:'sid:1',studentId:'2'}));assert.throws(()=>call('petBuy',{auth:'teacher',studentId:'1',itemId:'star-crown'}));
let view=call('petGet',req);assert.equal(view.pet.character,'');assert.equal(view.growth.level,1);assert(view.owned.includes('leaf-pin'));assert(!view.owned.includes('cloud-room'));
const pet={...JSON.parse(JSON.stringify(view.pet)),character:'nuri',nickname:'나의 누리'};
assert.throws(()=>call('petBuy',{...req,itemId:'star-crown'}));
view=call('petSave',{...req,revision:0,pet});assert.equal(view.pet.character,'nuri');assert.equal(view.pet.revision,1);
assert.equal(call('petGet',{sid:'sid:2',studentId:'2'}).pet.character,'');
assert.throws(()=>call('petSave',{...req,revision:0,pet}));
for(const p of [{...pet,nickname:'x'.repeat(13)},{...pet,nickname:'<img>'},{...pet,character:'pororo'},{...pet,equipped:{head:'star-crown'}},{...pet,equipped:{head:'mint-scarf'}},{...pet,visible:'true'}])assert.throws(()=>call('petSave',{...req,revision:1,pet:p}));
assert.throws(()=>call('petBuy',{...req,itemId:'star-crown'}));assert.equal(run('db.points.length'),0);
run(`db.points.push(['1',new Date(),'teacher','seed',400,'','']);`);
for(const field of ['price','amount','points','owned','level'])assert.throws(()=>call('petBuy',{...req,itemId:'star-crown',[field]:0}));
assert.throws(()=>call('petBuy',{...req,itemId:'unknown'}));assert.throws(()=>call('petBuy',{...req,itemId:'cloud-room'}));
run('failWrite=true');assert.throws(()=>call('petBuy',{...req,itemId:'star-crown'}));assert.equal(call('petGet',req).points,400);
view=call('petBuy',{...req,itemId:'star-crown'});assert.equal(view.points,250);assert.equal(view.purchased,true);assert(view.owned.includes('star-crown'));
// Lost response, double click and another device all resolve to the same durable receipt.
for(let i=0;i<4;i++){view=call('petBuy',{...req,itemId:'star-crown'});assert.equal(view.points,250);assert.equal(view.purchased,false);}
assert.equal(run(`db.points.filter(r=>r[2]==='pet-shop').length`),1);
view=call('petBuy',{...req,itemId:'rainbow-cape'});assert.equal(view.points,0);assert.throws(()=>call('petBuy',{...req,itemId:'flower-bunch'}));
let saved={...JSON.parse(JSON.stringify(view.pet)),equipped:{head:'star-crown',outfit:'rainbow-cape',hand:'',background:'forest-room'}};
view=call('petSave',{...req,revision:1,pet:saved});assert.equal(view.pet.equipped.head,'star-crown');
// Reload on a new device returns the identical persistent wardrobe; growth excludes shop and teacher changes.
assert.equal(call('petGet',req).pet.nickname,'나의 누리');assert.equal(view.growth.count,0);
run(`for(let i=0;i<15;i++)db.points.push(['1',new Date(),'lesson','lesson-'+i,100,'','']);db.points.push(['1',new Date(),'lesson','lesson-0',100,'','']);`);
view=call('petGet',req);assert.equal(view.growth.count,15);assert.equal(view.growth.level,3);assert(view.owned.includes('cloud-room'));assert.equal(call('petGet',{sid:'sid:2',studentId:'2'}).growth.count,0);
saved={...JSON.parse(JSON.stringify(view.pet)),character:'mongi',visible:false,motion:false,equipped:{...view.pet.equipped,background:'cloud-room'}};
view=call('petSave',{...req,revision:view.pet.revision,pet:saved});assert.equal(view.pet.visible,false);assert.equal(view.pet.motion,false);assert(view.owned.includes('star-crown'));
console.log('PASS pets: student-only / isolated persistence / revision conflict / catalogue authority / balance / durable once-only purchases / failed writes / owned-slot checks / growth / free unlock / visibility and motion.');
// Seven independent, teacher-confirmed qualification medals. No prerequisite or point reward.
const ids=['cos3','cos2','cos1','cospro3','cospro2','ctaa2','ctaa1'];
assert.deepStrictEqual(JSON.parse(JSON.stringify(run('PET_CATALOG_.badges.map(x=>x.id)'))),ids);
assert.throws(()=>call('petBadgeList',req));assert.throws(()=>call('petBadgeAward',{...req,auth:'teacher',badgeId:'cos3',date:'2026-01-01'}));assert.throws(()=>call('petBadgeAward',{auth:'student',studentId:'1',badgeId:'cos3',date:'2026-01-01'}));
for(const date of ['2999-01-01','2026-02-30','not-a-date'])assert.throws(()=>call('petBadgeAward',{auth:'teacher',studentId:'1',badgeId:'cos3',date}));
const balanceBefore=call('petGet',req).points;
for(const id of ids.slice().reverse()){
 const result=call('petBadgeAward',{auth:'teacher',studentId:'1',badgeId:id,date:'2026-01-01'});assert(result.badges.some(x=>x.id===id));
 call('petBadgeAward',{auth:'teacher',studentId:'1',badgeId:id,date:'2026-01-01'});
}
view=call('petGet',req);assert.equal(view.badges.length,7);assert.equal(view.points,balanceBefore);assert.equal(call('petGet',{sid:'sid:2',studentId:'2'}).badges.length,0);
view=call('petSave',{...req,revision:view.pet.revision,pet:{...JSON.parse(JSON.stringify(view.pet)),badge:'ctaa1'}});assert.equal(view.pet.badge,'ctaa1');
assert.throws(()=>call('petSave',{sid:'sid:2',studentId:'2',revision:0,pet:{...pet,badge:'ctaa1'}}));
call('petBadgeRevoke',{auth:'teacher',studentId:'1',badgeId:'ctaa1'});assert.equal(call('petGet',req).pet.badge,'');assert.equal(call('petGet',req).badges.length,6);
assert.throws(()=>call('petBadgeRevoke',{...req,auth:'teacher',badgeId:'cos3'}));
// Legacy free pets migrate; forged paid ownership and badges never migrate.
run(`findWorkbook_=(id,key)=>id==='2'?{row:[0,0,0,0,0,0,0,0,0,0,JSON.stringify({character:'coco',nickname:'콩콩',equipped:{head:'star-crown',outfit:'mint-scarf'},badge:'cos1',visible:false})]}:null;`);
view=call('petGet',{sid:'sid:2',studentId:'2'});assert.equal(view.pet.character,'coco');assert.equal(view.pet.nickname,'콩콩');assert.equal(view.pet.visible,false);assert.equal(view.pet.equipped.head,'');assert.equal(view.pet.equipped.outfit,'mint-scarf');assert.equal(view.pet.badge,'');
console.log('PASS seven medals: teacher-only / independent order / real past dates / no duplicates or points / student isolation / wear and revoke / safe free-pet migration.');
