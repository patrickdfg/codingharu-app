const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
const root=path.resolve(__dirname,'..'),api='https://script.google.com/macros/s/PORTFOLIO_FIXTURE/exec';
const server=http.createServer((req,res)=>{const name=new URL(req.url,'http://localhost').pathname;const file=path.join(root,name==='/gdu'?'404.html':name);try{res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html; charset=utf-8');res.end(fs.readFileSync(file));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(8834,r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{
for(const mode of ['teacher','public','expired']){
 const context=await browser.newContext();let requests=[];
 await context.route('https://api.github.com/**',r=>r.fulfill({json:{has_pages:false}}));
 await context.route('**/record-config.json',r=>r.fulfill({json:{apiUrl:api}}));
 await context.route(api,async r=>{const body=r.request().postDataJSON();requests.push(body);assert.equal(body.slug,'gdu');assert.equal(body.auth,'fixture-teacher');assert(!body.pin);await r.fulfill({json:{ok:true,student:{name:'테스트 학생'},points:200,days:[],lessons:[],progress:[],works:[]}});});
 if(mode==='teacher')await context.addInitScript(()=>{sessionStorage.setItem('codingharu-session',JSON.stringify({role:'teacher'}));sessionStorage.setItem('codingharu-auth',JSON.stringify('fixture-teacher'));});
 const p=await context.newPage();await p.goto('http://localhost:8834/gdu'+(mode==='public'?'':'?teacher=1'));
 if(mode==='teacher'){await p.getByRole('heading',{name:'테스트 학생의 코딩 포트폴리오'}).waitFor();assert.equal(requests.length,1);assert(!p.url().includes('fixture-teacher'));await p.getByRole('button',{name:'관리자로 돌아가기'}).click();assert(p.url().endsWith('/admin.html#members'));}
 else{await p.getByLabel('학생 번호 4자리').waitFor();assert.equal(requests.length,0);if(mode==='expired')await p.getByRole('status').filter({hasText:'관리자 로그인이 만료'}).waitFor();}
 await context.close();
}
console.log('PASS: authenticated teacher opens without PIN; public and expired sessions remain locked; no credentials in URL.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
