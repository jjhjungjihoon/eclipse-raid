import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, SHOTS, start_server, launch, dbg, wait_dbg
from playwright.sync_api import sync_playwright

DIST = os.path.join(ROOT, 'dist')
srv = start_server(4199, DIST)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, 1280, 720)
    page.goto('http://127.0.0.1:4199/index.html')
    wait_dbg(page, lambda d: d['mode'] == 'create', 20)
    page.click('#btn-start')
    wait_dbg(page, lambda d: d['mode'] == 'village', 10)
    page.wait_for_timeout(500)


    def steer(tx, ty, tol=10, timeout=12):
        t0 = time.time()
        while time.time() - t0 < timeout:
            v = dbg(page)['village']
            dx, dy = tx - v['x'], ty - v['y']
            if (dx * dx + dy * dy) ** 0.5 <= tol:
                page.evaluate("() => __ER.setJoystick('village', 0, 0)")
                return v
            l = (dx * dx + dy * dy) ** 0.5 or 1
            page.evaluate(f"() => __ER.setJoystick('village', {dx / l:.3f}, {dy / l:.3f})")
            page.wait_for_timeout(80)
        raise TimeoutError('steer')

    # stand behind the bottom-right lamp post (lamp base y=690, player foot y<690)
    for (x, y) in [(760, 600), (830, 630), (876, 664)]:
        steer(x, y)
    page.wait_for_timeout(300)
    v = dbg(page)['village']
    print('player behind lamp:', v['x'], v['y'])
    page.screenshot(path=os.path.join(SHOTS, 'depth_behind_lamp.png'))
    # walk to just behind the portal ring (north side of portal)
    for (x, y) in [(820, 560), (760, 480), (690, 430), (676, 420)]:
        steer(x, y)
    page.wait_for_timeout(300)
    v = dbg(page)['village']
    print('player behind portal:', v['x'], v['y'])
    page.screenshot(path=os.path.join(SHOTS, 'depth_behind_portal.png'))
    print('errors', errors)
    browser.close()
srv.shutdown()
