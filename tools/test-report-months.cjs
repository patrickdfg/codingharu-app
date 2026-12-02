const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),api='https://script.google.com/macros/s/REPORT_FIXTURE/exec',delay=ms=>new Promise(r=>setTimeout(r,ms));
const monthData=(m,id='1',photos=[])=>({month:m,availableMonths:['2026-11','2026-12'],student:{id,name:id==='1'?'첫 학생':'둘째 학생',group:'테스트',points:m==='2026-12'?550:200},workbooks:[{studentId:id,workbook:'done:entry/race/',title:'선택한 달 수업',done:1,total:1,updatedAt:Date.parse(m+'-03T00:00:00Z')}],pointHistory:[{studentId:id,at:Date.parse(m+'-03T00:00:00Z'),amount:m==='2026-12'?350:200}],typing:[{lang:'ko',speed:145,accuracy:93,best:true}],report:{plan:'계획',comment:'해당 달 한마디',photos}});
(async()=>{
const server=http.createServer((req,res)=>{try{let f=path.join(root,new URL(req.url,'http://local').pathname);if(req.url==='/report-test'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><html lang="ko"><head><meta charset="utf-8"></head><body><div id="mount"></div><script src="report.js"></script><script>CHReport.mount(document.getElementById("mount"),{now:Date.parse("2026-12-01T00:00:00Z"),workbooks:[],pointHistory:[]},[{id:"1",name:"첫 학생",points:0},{id:"2",name:"둘째 학생",points:0}],m=>window.lastNotice=m);</script></body></html>');}if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(f)]||'application/octet-stream'));fs.createReadStream(f).pipe(res);}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(8833,r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const context=await browser.newContext({timezoneId:'America/Los_Angeles'});await context.addInitScript(api=>{
 Date.now=()=>1796083200000;window.drawnTexts=[];window.requests=[];
 const old=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...args){window.drawnTexts.push(String(text));return old.call(this,text,...args);};
 const toBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(cb,...args){return toBlob.call(this,blob=>{window.blobReady=true;cb(blob);},...args);};
 window.CHRecord={auth:()=>({t:'fixture'}),api:(action,body)=>fetch(api,{method:'POST',body:JSON.stringify({action,...body})}).then(r=>r.json()).then(r=>{if(!r.ok)throw Error(r.error);return r;})};
 Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>window.copiedText=text}});navigator.canShare=()=>true;navigator.share=async data=>{window.sharedPayload={name:data.files[0].name,text:data.text,title:data.title};};
},api);
let scenario='race',calls=[],saved={};
await context.route('**/record-config.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({apiUrl:api,clientId:'fixture'})}));
await context.route(api,async route=>{const q=JSON.parse(route.request().postData());calls.push(q);let d;
 if(q.action==='reportSave'){saved[q.studentId+'|'+q.month]=q;if(q.studentId==='1')await delay(300);d={link:'http://localhost:8833/parent.html?s='+q.studentId+'&t='+'a'.repeat(32)+'&m='+q.month};}
 else if(q.action==='parentReport'){
  const m=q.m||(scenario==='missing'?'2026-11':'2026-12');
  if(scenario==='race'&&m==='2026-12')await delay(300);
  if(scenario==='stale-error'&&m==='2026-12'){await delay(300);return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:false,error:'이전 요청 오류'})});}
  d=scenario==='missing'&&m!=='2026-11'?{unavailable:true,availableMonths:['2026-11']}:monthData(m,q.s||'1',scenario==='photo'&&m==='2026-12'?['http://localhost:8833/slow-photo.png']:[]);
  if(scenario==='missing'&&m==='2026-11')d.availableMonths=['2026-11'];
 }else d={};return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,...d})});});
