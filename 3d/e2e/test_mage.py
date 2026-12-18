import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright
def dbg(page): return page.evaluate('() => window.__ER.debug()')
srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, 640, 360)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(500)
    # choose mage + male + name
    page.fill('#input-name', '루나리스')
    page.click('.class-card[data-class="mage"]'); page.wait_for_timeout(250)
    page.click('#gender-seg [data-gender="m"]'); page.wait_for_timeout(250)
    d = dbg(page)
    print('draft', d['draft'], 'studio', d['studioChar']['classId'], d['studioChar']['gender'], d['studioChar']['look'])
    page.screenshot(path=os.path.join(SHOTS, 'test_create_mage.png'))
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(500)
    print('village char', dbg(page)['village']['char']['classId'], dbg(page)['profile']['name'])
    page.evaluate("() => window.__ER.setJoystick('village', 0, 1)")
    page.wait_for_function("() => window.__ER.debug().village.nearest === 'dock'", timeout=20000)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
    page.wait_for_timeout(150)
    page.click('#btn-interact'); page.wait_for_timeout(250)
    page.click('#btn-launch')
    page.wait_for_function("() => window.__ER.raid", timeout=10000)
    page.wait_for_function("() => window.__ER.debug().raid.state === 'fighting'", timeout=30000)
    t0 = time.time(); max_proj = 0; hp0 = dbg(page)['raid']['boss']['hp']; la = 0; seen_float = 0
    while time.time() - t0 < 40:
        rd = dbg(page)['raid']
        if rd['result'] is not None or rd['state'] != 'fighting': break
        pl = rd['player']
        dx, dz = rd['boss']['x'] - pl['x'], rd['boss']['z'] - pl['z']; dist = math.hypot(dx, dz)
        if dist > 7.5:
            page.evaluate("([x, y]) => window.__ER.setJoystick('raid', x, y)", [dx / dist, -dz / dist])
        else:
            page.evaluate("() => window.__ER.setJoystick('raid', 0, 0)")
        max_proj = max(max_proj, rd['projectiles'])
        seen_float = max(seen_float, rd['floatingCount'])
        if pl['state'] == 'alive' and time.time() - la > 0.3:
            if pl['ult'] >= 100:
                page.locator('#btn-ult').dispatch_event('pointerdown')
            elif pl['skillCd'] <= 0:
                page.locator('#btn-skill').dispatch_event('pointerdown')
            else:
                page.locator('#btn-attack').dispatch_event('pointerdown')
            la = time.time()
        page.wait_for_timeout(100)
    rd = dbg(page)['raid']
    print('mage fight: boss hp', hp0, '->', rd['boss']['hp'], 'max projectiles', max_proj, 'max floats', seen_float, 'hazards now', rd['hazards'], 'char action', rd['player']['char']['action'])
    print('ERRORS', len(errors), errors[:5])
    browser.close()
srv.shutdown()
