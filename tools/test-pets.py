"""Anonymous/local fake students, actual server pet actions, no live writes."""
import functools,http.server,json,subprocess,threading,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT.parent/'pet-preview';OUT.mkdir(exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
 def log_message(self,*args):pass
 def do_GET(self):
  if self.path.split('?')[0]=='/record-config.json':
   self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{"apiUrl":"https://script.google.com/macros/s/pet-fixture/exec","clientId":"fixture"}');return
  if self.path.split('?')[0]=='/pet-badges-admin-test.html':
   self.send_response(200);self.send_header('Content-Type','text/html;charset=utf-8');self.end_headers();self.wfile.write('''<!doctype html><html lang="ko"><meta charset="utf-8"><script defer src="record.js"></script><script defer src="pet-badges-admin.js"></script><div id="badges"></div><script>addEventListener('DOMContentLoaded',()=>CHPetBadges.mount(document.getElementById('badges'),{id:'1',name:'모의 학생'},(action,args)=>CHRecord.api(action,Object.assign({auth:'test-teacher'},args))))</script></html>'''.encode());return
  if self.path.split('?')[0]=='/pet-lesson-test.html':
   self.send_response(200);self.send_header('Content-Type','text/html');self.end_headers();self.wfile.write(b'<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>Pet header fixture</title><script defer src="record.js"></script><script defer src="inject.js"></script></head><body><header class="top"><b>Lesson</b></header><main><h1>Lesson fixture</h1><p data-lessons hidden></p></main></body></html>');return
  super().do_GET()
def session(context,id='1'):
 context.add_init_script("localStorage.setItem('codingharu-student',JSON.stringify({id:'"+id+"',name:'모의 학생'}));sessionStorage.setItem('codingharu-session',JSON.stringify({role:'student',sid:'"+id+".test.sig'}));")
def main():
 fixture=subprocess.Popen(['node','tools/pet-test-server.cjs'],cwd=ROOT,stdout=subprocess.PIPE,text=True);port=int(fixture.stdout.readline());api=f'http://127.0.0.1:{port}'
 server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)));threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
 try:
  with sync_playwright() as p:
   b=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox']);errors=[]
   def route(r):
    data=r.request.post_data.encode();req=urllib.request.Request(api,data=data,headers={'Content-Type':'application/json'});r.fulfill(status=200,content_type='application/json',body=urllib.request.urlopen(req).read())
   context=b.new_context(service_workers='block',reduced_motion='reduce');context.route('https://script.google.com/macros/s/pet-fixture/exec',route);session(context);page=context.new_page();page.on('pageerror',lambda e:errors.append(str(e)))
   page.goto(base+'/pets.html');page.wait_for_selector('#petApp:not([hidden])');assert page.locator('.pet-char').count()==6;assert page.locator('.pet-badge').count()==7
   page.locator('[data-character="nuri"]').click();page.locator('#petNickname').fill('민트 단짝');page.locator('#petSave').click();page.wait_for_function('document.getElementById("petStatus").textContent.startsWith("저장했어요")')
   page.locator('[data-item="star-crown"]').click();assert page.locator('#petPurchase').evaluate('(d)=>d.open');assert '450' in page.locator('#petPurchaseBalance').inner_text();page.locator('#petPurchaseConfirm').click();page.wait_for_function('!document.getElementById("petPurchase").open');assert page.locator('#petBalance').inner_text()=='450 P'
   page.locator('[data-item="star-crown"]').click();page.locator('[data-slot="outfit"]').click();page.locator('[data-item="mint-scarf"]').click();page.locator('#petSave').click();page.wait_for_function('document.getElementById("petUnsaved").textContent==="저장된 모습이에요"')
   for width in [375,800,1280]:
    page.set_viewport_size({'width':width,'height':1000});page.reload();page.wait_for_selector('#petApp:not([hidden])');assert page.locator('#petNickname').input_value()=='민트 단짝';assert page.locator('[data-character="nuri"]').get_attribute('aria-pressed')=='true';assert page.locator('.pet-wear-head').count()==1;assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
    page.screenshot(path=str(OUT/f'wardrobe-{width}.png'),full_page=True)
   # All six designs render their original transparent body and the same owned crown/scarf.
   page.set_viewport_size({'width':1280,'height':1000})
   for c in ['maru','nuri','tori','lumi','coco','mongi']:
    page.locator('[data-character="'+c+'"]').click();page.locator('#petPreview').screenshot(path=str(OUT/f'character-{c}.png'))
   page.locator('#petReset').click()
   # Independent browser (new device) loads exactly the same saved state.
   second=b.new_context(service_workers='block');second.route('https://script.google.com/macros/s/pet-fixture/exec',route);session(second);two=second.new_page();two.goto(base+'/pets.html');two.wait_for_selector('#petApp:not([hidden])');assert two.locator('#petNickname').input_value()=='민트 단짝'
   # Revision conflict preserves draft and displays a reload instruction.
   two.locator('#petNickname').fill('다른 기기');two.locator('#petSave').click();two.wait_for_function('document.getElementById("petUnsaved").textContent==="저장된 모습이에요"');page.locator('#petNickname').fill('남아 있는 미리보기');page.locator('#petSave').click();page.wait_for_function('document.getElementById("petStatus").textContent.includes("다른 화면")');assert page.locator('#petNickname').input_value()=='남아 있는 미리보기';page.locator('#petReset').click();page.locator('#petRefresh').click();page.wait_for_function('document.getElementById("petNickname").value==="다른 기기"')
   # Failure does not change balance/ownership. Successful retry uses the same durable item receipt.
   page.locator('[data-item="explorer-cap"]').click();context.route('https://script.google.com/macros/s/pet-fixture/exec',lambda r:r.abort() if json.loads(r.request.post_data)['action']=='petBuy' else route(r));page.locator('#petPurchaseConfirm').click();page.wait_for_function('document.getElementById("petPurchaseError").textContent.includes("중복 차감")');assert page.locator('#petBalance').inner_text()=='450 P';context.unroute('https://script.google.com/macros/s/pet-fixture/exec');context.route('https://script.google.com/macros/s/pet-fixture/exec',route);page.locator('#petPurchaseConfirm').click();page.wait_for_function('!document.getElementById("petPurchase").open');assert page.locator('#petBalance').inner_text()=='250 P'
   # Actual injected student header loads a companion; hide persists on next visit.
   page.goto(base+'/pet-lesson-test.html');page.wait_for_selector('.pet-companion-open');page.locator('.pet-companion-open').click();page.get_by_role('button',name='응원 받기',exact=True).click();assert page.locator('.pet-mini-dialog .pet-action-pose').count()==1;page.get_by_role('button',name='수업 화면에서 숨기기',exact=True).click();page.wait_for_function('!document.querySelector(".pet-mini-dialog").open');assert page.locator('.pet-companion-open').count()==0;page.reload();page.wait_for_selector('.pet-companion a');assert page.locator('.pet-companion-open').count()==0
   # Actual teacher confirmation UI fills all seven independent qualification slots.
   teacher=b.new_context(service_workers='block');teacher.route('https://script.google.com/macros/s/pet-fixture/exec',route);tp=teacher.new_page();tp.on('dialog',lambda d:d.accept());tp.goto(base+'/pet-badges-admin-test.html');tp.get_by_role('button',name='취득 확인 · 훈장 등록',exact=True).wait_for()
   for i,badge in enumerate(['ctaa1','cospro2','cos1','cos2','cos3','cospro3','ctaa2']):
    tp.get_by_label('취득 자격증').select_option(badge);tp.get_by_role('button',name='취득 확인 · 훈장 등록',exact=True).click();tp.wait_for_function('(n)=>document.querySelector("#badges .ad-note").textContent.includes("취득 확인된 "+n+" / 7")',arg=i+1)
   page.goto(base+'/pets.html');page.wait_for_selector('#petApp:not([hidden])');assert page.locator('#petBadgeCount').inner_text().endswith('7 / 7');assert page.locator('.pet-badge:enabled').count()==7;page.locator('[data-badge="ctaa1"]').click();page.locator('#petSave').click();page.wait_for_function('document.getElementById("petUnsaved").textContent==="저장된 모습이에요"');assert page.locator('#petPreview .pet-worn-medal').count()==1;page.screenshot(path=str(OUT/'seven-medals.png'),full_page=True)
   # Another student cannot see the first student's pet or bought items.
   other=b.new_context(service_workers='block');other.route('https://script.google.com/macros/s/pet-fixture/exec',route);session(other,'2');op=other.new_page();op.goto(base+'/pets.html');op.wait_for_selector('#petApp:not([hidden])');assert op.locator('#petBalance').inner_text()=='0 P';assert op.locator('#petSave').inner_text()=='이 친구와 함께하기';assert op.locator('[data-item="star-crown"] small').inner_text()=='150 P · 상점'
   # Signed-out students get a login entry; successful login returns to pets without lesson password.
   anon=b.new_context(service_workers='block');anon.route('https://script.google.com/macros/s/pet-fixture/exec',route);ap=anon.new_page();ap.goto(base+'/pets.html');assert ap.locator('#petGate').is_visible();ap.get_by_role('link',name='학생 로그인하기 →').click();ap.locator('#lName').fill('모의 학생');ap.locator('#lPin').fill('1234');ap.locator('#lGo').click();ap.wait_for_url('**/pets.html');ap.wait_for_selector('#petApp:not([hidden])')
   # Before the new server is deployed, only free wardrobe uses existing account save/load.
   def compat_route(r):
    data=json.loads(r.request.post_data);data['compat']=True;req=urllib.request.Request(api,data=json.dumps(data).encode(),headers={'Content-Type':'application/json'});r.fulfill(status=200,content_type='application/json',body=urllib.request.urlopen(req).read())
   compat=b.new_context(service_workers='block');compat.route('https://script.google.com/macros/s/pet-fixture/exec',compat_route);session(compat,'2');cp=compat.new_page();cp.goto(base+'/pets.html');cp.wait_for_selector('#petApp:not([hidden])');assert cp.locator('[data-item="star-crown"]').is_disabled();cp.locator('[data-character="coco"]').click();cp.locator('[data-item="leaf-pin"]').click();cp.locator('#petSave').click();cp.wait_for_function('document.getElementById("petUnsaved").textContent==="저장된 모습이에요"');cp.reload();cp.wait_for_selector('#petApp:not([hidden])');assert cp.locator('[data-character="coco"]').get_attribute('aria-pressed')=='true';assert cp.locator('[data-item="leaf-pin"]').get_attribute('aria-pressed')=='true'
   # Upgrade reads the legacy pet without losing its nickname or free outfit.
   op.reload();op.wait_for_selector('#petApp:not([hidden])');assert op.locator('[data-character="coco"]').get_attribute('aria-pressed')=='true'
   page.goto(base+'/pet-lesson-test.html');page.wait_for_selector('.pet-companion a')
   # Stale local account selection immediately removes the old companion.
   page.evaluate("localStorage.setItem('codingharu-student',JSON.stringify({id:'2',name:'다른 학생'}));dispatchEvent(new StorageEvent('storage',{key:'codingharu-student'}))");assert page.locator('.pet-companion').count()==0
   assert not errors,errors;b.close()
  print('PASS pets browser: 375/800/1280; 6 designs; adoption/alias; purchase confirmation/ownership/equip; cross-device reload/conflict; network retry; header companion/cheer/hide; student separation; login return without lesson key; seven teacher medals/wearing; free wardrobe compatibility and safe upgrade.')
 finally:fixture.terminate();server.shutdown();server.server_close()
if __name__=='__main__':main()
