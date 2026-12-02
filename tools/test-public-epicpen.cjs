const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert'),crypto=require('crypto');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
const server=http.createServer((req,res)=>{try{let f=path.join(root,new URL(req.url,'http://local').pathname);if(fs.statSync(f).isDirectory())f=path.join(f,'index.html');res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(f)]||'application/octet-stream'));fs.createReadStream(f).pipe(res);}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(8828,r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{const p=await browser.newPage({serviceWorkers:"block"}),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.route('**/record-config.json',r=>r.fulfill({contentType:'application/json',body:'{}'}));
for(const width of [375,800,1280]){await p.setViewportSize({width,height:950});await p.goto('http://localhost:8828/#/works');await p.waitForFunction(()=>document.documentElement.dataset.page==='works');await p.getByRole('button',{name:'응용프로그램',exact:true}).click();assert(await p.locator('#publicGalleryList h3').filter({hasText:'에픽펜'}).isVisible());assert(await p.locator('#publicGalleryTitle').isVisible());assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));}
const event=p.waitForEvent('download');await p.locator('#publicGalleryList a[download]').click();const download=await event;assert.equal(download.suggestedFilename(),'EpicPen-Windows-x64.zip');assert.equal(crypto.createHash('sha256').update(fs.readFileSync(await download.path())).digest('hex'),crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'downloads/EpicPen-Windows-x64.zip'))).digest('hex'));
await p.route('**/record-config.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({apiUrl:'https://gallery.test/api'})}));
await p.route('https://gallery.test/api',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,items:Array.from({length:42},(_,i)=>({id:String(i),title:'작품 '+i,kind:i===0?'entry':i===1?'scratch':i===2?'app':'web',url:'https://example.com/'+i,file:i<2?{ext:i===0?'ent':'sb3'}:null}))})}));
await p.setViewportSize({width:1280,height:950});await p.reload();await p.waitForFunction(()=>document.querySelectorAll('#publicGalleryList .gallery-card').length===20);
assert.equal(await p.locator('#publicGalleryList .gallery-card').count(),20);
assert.equal(await p.locator('#publicGalleryList').evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length),4);
await p.getByRole('button',{name:'다음 작품',exact:true}).click();assert.equal(await p.locator('#publicGalleryList .gallery-card').count(),20);
await p.getByRole('button',{name:'다음 작품',exact:true}).click();assert.equal(await p.locator('#publicGalleryList .gallery-card').count(),3);
for(const label of ['엔트리','스크래치','앱','응용프로그램']){await p.getByRole('button',{name:label,exact:true}).click();assert.equal(await p.locator('#publicGalleryList .gallery-card').count(),1);}
await p.getByRole('button',{name:'파일작품',exact:true}).click();assert(await p.getByText('이 분류에 등록된 작품이 아직 없어요.').isVisible());
await p.goto('http://localhost:8828/#/courses');assert(await p.locator('#publicGalleryList').isHidden());assert.deepEqual(errors,[]);console.log('PASS: 20 cards / four columns / pagination / six categories / program ZIP hash / mobile widths / failed API fallback / route hiding.');
}finally{await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
