"""Anonymous browser checks: public about corner, 48 illustrations, six stories,
choice state, deep links, focus/Escape, offline assets, protected lessons, and
the existing private character reference. Never uses a real account or record.
"""
import functools, http.server, json, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1];OUT=ROOT.parent/'friends-site-preview';OUT.mkdir(exist_ok=True)
class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*args):pass
    def do_GET(self):
        if self.path.split('?')[0]=='/record-config.json':
            self.send_response(200);self.send_header('Content-Type','application/json');self.end_headers();self.wfile.write(b'{}');return
        super().do_GET()

def main():
    cast=json.loads((ROOT/'characters/cast.json').read_text())['characters']
    episodes=json.loads((ROOT/'characters/episodes.json').read_text())['episodes']
    assert len(cast)==6 and len(episodes)==6
    ids={c['id'] for c in cast}
    for ep in episodes:
        assert len(ep['scenes'])==6 and ep['lead'] in ids
        for s in ep['scenes']:
            assert s['narration'] and s['lines'] and 0<=s['pose']<8
            assert all(speaker in ids for speaker,_ in s['lines'])
    server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Handler,directory=str(ROOT)))
    threading.Thread(target=server.serve_forever,daemon=True).start();base=f'http://127.0.0.1:{server.server_port}'
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        context=browser.new_context();page=context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
        for width in [375,800,1280]:
            page.set_viewport_size({'width':width,'height':950})
            page.goto(base+'/#/about')
            if page.locator('.nav-toggle').is_visible():page.locator('.nav-toggle').click()
            page.locator('.nav-group[data-category="academy"] summary').click()
            page.locator('.home-nav a[href="#/about/friends"]').click()
            page.wait_for_selector('.friends-person-card')
            assert page.locator('.friends-person-card').count()==6
            assert page.locator('.friends-episode-card').count()==6
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+1'),width
            page.evaluate('document.getElementById("codemaruFriends").scrollIntoView({block:"start"})')
            page.wait_for_function('document.querySelector(".friends-world img").complete&&document.querySelector(".friends-world img").naturalWidth>0')
            page.screenshot(path=str(OUT/f'public-about-{width}.png'))
            for i,char in enumerate(cast):
                opener=page.locator('.friends-person-card').nth(i);opener.click()
                assert page.locator('#friendsDialog').evaluate('(d)=>d.open')
                assert page.locator('.friends-profile-row').count()==8
                poses=page.locator('.friends-profile-row .friends-pose')
                assert len(set(poses.evaluate_all('(es)=>es.map(e=>e.style.backgroundPosition)')))==8
                assert page.locator('#friendsDialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1'),(width,char['id'])
                assert page.locator('.friends-profile-row').evaluate_all('(es)=>es.every(e=>{const a=e.children[0].getBoundingClientRect(),b=e.children[1].getBoundingClientRect();return a.right<=b.left+1||a.bottom<=b.top+1})'),(width,char['id'],'image/text overlap')
                if i==0:page.screenshot(path=str(OUT/f'public-profile-{width}.png'))
                page.keyboard.press('Escape');assert not page.locator('#friendsDialog').evaluate('(d)=>d.open')
                assert opener.evaluate('(b)=>b===document.activeElement')
            for index,ep in enumerate(episodes):
                page.locator('.friends-episode-card').nth(index).click()
                assert page.locator('[data-friends-title]').inner_text()==ep['title']
                assert page.get_by_role('button',name='← 이전 장',exact=True).is_disabled()
                for scene,s in enumerate(ep['scenes']):
                    assert page.locator('[data-friends-content]').get_attribute('data-scene')==str(scene)
                    assert page.locator('.friends-scene-caption h3').inner_text()==s['title']
                    assert page.locator('#friendsDialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1'),(width,ep['id'],scene)
                    if 'choice' in s:
                        buttons=page.locator('.friends-choice-button');buttons.nth(0).click();first=page.locator('.friends-reply').inner_text();buttons.nth(1).click();assert first!=page.locator('.friends-reply').inner_text()
                    if scene<5:page.get_by_role('button',name='다음 장 →',exact=True).click()
                assert page.locator('.friends-ending').inner_text()==ep['scenes'][-1]['ending']
                if index==0:page.screenshot(path=str(OUT/f'public-episode-{width}.png'))
                page.get_by_role('button',name='← 이전 장',exact=True).click();page.get_by_role('button',name='← 이전 장',exact=True).click();page.get_by_role('button',name='← 이전 장',exact=True).click()
                assert page.locator('.friends-choice-button').nth(1).get_attribute('aria-pressed')=='true'
                page.keyboard.press('Escape')
            page.evaluate('location.hash="/courses"');page.wait_for_function('document.documentElement.dataset.page==="courses"');assert not page.locator('#codemaruFriends').is_visible()
            if not page.locator('.nav-login').is_visible():page.locator('.nav-toggle').click()
            page.locator('.nav-login').click();assert page.locator('#authDialog').evaluate('(d)=>d.open');page.keyboard.press('Escape')
        # A shared episode link opens directly and remains usable after reload.
        page.goto(base+'/#/about/friends/ep/three-winds');page.wait_for_selector('#friendsDialog[open]');assert '바람 셋' in page.locator('[data-friends-title]').inner_text()
        page.reload();page.wait_for_selector('#friendsDialog[open]')
        page.evaluate('location.hash="/courses"');page.wait_for_function('!document.getElementById("friendsDialog").open&&!document.body.classList.contains("friends-reading")')
        # All brand assets are in the shell cache; public stories work offline.
        page.wait_for_function('navigator.serviceWorker.controller!==null')
        awaitable='caches.open("codingharu-shell-21").then(c=>c.match(new URL("characters/poses/maru.webp",location.href).href)).then(Boolean)'
        page.wait_for_function('async()=>'+awaitable)
        assert page.evaluate('fetch("v/entry/race/").then(r=>r.status)')==401
        context.set_offline(True);page.goto(base+'/#/about/friends/ep/three-shortcuts');page.reload();page.wait_for_selector('#friendsDialog[open]');assert page.locator('.friends-scene-caption h3').inner_text()=='지도는 있는데 길은 없다?'
        context.set_offline(False);context.close()
        # Failed fiction-data fetch gives a working retry; no blank page or login wall.
        failure=browser.new_context(service_workers='block');p=failure.new_page();p.route('**/characters/poses.json',lambda r:r.fulfill(status=503,body='unavailable'))
        p.goto(base+'/#/about/friends');p.get_by_role('button',name='다시 만나기',exact=True).wait_for();p.unroute('**/characters/poses.json');p.get_by_role('button',name='다시 만나기',exact=True).click();p.wait_for_selector('.friends-person-card');assert p.locator('.friends-person-card').count()==6
        failure.close();assert not errors,errors;browser.close()
    server.shutdown();server.server_close()
    print('PASS public friends: 375/800/1280; 6 profiles/48 poses; 6 episodes/36 scenes/choices/previous-next; Escape/focus; about-only route; deep-link reload; public offline assets; protected lessons stay 401; error retry; no page errors.')

if __name__=='__main__':main()
