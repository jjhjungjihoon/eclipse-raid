# Layout + runtime check for dist and dist-mini at landscape 1280x720 and portrait 390x844
# (Pickle mini-app opens upright on the phone): loading 100%, console errors 0, walking, battle, no clipped HUD.
import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = '/workspace/tmp/view/qa'
os.makedirs(OUT, exist_ok=True)

def dbg(page): return page.evaluate('() => window.__ER.debug()')

def box_status(page, sel, vw, vh):
    loc = page.locator(sel).first
    if loc.count() == 0: return (False, f'{sel} MISSING')
    try:
        if not loc.is_visible(): return (False, f'{sel} hidden')
        b = loc.bounding_box()
    except Exception as e:
        return (False, f'{sel} err {e}')
    if not b: return (False, f'{sel} no-box')
    x, y, w, h = b['x'], b['y'], b['width'], b['height']
    inside = x >= -1.5 and y >= -1.5 and x + w <= vw + 1.5 and y + h <= vh + 1.5 and w > 2 and h > 2
    return (inside, f"{sel} {'OK' if inside else 'CLIP'} [{x:.0f},{y:.0f} {w:.0f}x{h:.0f}]")

def overlap(a, b):
    if not a or not b: return 0
    dx = min(a['x'] + a['width'], b['x'] + b['width']) - max(a['x'], b['x'])
    dy = min(a['y'] + a['height'], b['y'] + b['height']) - max(a['y'], b['y'])
    return max(0, dx) * max(0, dy)

