import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
VIEW = (int(os.environ.get('VW', '640')), int(os.environ.get('VH', '360')))
MAX_REAL = float(os.environ.get('MAX_REAL', '180'))
def dbg(page): return page.evaluate('() => window.__ER.debug()')
srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, *VIEW)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(400)
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 1)")
    page.wait_for_function("() => window.__ER.debug().village.nearest === 'dock'", timeout=20000)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
    page.wait_for_timeout(150)
    page.click('#btn-interact'); page.wait_for_timeout(250)
    page.click('[data-act="dock-mode"][data-id="solo"]'); page.wait_for_timeout(200)
    print('solo dock:', dbg(page)['dock'])
    page.click('#btn-launch')
    page.wait_for_function("() => window.__ER.raid", timeout=10000)
    page.wait_for_function("() => window.__ER.debug().raid.state === 'fighting'", timeout=30000)
    print('SOLO FIGHT START')
    t0 = time.time(); last_state = None; events = []
    while time.time() - t0 < MAX_REAL:
        rd = dbg(page)['raid']
        if rd is None: break
        if rd['result'] is not None: break
        pl = rd['player']
        dx, dz = rd['boss']['x'] - pl['x'], rd['boss']['z'] - pl['z']; d = math.hypot(dx, dz)
        if d > 4.0:
            page.evaluate("([x, y]) => window.__ER.setJoystick('raid', x, y)", [dx / d, -dz / d])
        else:
            page.evaluate("() => window.__ER.setJoystick('raid', 0, 0)")
            if int(time.time() * 2) % 2 == 0:
                page.locator('#btn-attack').dispatch_event('pointerdown')
        if pl['state'] != last_state:
            print('EVENT', rd['elapsed'], 'player', last_state, '->', pl['state'], 'hp', pl['hp'], 'feather', pl['potions']['feather'], 'state', rd['state'])
            last_state = pl['state']
        page.wait_for_timeout(100)
    page.wait_for_timeout(5500)
    d = dbg(page)
    rd = d['raid']
    print('END state', rd['state'], 'elapsed', rd['elapsed'])
    print('RESULT', json.dumps(rd.get('result'), ensure_ascii=False)[:300])
    print('OVERLAY', page.evaluate("() => !document.getElementById('result-root').classList.contains('hidden')"), page.inner_text('#result-title'))
    print('POTIONS', json.dumps(d['profile']['potions'], ensure_ascii=False), 'party', len(rd.get('party') or []) if rd else None)
    print('ERRORS', len(errors), errors[:5])
    browser.close()
srv.shutdown()
