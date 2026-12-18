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
        if d < tol:
            break
        # camYaw is ~0: joy x -> +x(right), joy y -> -z(forward)
        jx = dx / d; jy = -dz / d
        page.mouse.move(cx + jx * rad, cy - jy * rad, steps=2)
        page.wait_for_timeout(hold_ms)
    page.mouse.up()
    page.wait_for_timeout(250)
    return dbg(page)['village']

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(900)
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(600)

    # ---- forge ----
    v = walk_to(page, -5.3, -3.2)
    print('forge pos', v['x'], v['z'], 'nearest', v['nearest'])
    page.click('#btn-interact')
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(SHOTS, 'ex_forge.png'))
    page.click('[data-act="craft-weapon"]'); page.wait_for_timeout(250)
    page.click('[data-act="enhance-weapon"]'); page.wait_for_timeout(250)
    page.click('[data-act="craft-armor"][data-id="chest"]'); page.wait_for_timeout(250)
    print('after forge', json.dumps({k: dbg(page)['profile'][k] for k in ['gold', 'loot', 'weapon', 'armors']}))
    page.screenshot(path=os.path.join(SHOTS, 'ex_forge_after.png'))
    print('modal toast', page.inner_text('#modal-toast'))
    page.click('#modal-close'); page.wait_for_timeout(200)

    # ---- shop ----
    v = walk_to(page, 5.3, -3.2)
    print('shop pos', v['x'], v['z'], 'nearest', v['nearest'])
    page.click('#btn-interact'); page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, 'ex_shop.png'))
    page.click('[data-act="buy"][data-id="hp_potion"]'); page.wait_for_timeout(250)
    print('gold after buy', dbg(page)['profile']['gold'], dbg(page)['profile']['potions'])
    page.click('#modal-close'); page.wait_for_timeout(200)

    # ---- wardrobe ----
    v = walk_to(page, -5.3, 3.6)
    print('wardrobe pos', v['x'], v['z'], 'nearest', v['nearest'])
    page.click('#btn-interact'); page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, 'ex_wardrobe.png'))
    page.click('[data-act="equip-theme"][data-id="crimson"]'); page.wait_for_timeout(200)
    page.click('[data-act="equip-wing"][data-id="wing_seraph"]'); page.wait_for_timeout(200)
    page.click('[data-act="equip-skin"][data-id="gs_frost"]'); page.wait_for_timeout(200)
    look = page.evaluate('() => window.__ER.debug().village.char.look')
    print('look after wardrobe', look)
    page.screenshot(path=os.path.join(SHOTS, 'ex_wardrobe_after.png'))
    page.click('#modal-close'); page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, 'ex_village_look.png'))

    # ---- dock ----
    v = walk_to(page, 0, -6.4)
    print('dock pos', v['x'], v['z'], 'nearest', v['nearest'])
    page.click('#btn-interact'); page.wait_for_timeout(300)
    page.screenshot(path=os.path.join(SHOTS, 'ex_dock.png'))
    print('ERRORS', len(errors), errors[:8])
    browser.close()
srv.shutdown()