def run(pw, dist_dir, vw, vh, tag):
    port = 4181
    srv = start_server(port, dist_dir)
    fails = []; notes = []
    def chk(cond, msg):
        notes.append(('  ok ' if cond else '  FAIL ') + msg)
        if not cond: fails.append(msg)
    try:
        browser, ctx, page, errors = launch(pw, vw, vh)
        page.goto(f'http://127.0.0.1:{port}/', wait_until='load')
        page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
        page.wait_for_selector('#loading.done', timeout=15000)
        page.wait_for_timeout(700)
        fill = page.evaluate("() => document.getElementById('loading-fill').style.width")
        chk(fill == '100%', f'loading progress 100% (fill={fill}, class done)')
        page.screenshot(path=f'{OUT}/{tag}_create.png')
        for sel in ['.create-header', '.create-left', '.create-right', '#btn-start', '.class-grid']:
            ok, msg = box_status(page, sel, vw, vh); chk(ok, msg)
        # interact: pick class + gender then start
        page.click('.class-card[data-class="mage"]'); page.wait_for_timeout(150)
        chk(dbg(page)['studioChar']['classId'] == 'mage', 'class card click -> studioChar mage')
        page.click('.class-card[data-class="greatsword"]'); page.wait_for_timeout(100)
        page.click('#gender-seg [data-gender="f"]'); page.wait_for_timeout(100)
        page.fill('#input-name', '울프하트')
        page.click('#btn-start')
        page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
        page.wait_for_timeout(900)
        page.screenshot(path=f'{OUT}/{tag}_village.png')
        for sel in ['.v-hud-char', '#v-joy', '.v-menu']:
            ok, msg = box_status(page, sel, vw, vh); chk(ok, msg)
        # walk with joystick API toward forge
        st = dbg(page)['village']
        legs = []; arm = []
        t0 = time.time()
        while time.time() - t0 < 9:
            v = dbg(page)['village']
            dx, dz = -5.3 - v['x'], -3.2 - v['z']; d = math.hypot(dx, dz)
            if d < 1.15: break
            yaw = v['camYaw']; wx, wz = dx / d, dz / d
            mx = wx * math.cos(yaw) - wz * math.sin(yaw); my = -wx * math.sin(yaw) - wz * math.cos(yaw)
            page.evaluate("([x, y]) => window.__ER.setJoystick('village', x, y)", [mx, my])
            page.wait_for_timeout(90)
            vv = dbg(page)['village']['char']; legs.append(vv['joints']['legL']); arm.append(vv['joints']['armL'])
        page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
        page.wait_for_timeout(250)
        v1 = dbg(page)['village']
        moved = math.hypot(v1['x'] - st['x'], v1['z'] - st['z'])
        chk(moved > 2.5, f'village walk moved {moved:.2f}m (leg range {max(legs)-min(legs):.2f}, arm range {max(arm)-min(arm):.2f})')
        chk(max(legs) - min(legs) > 0.5, 'walking leg joints animate')
        # go to dock and open modal
        t0 = time.time()
        while time.time() - t0 < 12:
            v = dbg(page)['village']
            dx, dz = 0 - v['x'], -6.4 - v['z']; d = math.hypot(dx, dz)
            if d < 1.2: break
            yaw = v['camYaw']; wx, wz = dx / d, dz / d
            mx = wx * math.cos(yaw) - wz * math.sin(yaw); my = -wx * math.sin(yaw) - wz * math.cos(yaw)
            page.evaluate("([x, y]) => window.__ER.setJoystick('village', x, y)", [mx, my])
            page.wait_for_timeout(90)
        page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
        page.wait_for_timeout(300)
        chk(dbg(page)['village']['nearest'] == 'dock', 'reached dock (nearest=dock)')
        for sel in ['.v-prompt', '#btn-interact']:
            ok, msg = box_status(page, sel, vw, vh); chk(ok, msg)
        page.click('#btn-interact'); page.wait_for_timeout(450)
        page.screenshot(path=f'{OUT}/{tag}_dock_modal.png')
        for sel in ['.modal-card', '#modal-close', '#btn-launch', '.modal-main', '.modal-side']:
            ok, msg = box_status(page, sel, vw, vh); chk(ok, msg)
        launch_box = page.locator('#btn-launch').bounding_box()
        main_scroll = page.evaluate("() => { const m=document.querySelector('.modal-body'); return {sh:m.scrollHeight, ch:m.clientHeight}; }")
        page.evaluate("() => document.querySelector('#btn-launch').scrollIntoView({block:'nearest'})")
        page.wait_for_timeout(150)
        ok, msg = box_status(page, '#btn-launch', vw, vh); chk(ok, f'launch button visible after scroll ({msg}; body scroll {main_scroll})')
        page.click('#btn-launch')
        page.wait_for_function('() => window.__ER.raid && window.__ER.debug().raid.state === "fighting"', timeout=30000)
        page.wait_for_timeout(800)
        page.screenshot(path=f'{OUT}/{tag}_raid.png')
        for sel in ['.boss-hud', '.player-hud', '.party-hud', '#r-joy', '.r-actions', '#btn-attack', '#btn-dodge', '#btn-skill', '#btn-ult', '#btn-pot-hp']:
            ok, msg = box_status(page, sel, vw, vh); chk(ok, msg)
        jb = page.locator('#r-joy').bounding_box(); ab = page.locator('.r-actions').bounding_box()
        ov = overlap(jb, ab)
        chk(ov == 0, f'joystick and action buttons do not overlap (area {ov:.0f})')
        # approach boss & attack
        boss_hp0 = dbg(page)['raid']['boss']['hp']
        atk_seen = 0
        t0 = time.time(); la = 0
        while time.time() - t0 < 9:
            rd = dbg(page)['raid']
            if rd is None or rd['state'] != 'fighting': break
            px, pz = rd['player']['x'], rd['player']['z']; bx, bz = rd['boss']['x'], rd['boss']['z']; dx, dz = bx - px, bz - pz; d = math.hypot(dx, dz)
            yaw = page.evaluate('() => window.__ER.raid.cam.yaw')
            if d > 4.2:
                wx, wz = dx / d, dz / d
                mx = wx * math.cos(yaw) - wz * math.sin(yaw); my = -wx * math.sin(yaw) - wz * math.cos(yaw)
                page.evaluate("([x, y]) => window.__ER.setJoystick('raid', x, y)", [mx, my])
            else:
                page.evaluate("() => window.__ER.setJoystick('raid', 0, 0)")
                if time.time() - la > 0.8:
                    page.locator('#btn-attack').dispatch_event('pointerdown'); la = time.time()
                    rd2 = dbg(page)['raid']
                    if rd2['player']['char']['action'] == 'attack': atk_seen += 1
            page.wait_for_timeout(100)
            if atk_seen >= 2 and dbg(page)['raid']['boss']['hp'] < boss_hp0: break
        page.evaluate("() => window.__ER.setJoystick('raid', 0, 0)")
        page.wait_for_timeout(200)
        page.screenshot(path=f'{OUT}/{tag}_battle.png')
        rd = dbg(page)['raid']
        chk(rd['boss']['hp'] < boss_hp0, f"battle attack hits boss ({boss_hp0} -> {rd['boss']['hp']}, attack actions {atk_seen})")
        chk(len(errors) == 0, f'console errors 0 ({len(errors)})' + (f' {errors[:3]}' if errors else ''))
        browser.close()
    finally:
        srv.shutdown(); srv.server_close()
    print(f'===== {tag} ({vw}x{vh}) =====')
    for n in notes: print(n)
    print(f'RESULT {tag}: {"PASS" if not fails else "FAIL " + str(len(fails))}')
    return not fails

if __name__ == '__main__':
    targets = sys.argv[1:] or ['mini']
    okall = True
    with sync_playwright() as pw:
        for t in targets:
            d = os.path.join(ROOT, 'dist-mini' if t == 'mini' else 'dist')
            for (w, h, shape) in [(1280, 720, 'land'), (390, 844, 'port')]:
                okall = run(pw, d, w, h, f'{t}_{shape}') and okall
    print('ALL PASS' if okall else 'SOME FAILED')
