import os, sys, time, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, SHOTS, start_server, launch, dbg, wait_dbg
from playwright.sync_api import sync_playwright

DIST = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'dist')
PORT = 4191 if 'dist' == os.path.basename(DIST) else 4192
W, H = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (1280, 720)
TAG = sys.argv[4] if len(sys.argv) > 4 else f'{os.path.basename(DIST)}_{W}x{H}'

srv = start_server(PORT, DIST)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, W, H)
    page.goto(f'http://127.0.0.1:{PORT}/index.html')
    wait_dbg(page, lambda d: d['mode'] == 'create', 20, desc='create')
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_create_{TAG}.png'))
    print('create dbg', json.dumps({k: dbg(page)[k] for k in ('mode', 'screen', 'renderer', 'fps')}, ensure_ascii=False))
    # start game
    page.click('#btn-start')
    wait_dbg(page, lambda d: d['mode'] == 'village', 10, desc='village')
    page.wait_for_timeout(900)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_village_{TAG}.png'))
    d = dbg(page)
    print('village', json.dumps(d['village'], ensure_ascii=False)[:400])
    # move with joystick right for 0.8s
    page.evaluate("() => __ER.setJoystick('village', 1, 0)")
    page.wait_for_timeout(800)
    d2 = dbg(page)
    print('after move', d2['village']['x'], d2['village']['y'], 'walkFrame', d2['village']['walkFrame'], 'moving', d2['village']['moving'])
    page.evaluate("() => __ER.setJoystick('village', 0, 0)")
    # open forge modal directly to check visuals
    page.evaluate("() => __ER.openModal('forge')")
    page.wait_for_timeout(500)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_forge_{TAG}.png'))
    page.evaluate("() => __ER.closeModal()")
    # portal
    page.evaluate("() => __ER.openModal('portal')")
    page.wait_for_timeout(400)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_portal_{TAG}.png'))
    page.click('#btn-launch')
    wait_dbg(page, lambda d: d['mode'] == 'raid', 10, desc='raid')
    page.wait_for_timeout(3500)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_raid_{TAG}.png'))
    d = dbg(page)
    print('raid', json.dumps({'state': d['raid']['state'], 'boss': d['raid']['boss'], 'player': d['raid']['player'], 'fps': d['fps']}, ensure_ascii=False)[:600])
    # attack a few times
    for i in range(8):
        page.evaluate("() => { __ER.setJoystick('raid', 0.15, 0.5); __ER.press('attack'); }")
        page.wait_for_timeout(220)
    page.evaluate("() => __ER.setJoystick('raid', 0, 0)")
    page.wait_for_timeout(2500)
    page.screenshot(path=os.path.join(SHOTS, f'smoke_raid2_{TAG}.png'))
    d = dbg(page)
    print('raid2', json.dumps({'state': d['raid']['state'], 'bossHp': d['raid']['boss']['hp'], 'player': d['raid']['player'], 'fps': d['fps'], 'floating': d['raid']['floatingCount']}, ensure_ascii=False)[:600])
    print('console errors:', len(errors), errors[:5])
    browser.close()
srv.shutdown()
