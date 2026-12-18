import sys, os, json, time, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

VIEW = (int(os.environ.get('VW', '800')), int(os.environ.get('VH', '450')))
MAX_REAL = float(os.environ.get('MAX_REAL', '150'))
SHOT = os.environ.get('SHOT', '0') == '1'

def dbg(page): return page.evaluate('() => window.__ER.debug()')

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, *VIEW)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(500)
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 1)")
    page.wait_for_function("() => window.__ER.debug().village.nearest === 'dock'", timeout=20000)
    page.evaluate("() => window.__ER.setJoystick('village', 0, 0)")
    page.wait_for_timeout(200)
    page.click('#btn-interact'); page.wait_for_timeout(300)
    page.click('#btn-launch')
    page.wait_for_function("() => window.__ER.raid", timeout=10000)
    page.wait_for_function("() => window.__ER.debug().raid.state === 'fighting'", timeout=30000)
    print('FIGHT START')
    t0 = time.time()
    tele = set(); max_parts = 0; groggy_seen = False; enrage_seen = False; part_break_events = 0; revives_seen = 0
    last_print = 0; last_attack = 0; last_skill = 0; last_ult = 0; last_pot = 0; last_dodge = 0
    last_res = None
    while time.time() - t0 < MAX_REAL:
        d = dbg(page)
        rd = d['raid']
        if rd is None: break
        if rd['result'] is not None and last_res is None:
            last_res = rd['result']; break
        if rd['state'] not in ('fighting',):
            page.wait_for_timeout(120); continue
        now = time.time()
        pl = rd['player']; boss = rd['boss']
        px, pz = pl['x'], pl['z']; bx, bz = boss['x'], boss['z']
        dx, dz = bx - px, bz - pz; dist = math.hypot(dx, dz)
        for tg in rd['telegraphs']:
            tele.add(tg['type'] + ('_fired' if tg['fired'] else ''))
            if not tg['fired']: tele.add('windup:' + tg['type'])
        for p in boss['parts']:
            if p['broken']: max_parts = max(max_parts, boss['parts'].index(p) + 1)
        broken_n = sum(1 for p in boss['parts'] if p['broken'])
        if broken_n > part_break_events: part_break_events = broken_n
        if boss['state'] == 'groggy': groggy_seen = True
        if boss['enraged']: enrage_seen = True
        # choose joystick: avoid active telegraph threats for player, else approach boss
        joyx, joyy = 0.0, 0.0
        threat = None
        for tg in rd['telegraphs']:
            if tg['fired']: continue
            if tg['type'] == 'shock':
                dd = math.hypot(px - tg['x'], pz - tg['z'])
                if dd < 5.6: threat = (px - tg['x'], pz - tg['z'], 1.0)
            elif tg['type'] == 'fan':
                dd = math.hypot(px - tg['x'], pz - tg['z'])
                if dd < 7.0:
                    # just run sideways relative to boss -> use perpendicular to boss dir
                    threat = (pz - tg['z'] if px >= tg['x'] else tg['z'] - pz, -(px - tg['x']) if px >= tg['x'] else (px - tg['x']), 0.8)
                    threat = (-(pz - tg['z']), (px - tg['x']), 0.9)
            elif tg['type'] == 'charge':
                dd = math.hypot(px - tg['x'], pz - tg['z'])
                if dd < 12: threat = (-(pz - tg['z']), (px - tg['x']), 1.0)
            elif tg['type'] == 'hunt':
                for pt in (tg.get('points') or [{'x': tg['x'], 'z': tg['z']}]):
                    dd = math.hypot(px - pt['x'], pz - pt['z'])
                    if dd < 3.2: threat = (px - pt['x'] + 0.01, pz - pt['z'] + 0.01, 1.0)
        if threat and math.hypot(threat[0], threat[1]) > 0:
            tx, tz, _ = threat
            l = math.hypot(tx, tz) or 1
            wx, wz = tx / l, tz / l
        elif dist > 4.3:
            wx, wz = dx / dist, dz / dist
        else:
            wx, wz = 0, 0
        # convert world dir to joystick with camYaw ~0: joyx = wx, joyy = -wz
        page.evaluate("([x, y]) => window.__ER.setJoystick('raid', x, y)", [wx, -wz])
        # actions
        if pl['state'] == 'alive':
            if threat and dist < 6 and pl['dodgeCd'] <= 0 and pl['stamina'] >= 28 and now - last_dodge > 0.5:
                page.locator('#btn-dodge').dispatch_event('pointerdown'); last_dodge = now
            if pl['hp'] < pl['maxHp'] * 0.45 and pl['potions']['hp_potion'] > 0 and now - last_pot > 1.2:
                page.locator('#btn-pot-hp').dispatch_event('pointerdown'); last_pot = now
            if dist < 4.7 or (pl['char']['classId'] in ('mage', 'archer') and dist < 9):
                if pl['ult'] >= 100 and now - last_ult > 0.9:
                    page.locator('#btn-ult').dispatch_event('pointerdown'); last_ult = now
                elif pl['skillCd'] <= 0 and now - last_skill > 0.9:
                    page.locator('#btn-skill').dispatch_event('pointerdown'); last_skill = now
                elif now - last_attack > 0.22:
                    page.locator('#btn-attack').dispatch_event('pointerdown'); last_attack = now
        if now - last_print > 8:
            last_print = now
            print(f"t={rd['elapsed']}s boss={boss['hp']}/{boss['maxHp']} state={boss['state']} enr={boss['enraged']} parts={[ (p['id'], p['broken'], p['hp']) for p in boss['parts'] ]} player={pl['hp']}/{pl['maxHp']} {pl['state']} ult={pl['ult']} party={[ (p['name'], p['state'], p['hp']) for p in rd['party'] ]} tele={ sorted(tele) }")
        page.wait_for_timeout(90)
    # final
    page.wait_for_timeout(4500)  # wait for result finalize if victory/defeat
    d = dbg(page)
    print('END state', d['raid']['state'] if d['raid'] else None, 'elapsed', d['raid']['elapsed'] if d['raid'] else None)
    print('RESULT', json.dumps(d['raid'].get('result') if d['raid'] else None, ensure_ascii=False))
    print('TELEMETRY tele=', sorted(tele), 'partBreaks=', part_break_events, 'groggy=', groggy_seen, 'enrage=', enrage_seen)
    print('RESULT OVERLAY VISIBLE', page.evaluate("() => !document.getElementById('result-root').classList.contains('hidden')"))
    print('RESULT TITLE', page.inner_text('#result-title'))
    print('PROFILE', json.dumps({k: d['profile'][k] for k in ['gold', 'loot', 'stats']}, ensure_ascii=False))
    print('ERRORS', len(errors), errors[:5])
    if SHOT:
        page.screenshot(path=os.path.join(SHOTS, 'auto_fight_end.png'))
    browser.close()
srv.shutdown()
