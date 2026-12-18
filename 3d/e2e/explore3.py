import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

def dbg(page):
    return page.evaluate('() => window.__ER.debug()')

def walk_to(page, tx, tz, tol=1.1, max_t=9.0, hold_ms=120):
    joy = page.locator('#v-joy').bounding_box()
    cx, cy = joy['x'] + joy['width'] / 2, joy['y'] + joy['height'] / 2
    rad = joy['width'] * 0.34
    page.mouse.move(cx, cy); page.mouse.down()
    t0 = time.time()
    while time.time() - t0 < max_t:
        v = dbg(page)['village']
        dx, dz = tx - v['x'], tz - v['z']
        d = math.hypot(dx, dz)
        if d < tol: break
        page.mouse.move(cx + dx / d * rad, cy + dz / d * rad, steps=2)
        page.wait_for_timeout(hold_ms)
    page.mouse.up(); page.wait_for_timeout(200)

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, 1280, 720)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(800)
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(500)
    walk_to(page, 0, -6.4)
    page.click('#btn-interact'); page.wait_for_timeout(300)
    print('DOCK MEMBERS', dbg(page)['dock'])
    page.screenshot(path=os.path.join(SHOTS, 'ex_dock.png'))
    page.click('#btn-launch')
    page.wait_for_function('() => window.__ER.mode === "raid"', timeout=10000)
    page.wait_for_timeout(600)
    page.screenshot(path=os.path.join(SHOTS, 'ex_raid_intro.png'))
    # measure fps
    f0 = page.evaluate('() => window.__ER.debug().raid.elapsed')
    t0 = time.time(); page.wait_for_timeout(2000)
    f1 = page.evaluate('() => window.__ER.debug().raid.elapsed')
    print('game-speed ratio (game sec per real sec):', (f1 - f0) / (time.time() - t0))
    # wait fighting
    wait_dbg(page, lambda d: d['raid']['state'] == 'fighting', timeout=20, desc='fighting')
    page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, 'ex_raid_start.png'))
    d = dbg(page)
    print('RAID START', json.dumps({'player': d['raid']['player']['x'], 'pz': d['raid']['player']['z'], 'boss': d['raid']['boss'], 'party': d['raid']['party']}, ensure_ascii=False)[:600])
    # move toward boss with joystick
    joy = page.locator('#r-joy').bounding_box()
    cx, cy = joy['x'] + joy['width'] / 2, joy['y'] + joy['height'] / 2
    rad = joy['width'] * 0.34
    page.mouse.move(cx, cy); page.mouse.down()
    t0 = time.time()
    while time.time() - t0 < 6:
        rd = dbg(page)['raid']
        px, pz = rd['player']['x'], rd['player']['z']
        bx, bz = rd['boss']['x'], rd['boss']['z']
        dx, dz = bx - px, bz - pz
        dist = math.hypot(dx, dz)
        if dist < 4.6:
            break
        page.mouse.move(cx + dx / dist * rad, cy + dz / dist * rad, steps=2)
        page.wait_for_timeout(120)
    page.mouse.up()
    d = dbg(page)
    print('NEAR BOSS', d['raid']['player']['x'], d['raid']['player']['z'], 'acts', d['raid']['player']['char']['action'])
    # attack 3 times
    for i in range(4):
        page.locator('#btn-attack').dispatch_event('pointerdown')
        page.wait_for_timeout(260)
    d = dbg(page)
    print('AFTER ATTACKS boss hp', d['raid']['boss']['hp'], 'floating', d['raid']['floatingCount'], 'charAction', d['raid']['player']['char']['action'])
    page.screenshot(path=os.path.join(SHOTS, 'ex_raid_attack.png'))
    # skill & dodge
    page.locator('#btn-skill').dispatch_event('pointerdown'); page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(SHOTS, 'ex_raid_skill.png'))
    st0 = dbg(page)['raid']['player']['stamina']
    page.locator('#btn-dodge').dispatch_event('pointerdown'); page.wait_for_timeout(180)
    d = dbg(page)
    print('DODGE stamina', st0, '->', d['raid']['player']['stamina'], 'action', d['raid']['player']['char']['action'])
    # wait telegraph
    seen = set(); t0 = time.time(); shot = False
    while time.time() - t0 < 20:
        d = dbg(page)['raid']
        for tg in d['telegraphs']:
            seen.add(tg['type'] + ('_fired' if tg['fired'] else ''))
            if not tg['fired'] and not shot and tg['t'] < tg['windup'] * 0.7:
                page.screenshot(path=os.path.join(SHOTS, 'ex_raid_telegraph.png')); shot = True
        if shot and len([x for x in seen if not x.endswith('_fired')]) >= 1 and time.time() - t0 > 3:
            break
        page.wait_for_timeout(150)
    d = dbg(page)['raid']
    print('TELEGRAPHS SEEN', sorted(seen), 'bossMode', d['fenrir']['mode'], 'player hp', d['player']['hp'], 'state', d['state'])
    page.screenshot(path=os.path.join(SHOTS, 'ex_raid_later.png'))
    print('ERRORS', len(errors), errors[:8])
    browser.close()
srv.shutdown()