await context.route('**/slow-photo.png',async r=>{await delay(350);await r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aC38AAAAASUVORK5CYII=','base64')});});
const p=await context.newPage({viewport:{width:800,height:1000}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
const url='http://localhost:8833/parent.html?s=1&t='+'a'.repeat(32);
for(const mode of ['race','photo','stale-error']){scenario=mode;await p.goto(url+'&m=2026-11');await p.waitForSelector('#out>img');assert(await p.locator('#prev').isDisabled());
 const photoRequest=mode==='photo'?p.waitForRequest('**/slow-photo.png'):null;
 await p.locator('#next').click();if(photoRequest)await photoRequest;await p.locator('#prev').click();await p.waitForTimeout(550);
 assert.equal(await p.locator('#out>img').count(),1);assert((await p.locator('#out>img').getAttribute('alt')).includes('11월'));assert.equal(await p.locator('#label').inputValue(),'2026-11');assert.equal(new URL(p.url()).searchParams.get('m'),'2026-11');assert(await p.locator('#msg').isHidden());}
scenario='photo';await p.goto(url+'&m=2026-12');await p.waitForSelector('#out>img');assert.equal(await p.locator('#out img').count(),1);assert.equal(await p.locator('#out .photo').count(),0);
scenario='missing';await p.goto(url+'&m=2026-12');await p.waitForFunction(()=>document.querySelector('#msg').textContent.includes('아직 작성'));assert.equal(await p.locator('#out>img').count(),0);assert.deepEqual(await p.locator('#label option:not(:disabled)').evaluateAll(xs=>xs.map(x=>x.value)),['2026-11']);assert(await p.locator('#next').isDisabled());
await p.goto(url);await p.waitForSelector('#out>img');assert.equal(await p.locator('#label').inputValue(),'2026-11');assert(await p.locator('#prev').isDisabled());assert(await p.locator('#next').isDisabled());
assert.equal(await p.evaluate(()=>CHReport.monthOf(Date.parse('2026-11-30T15:00:00Z'))),'2026-12');assert.equal(await p.evaluate(()=>CHReport.monthOf(Date.parse('2026-11-30T14:59:59Z'))),'2026-11');
scenario='admin';await p.goto('http://localhost:8833/report-test');const who=p.getByLabel('학생 선택',{exact:true}),month=p.getByLabel('리포트 달',{exact:true}),comment=p.getByLabel('선생님이 전하는 성장 이야기',{exact:true}),make=p.getByRole('button',{name:'리포트 만들기',exact:true});
await who.selectOption('1');await month.fill('2026-11');await comment.fill('첫 학생 11월');await make.click();await p.waitForFunction(()=>document.querySelector('button[type=submit]').disabled);
await who.selectOption('2');await month.fill('2026-12');await comment.fill('둘째 학생 12월');await make.click();await p.waitForSelector('.report-out>img');await p.waitForTimeout(400);assert.equal(await p.locator('.report-out>img').count(),1);assert((await p.locator('.report-out>img').getAttribute('alt')).includes('둘째 학생 학생 2026년 12월'));assert(await p.evaluate(()=>drawnTexts.includes('+350')));assert(await p.evaluate(()=>drawnTexts.some(t=>t.includes('145타/분')&&t.includes('93%'))));assert.equal(saved['1|2026-11'].comment,'첫 학생 11월');assert.equal(saved['2|2026-12'].comment,'둘째 학생 12월');
await p.waitForFunction(()=>window.blobReady);await p.getByRole('button',{name:'카톡으로 보내기 (그림 + 안내글)',exact:true}).click();await p.waitForFunction(()=>window.sharedPayload);const shared=await p.evaluate(()=>sharedPayload);assert(shared.name.includes('둘째 학생_2026-12.png'));assert(shared.text.includes('2026년 12월'));assert(shared.text.includes('m=2026-12'));assert(shared.text.includes('+350'));assert.equal(await month.getAttribute('min'),'2026-11');
await month.fill('2026-10');await comment.fill('금지된 달');const before=calls.filter(x=>x.action==='reportSave').length;await p.locator('form').evaluate(f=>f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true})));await p.waitForTimeout(50);assert.equal(calls.filter(x=>x.action==='reportSave').length,before);
await month.fill('2026-12');await comment.fill('사진 드롭 확인');
await p.locator('.report-drop').evaluate(el=>{const cv=document.createElement('canvas');cv.width=20;cv.height=20;const binary=atob(cv.toDataURL('image/png').split(',')[1]),dt=new DataTransfer();for(let i=0;i<9;i++)dt.items.add(new File([Uint8Array.from(binary,c=>c.charCodeAt(0))],'photo'+i+'.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));});await p.waitForFunction(()=>document.querySelectorAll('.report-thumbs img').length===8);await p.getByRole('button',{name:'사진 1 빼기',exact:true}).click();assert.equal(await p.locator('.report-thumbs img').count(),7);await make.click();await p.waitForSelector('.report-out>img');assert.equal(saved['2|2026-12'].photos.length,7);assert(saved['2|2026-12'].photos.every(s=>s.startsWith('data:image/jpeg;base64,')));
assert.deepEqual(errors,[]);await context.close();console.log('PASS: report month isolation, share payload, photo drag/drop, eight-photo limit, removal, JPEG save, no real messages sent.');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
