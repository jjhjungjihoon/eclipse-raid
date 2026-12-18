# Deliverable screenshots at 1280x720 → /workspace/downloads/3d_*.png
import sys, os, json, time, math, shutil
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

T0 = time.time()
def log(*a): print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)
def dbg(page): return page.evaluate('() => window.__ER.debug()')
def save(page, name):
    dst = os.path.join(DOWNLOADS, name)
    page.screenshot(path=dst)
    log('saved', dst, os.path.getsize(dst))

def vjoy_to(page, tx, tz, tol=1.2, max_real=25.0):
    # drive the virtual village joystick (camera-relative) toward world target
    t0 = time.time()
    while time.time() - t0 < max_real:
        v = dbg(page)['village']
        dx, dz = tx - v['x'], tz - v['z']; d = math.hypot(dx, dz)
        if d < tol: break
        yaw = v['camYaw']
        wx, wz = dx / d, dz / d
        mx = wx * math.cos(yaw) - wz * math.sin(yaw); my = -wx * math.sin(yaw) - wz * math.cos(yaw)
        page.evaluate("([x, y]) => window.__ER.setJoystick('village', x, y)", [mx, my])
        page.wait_for_timeout(90)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
    page.wait_for_timeout(250)
    return dbg(page)['village']

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, 1280, 720)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(1800)
    save(page, '3d_lobby_char.png')

    page.fill('#input-name', '울프하트')
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(1600)
    save(page, '3d_village.png')

    # forge
    v = vjoy_to(page, -5.3, -3.2)
    log('at forge', v['nearest'])
    page.click('#btn-interact'); page.wait_for_timeout(400)
    page.click('[data-act="craft-weapon"]'); page.wait_for_timeout(300)
    page.click('[data-act="enhance-weapon"]'); page.wait_for_timeout(300)
    page.click('[data-act="craft-armor"][data-id="chest"]'); page.wait_for_timeout(500)
    save(page, '3d_forge.png')
    page.click('#modal-close'); page.wait_for_timeout(250)

    # wardrobe look
    v = vjoy_to(page, -5.3, 3.6)
    page.click('#btn-interact'); page.wait_for_timeout(350)
    page.click('[data-act="equip-theme"][data-id="crimson"]'); page.wait_for_timeout(220)
    page.click('[data-act="equip-wing"][data-id="wing_seraph"]'); page.wait_for_timeout(220)
    page.click('[data-act="equip-skin"][data-id="gs_frost"]'); page.wait_for_timeout(250)
    page.click('#modal-close'); page.wait_for_timeout(250)

    # dock → raid
    v = vjoy_to(page, 0, -6.4)
    log('at dock', v['nearest'])
    page.click('#btn-interact'); page.wait_for_timeout(350)
    page.click('#btn-launch')
    page.wait_for_function('() => window.__ER.raid', timeout=10000)
    page.wait_for_function("() => window.__ER.debug().raid.state === 'fighting'", timeout=40000)
    log('raid fighting')
    # closer, lower battle camera for a readable figure shot (screenshot-only tweak)
    page.evaluate("() => { const r = window.__ER.raid; r.cam.dist = 10.4; r.cam.pitch = 0.42; }")
    page.wait_for_timeout(700)
    save(page, '3d_battle.png')  # opening clash: party approaching the boss
    # battle bot until good shot
    shot = False
    t0 = time.time(); last_a = 0; last_s = 0; last_u = 0; n_attacks = 0
    while time.time() - t0 < 210 and not shot:
        rd = dbg(page)['raid']
        if rd is None or rd['state'] != 'fighting': break
        pl = rd['player']; boss = rd['boss']
        px, pz = pl['x'], pl['z']; bx, bz = boss['x'], boss['z']; dx, dz = bx - px, bz - pz; dist = math.hypot(dx, dz)
        # stay close & avoid standing in fired zones lightly: just approach boss
        if dist > 4.2:
            page.evaluate("([x, y]) => window.__ER.setJoystick('raid', x, y)", [dx / dist, -dz / dist])
        else:
            page.evaluate("() => window.__ER.setJoystick('raid', 0, 0)")
        if pl['state'] == 'alive' and dist < 4.9:
            if pl['ult'] >= 100 and time.time() - last_u > 2.5:
                page.locator('#btn-ult').dispatch_event('pointerdown'); last_u = time.time()
            elif pl['skillCd'] <= 0 and time.time() - last_s > 2.5:
                page.locator('#btn-skill').dispatch_event('pointerdown'); last_s = time.time()
            elif time.time() - last_a > 0.85:
                page.locator('#btn-attack').dispatch_event('pointerdown'); last_a = time.time(); n_attacks += 1
        tgs = [t for t in rd['telegraphs'] if not t['fired']]
        # ideal moment: a windup telegraph visible on the ground, damage numbers popping, some boss damage done (more action)
        if tgs and rd['floatingCount'] >= 2 and (time.time() - last_a) < 0.45 and n_attacks >= 4:
            wind = tgs[0]
            if wind['t'] > wind['windup'] * 0.35 and wind['t'] < wind['windup'] * 0.95:
                page.wait_for_timeout(60)
                page.screenshot(path=os.path.join(SHOTS, 'battle_action.png'))  # keeps the clean opening-clash 3d_battle.png
                shot = True
                log('battle action shot: tele', [(t['type'], t['t'], t['windup']) for t in tgs], 'boss', boss['hp'], 'floats', rd['floatingCount'])
        if time.time() - t0 > 30 and not shot and n_attacks == 0:
            pass
        page.wait_for_timeout(110)
    if not shot:
        log('no action moment captured (opening clash shot kept)')
    log('ERRORS', len(errors), errors[:3])
    browser.close()
srv.shutdown()
