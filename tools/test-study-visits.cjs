const fs=require('fs'),http=require('http'),assert=require('assert');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
const server=http.createServer((req,res)=>{if(req.url==='/record.js'||req.url==='/inject.js'){res.setHeader('Content-Type','text/javascript');return res.end(fs.readFileSync(req.url.slice(1)));}if(req.url==='/record-config.json'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({apiUrl:'https://script.google.com/macros/s/VISIT_FIXTURE/exec',clientId:'fixture'}));}if(req.url==='/app-test.html'){res.setHeader('Content-Type','text/html');return res.end('<!doctype html><title>App home</title><script src="/record.js"></script>');}if(req.url.startsWith('/v/')){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<!doctype html><title>테스트 수업</title><header class="chtop"></header><main>공부</main><script src="/inject.js"></script>');}res.end('{}');});
await new Promise(r=>server.listen(8835,r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{for(const role of ['student','teacher']){
const context=await browser.newContext();await context.addInitScript(role=>{window.testNow=Date.parse('2026-12-01T14:59:00Z');Date.now=()=>window.testNow;window.studyCalls=[];window.failVisit=false;
window.CHRecord={base:'/',config:async()=>({on:true}),device:()=>({}),student:()=>({id:'fixture',name:'테스트'}),session:()=>({role}),sessionOk:()=>true,auth:()=>null,api:async(action,body)=>{if(action==='visit'){window.studyCalls.push(body);if(window.failVisit){window.failVisit=false;throw Error('offline');}}return {state:{},updatedAt:0};}};},role);
const p=await context.newPage();await p.goto('http://localhost:8835/v/python/test/');await p.waitForSelector('#ch-student');
if(role==='teacher'){assert.equal(await p.evaluate(()=>studyCalls.length),0);}else{
await p.waitForFunction(()=>studyCalls.length===1);assert.equal(await p.evaluate(()=>studyCalls[0].page),'python/test/');
await p.evaluate(()=>{for(let n=0;n<10;n++)document.dispatchEvent(new Event('pointerdown'));});assert.equal(await p.evaluate(()=>studyCalls.length),1);
await p.evaluate(()=>{testNow+=120000;document.dispatchEvent(new Event('keydown'));});await p.waitForFunction(()=>studyCalls.length===2);
await p.evaluate(()=>{testNow+=86400000;failVisit=true;document.dispatchEvent(new Event('pointerdown'));});await p.waitForFunction(()=>studyCalls.length===3);await p.evaluate(()=>document.dispatchEvent(new Event('keydown')));await p.waitForFunction(()=>studyCalls.length===4);
}await context.close();}
for(const role of ['student','teacher']){
const context=await browser.newContext();let calls=[];
await context.addInitScript(role=>{window.testNow=Date.parse('2026-12-01T14:59:00Z');Date.now=()=>window.testNow;sessionStorage.setItem('codingharu-session',JSON.stringify({role,sid:'fixture'}));localStorage.setItem('codingharu-student',JSON.stringify({id:'fixture',name:'학생'}));},role);
await context.route('https://script.google.com/macros/s/VISIT_FIXTURE/exec',async r=>{calls.push(r.request().postDataJSON());await r.fulfill({json:{ok:true}});});
const p=await context.newPage();await p.goto('http://localhost:8835/app-test.html');await p.waitForTimeout(150);
if(role==='student'){assert.equal(calls.length,1);assert.equal(calls[0].page,'app');await p.evaluate(()=>{testNow+=120000;document.dispatchEvent(new Event('keydown'));});await p.waitForTimeout(100);assert.equal(calls.length,2);await p.reload();await p.waitForTimeout(100);assert.equal(calls.length,3); // fixture init resets clock to prior day
await p.reload();await p.waitForTimeout(100);assert.equal(calls.length,3);
}else assert.equal(calls.length,0);
await context.close();}
console.log('PASS: app home opens and lesson visits, daily dedup, Korea midnight rollover, retry after failure, teacher views excluded.');
}finally{await browser.close();await new Promise(r=>server.close(r));}})().catch(e=>{console.error(e);process.exitCode=1;});
