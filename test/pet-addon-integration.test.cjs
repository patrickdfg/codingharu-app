// Verify the drop-in Pets.gs against the pre-change server's real sheet/row helpers.
const fs=require('fs'),vm=require('vm'),assert=require('assert'),cp=require('child_process');
const ctx=vm.createContext({Date,JSON,Number,String,Array,Object,Error,Math,Set});vm.runInContext(cp.execFileSync('git',['show','033d042:server/record.gs'],{encoding:'utf8'}),ctx);vm.runInContext(fs.readFileSync('server/pets-addon.gs','utf8'),ctx);
vm.runInContext(`
var tabs={'포인트 내역':[['id','date','kind','key','amount','reason','by'],['1',new Date(),'teacher','fixture',300,'','']], '워크북 기록':[['id','name','workbook','title','page','done','total','first','last','by','state']]};
function makeSheet(name){return {getLastRow:()=>tabs[name].length,setFrozenRows:()=>{},appendRow:r=>tabs[name].push(r),deleteRow:r=>tabs[name].splice(r-1,1),getRange:(r,c,n=1,w=1)=>({getValues:()=>tabs[name].slice(r-1,r-1+n).map(row=>Array.from({length:w},(_,j)=>row[c-1+j]??'')),setValues:rows=>{for(let i=0;i<rows.length;i++){tabs[name][r-1+i]=tabs[name][r-1+i]||[];rows[i].forEach((v,j)=>tabs[name][r-1+i][c-1+j]=v);}}})};}
SpreadsheetApp={getActive:()=>({getSheetByName:name=>tabs[name]?makeSheet(name):null,insertSheet:name=>{tabs[name]=[];return makeSheet(name);}})};
checkSid_=(sid,id)=>{if(sid!==id+'.test.sig')throw Error('인증');};student_=id=>[String(id),'모의 학생'];teacher_=auth=>{if(auth!=='teacher')throw Error('권한');return {email:'teacher@example.test'};};withLock_=fn=>fn();Utilities={formatDate:()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10)};
`,ctx);
const run=s=>vm.runInContext(s,ctx);function call(action,req){ctx.input=req;ctx.action=action;return run('petAction_(action)(input)');}
assert.equal(run("petAction_('studentLogin')"),null);assert.throws(()=>call('petGet',{studentId:'1'}));assert.equal(run('Object.keys(tabs).length'),2);
let out=call('petGet',{studentId:'1',sid:'1.test.sig'});assert.equal(out.points,300);assert.equal(run('Object.keys(tabs).length'),4);assert.equal(run("tabs['코드마루 펫'].length"),1);assert.equal(run("tabs['자격증 훈장'].length"),1);
const pet=JSON.parse(JSON.stringify(out.pet));pet.character='maru';pet.nickname='마루';out=call('petSave',{studentId:'1',sid:'1.test.sig',revision:0,pet});assert.equal(out.pet.revision,1);
out=call('petBuy',{studentId:'1',sid:'1.test.sig',itemId:'star-crown'});assert.equal(out.points,150);call('petBuy',{studentId:'1',sid:'1.test.sig',itemId:'star-crown'});assert.equal(run("tabs['포인트 내역'].length"),3);
call('petBadgeAward',{studentId:'1',auth:'teacher',badgeId:'ctaa2',date:'2026-01-01'});out=call('petGet',{studentId:'1',sid:'1.test.sig'});assert.equal(out.badges[0].id,'ctaa2');
run("tabs['코드마루 펫'].push(['2','{}',new Date()]);tabs['자격증 훈장'].push(['2','cos3','2026-01-01','teacher@example.test',new Date()]);ACTIONS_.studentDelete=req=>{teacher_(req.auth);return {deleted:{id:req.id,removed:{workbooks:0}}};};");
assert.throws(()=>call('studentDelete',{id:'1',auth:'student'}));call('studentDelete',{id:'1',auth:'teacher'});assert.equal(run("tabs['코드마루 펫'].length"),2);assert.equal(run("tabs['코드마루 펫'][1][0]"),'2');assert.equal(run("tabs['자격증 훈장'][1][0]"),'2');
console.log('PASS incremental addon: existing v41 sheet helpers; student auth before table creation; lazy headers; adoption/purchase/duplicate receipt; CTAA award; existing deletion wrapper and other student retained.');
