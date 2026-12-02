const fs=require('fs'),path=require('path'),http=require('http'),assert=require('assert'),cp=require('child_process'),os=require('os');
const {chromium}=require('C:/Users/egiby/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),api='https://script.google.com/macros/s/MONTHLY_FIXTURE/exec';
(async()=>{
const server=http.createServer((req,res)=>{try{const f=path.join(root,new URL(req.url,'http://local').pathname);res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json'}[path.extname(f)]||'application/octet-stream'));res.end(fs.readFileSync(f));}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(8836,r));const browser=await chromium.launch({channel:'chrome',headless:true});
try{
const context=await browser.newContext({acceptDownloads:true}),requests=[],saved={},profiles={};let failSecond=false;
const students=[{id:'1',name:'학생가',grade:'초2',status:'승인',points:999,group:''},{id:'2',name:'학생나',grade:'초1',status:'승인',points:999,group:''}];
await context.addInitScript(()=>{sessionStorage.setItem('codingharu-session',JSON.stringify({role:'teacher'}));sessionStorage.setItem('codingharu-auth',JSON.stringify('fixture-teacher'));window.drawn=[];const draw=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(t,...a){window.drawn.push(String(t));return draw.call(this,t,...a);};});
await context.route('**/record-config.json',r=>r.fulfill({json:{apiUrl:api,clientId:'fixture'}}));
await context.route(api,async r=>{const q=r.request().postDataJSON();requests.push(q);assert.equal(q.auth,'fixture-teacher');let data={};
if(q.action==='admin')data={students,workbooks:[],visits:[],pointHistory:[],typing:{},pointRates:{},pointDefaults:{},now:Date.parse('2026-12-01T00:00:00Z')};
else if(q.action==='galleryList')data={items:[]};
else if(q.action==='monthStats')data={stats:{}};
else if(q.action==='reportProfilesSave'){q.profiles.forEach(p=>profiles[p.id]=p);data={saved:q.profiles.length};}
else if(q.action==='reportDraft'){const s=students.find(s=>s.id===q.studentId);data={student:{...s,points:200},month:q.month,studyDays:['2026-11-10'],profile:profiles[s.id]||{grade:s.id==='1'?'초2':'중3'},workbooks:[{studentId:s.id,workbook:'python-robot-v1',title:'로봇',done:2,total:12,unit:'차시',updatedAt:Date.parse(q.month+'-10T00:00:00Z')}],pointHistory:[],typing:[{lang:'ko',speed:145,accuracy:93,best:true}],report:saved[s.id]||{plan:'기존 계획',comment:'기존 '+s.name+' 의견',diagnosis:'',photos:[]}};}
else if(q.action==='reportSave'){assert.equal(q.month,'2026-11');assert.equal(q.email,false);assert.equal(q.refresh,false);if(failSecond&&q.studentId==='2')return r.fulfill({json:{ok:false,error:'fixture-save-failed'}});saved[q.studentId]={...saved[q.studentId],...q,photos:q.photos||saved[q.studentId]?.photos||[]};data={link:'https://example.test/parent'};}
else throw Error('unexpected action '+q.action);
await r.fulfill({json:{ok:true,...data}});});
const p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));await p.goto('http://localhost:8836/admin.html#monthly');await p.getByRole('checkbox',{name:'학생가',exact:true}).waitFor();
assert.deepEqual(await p.locator('.ad-checks h4').allTextContents(),['초1','초2']);assert.deepEqual(await p.locator('.ad-checks label').allTextContents(),['학생나','학생가']);assert.equal(requests.filter(q=>q.action==='reportDraft').length,0,'initial grades arrive with roster, without generating reports');
await p.reload();await p.getByRole('checkbox',{name:'학생가',exact:true}).waitFor();assert.deepEqual(await p.locator('.ad-checks h4').allTextContents(),['초1','초2'],'fresh page restores server grades');
await p.getByRole('button',{name:'기록표 만들기',exact:true}).click();await p.getByRole('button',{name:'월간 리포트 저장·ZIP 다운로드'}).waitFor({state:'visible'});
assert.equal(await p.locator('.mr-sheet').count(),2);assert.equal(await p.getByRole('textbox',{name:'학생가 선생님이 전하는 성장 이야기',exact:true}).innerText(),'기존 학생가 의견');
await p.getByLabel('학생가 선생님이 전하는 성장 이야기',{exact:true}).fill('학생나는 수업을 잘 따라 오고 있습니다. 다음달 부터 센서활용등도 준비합니다.');
const firstSheet=p.locator('.mr-sheet').first();await firstSheet.getByRole('button',{name:'글 매끄럽게 다듬기',exact:true}).click();
assert((await p.getByLabel('학생가 의견 수정 미리보기').inputValue()).startsWith('학생가 학생은'));
assert((await p.getByLabel('학생가 의견 수정 미리보기').inputValue()).includes('다음 달부터'));
await firstSheet.getByRole('button',{name:'수정 내용 적용',exact:true}).click();await firstSheet.getByRole('button',{name:'되돌리기',exact:true}).click();
assert((await p.getByLabel('학생가 선생님이 전하는 성장 이야기',{exact:true}).innerText()).startsWith('학생나는'));
await p.getByLabel('학생나 학년',{exact:true}).fill('초1');await p.getByRole('button',{name:'학년순 정렬',exact:true}).click();assert((await p.locator('.mr-sheet').first().innerText()).includes('학생나'));
await p.getByLabel('학생나 학년',{exact:true}).fill('중3');await p.getByRole('button',{name:'학년순 정렬',exact:true}).click();assert((await p.locator('.mr-sheet').first().innerText()).includes('학생가'));
await p.getByRole('textbox',{name:'학생가 선생님이 전하는 성장 이야기',exact:true}).fill('학생가 검토 의견');await p.getByRole('textbox',{name:'학생나 선생님이 전하는 성장 이야기',exact:true}).fill('학생나 검토 의견');
await p.getByLabel('학생가 이번 달 수업 횟수',{exact:true}).fill('4');assert((await p.getByLabel('학생가 선생님이 전하는 성장 이야기',{exact:true}).innerText()).startsWith('이번 달에는 총 4회 수업에 참여했습니다.'));
await p.getByLabel('학생가 수업 관찰',{exact:true}).fill('설명을 차근차근 함');await p.getByRole('button',{name:'교사용 메모 초안 채우기',exact:true}).click();
assert((await p.getByLabel('학생가 학습 진단',{exact:true}).inputValue()).includes('짧은 활동'));assert((await p.getByLabel('학생나 학습 진단',{exact:true}).inputValue()).includes('응용 문제'));assert((await p.getByLabel('학생가 학습 진단',{exact:true}).inputValue()).includes('설명을 차근차근 함'));
const initialDiagnosis=await p.getByLabel('학생가 학습 진단',{exact:true}).inputValue(),otherDiagnosis=await p.getByLabel('학생나 학습 진단',{exact:true}).inputValue();
await p.locator('.mr-sheet').first().locator('summary').click();await p.locator('.mr-sheet').first().getByRole('button',{name:'학습 진단 초안 만들기',exact:true}).click();
assert.notEqual(await p.getByLabel('학생가 학습 진단',{exact:true}).inputValue(),initialDiagnosis);
assert.equal(await p.getByLabel('학생나 학습 진단',{exact:true}).inputValue(),otherDiagnosis);
assert.equal(requests.filter(q=>q.action==='reportSave').length,0,'regeneration stays a draft');
const png=await p.evaluate(()=>{const c=document.createElement('canvas');c.width=60;c.height=40;c.getContext('2d').fillRect(0,0,60,40);return c.toDataURL('image/png').split(',')[1];});
const drop=p.locator('.mr-sheet').first().locator('.report-drop');
await drop.evaluate((el,png)=>{const dt=new DataTransfer();for(let i=0;i<9;i++)dt.items.add(new File([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],'photo'+i+'.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));},png);await p.getByText('사진은 학생마다 8장까지 골라 주세요.',{exact:true}).waitFor();assert.equal(await p.locator('.report-thumbs img').count(),0);
await drop.evaluate((el,png)=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],'photo.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('dragover',{bubbles:true,cancelable:true,dataTransfer:dt}));},png);assert((await drop.getAttribute('class')).includes('drag-over'));
await drop.evaluate((el,png)=>{const dt=new DataTransfer();dt.items.add(new File([Uint8Array.from(atob(png),c=>c.charCodeAt(0))],'photo.png',{type:'image/png'}));el.dispatchEvent(new DragEvent('drop',{bubbles:true,cancelable:true,dataTransfer:dt}));},png);await p.getByText('사진 1장 준비됨',{exact:true}).waitFor();assert(!(await drop.getAttribute('class')).includes('drag-over'));assert.equal(await p.locator('.mr-sheet').nth(1).locator('.report-thumbs img').count(),0);
await p.getByRole('button',{name:'학년·목표 정보 저장',exact:true}).click();await p.getByText(/학생 학년·목표·수업 관찰 정보를 저장/).waitFor();assert.equal(requests.filter(q=>q.action==='reportSave').length,0);
const download=p.waitForEvent('download');await p.getByRole('button',{name:'월간 리포트 저장·ZIP 다운로드'}).click();const got=await download;assert.equal(got.suggestedFilename(),'코드마루_월간리포트_2026-11.zip');
const file=await got.path(),py=cp.spawnSync('python',['-c',"import zipfile,sys,json; z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None; print(json.dumps(z.namelist(),ensure_ascii=True)); assert all(z.read(n).startswith(bytes.fromhex('89504e470d0a1a0a')) for n in z.namelist() if n.endswith('.png'))",file],{encoding:'utf8'});assert.equal(py.status,0,py.stderr);assert.deepEqual(JSON.parse(py.stdout),['2026-11/학생가_11월.png','2026-11/학생나_11월.png','처리결과.txt']);
assert(saved['1'].comment.includes('학생가'));assert(saved['2'].comment.includes('학생나'));assert.equal(saved['1'].photos.length,1);assert.equal(saved['2'].photos.length,0);assert(!('diagnosis' in saved['1']));assert(!(await p.evaluate(()=>drawn)).includes('학습 진단'));assert((await p.evaluate(()=>drawn)).includes('선생님이 전하는 성장 이야기'));
const savedDiagnosis=saved['1'].diagnosis;await p.getByLabel('학생가 선생님이 전하는 성장 이야기',{exact:true}).fill('의견만 수정합니다.');await p.locator('.mr-sheet').first().getByRole('button',{name:'의견만 저장',exact:true}).click();await p.getByText('학생가 학생 의견을 저장했어요.',{exact:true}).waitFor();
const commentRequest=requests.filter(q=>q.action==='reportSave').at(-1);assert.equal(commentRequest.comment,'의견만 수정합니다.');assert(!('photos' in commentRequest));assert(!('diagnosis' in commentRequest));assert.equal(saved['1'].photos.length,1);assert.equal(saved['1'].diagnosis,savedDiagnosis);
await p.setViewportSize({width:390,height:844});assert(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1),JSON.stringify(await p.evaluate(()=>Array.from(document.querySelectorAll('body *')).filter(n=>n.getBoundingClientRect().right>innerWidth+1).slice(0,10).map(n=>({tag:n.tagName,cls:n.className,width:n.getBoundingClientRect().width})))));await p.locator('.mr-report-editor').first().screenshot({path:path.join(os.tmpdir(),'codemaru-monthly-editor.png')});await p.setViewportSize({width:1280,height:900});
// Failure is explicitly listed; successful students still receive a valid ZIP.
failSecond=true;const partialDownload=p.waitForEvent('download');await p.getByRole('button',{name:'월간 리포트 저장·ZIP 다운로드'}).click();await partialDownload;await p.getByText(/실패\(재시도 필요\)/).waitFor();assert((await p.locator('.ad-card.no-print').innerText()).includes('학생나: fixture-save-failed'));
await p.getByRole('checkbox',{name:'학생나',exact:true}).uncheck();assert(await p.getByRole('button',{name:'월간 리포트 저장·ZIP 다운로드'}).isDisabled());assert(await p.getByRole('button',{name:'인쇄 / PDF 저장',exact:true}).isDisabled());
assert.deepEqual(errors,[]);await context.close();console.log('PASS: real monthly UI, per-student context/notes/photos, saved-month read, reviewable diagnoses, no email, server-derived totals, valid UTF-8 PNG ZIP, partial failures disclosed, selection changes invalidate export.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});

