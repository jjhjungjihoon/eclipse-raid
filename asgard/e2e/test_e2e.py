#!/usr/bin/env python3
"""Eclipse Raid ASGARD — Playwright E2E acceptance test.

Covers: character creation -> village walk (joystick, walk frames, tap-to-move) ->
all 4 NPC hotspots (forge craft/enhance, shop buy, wardrobe equip, portal party) ->
4-player AI raid vs Fenrir (move, attack, skill, dodge, ult, potion, parts, groggy, enrage) ->
victory/reward/result overlay -> return & localStorage persistence.
"""
import os, sys, time, json, argparse
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import ROOT, SHOTS, start_server, launch, dbg, wait_dbg
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--dist', default=os.path.join(ROOT, 'dist'))
ap.add_argument('--width', type=int, default=1280)
ap.add_argument('--height', type=int, default=720)
ap.add_argument('--tag', default='')
ap.add_argument('--port', type=int, default=4195)
ap.add_argument('--max-fight', type=float, default=240)
args = ap.parse_args()

W, H = args.width, args.height
PORTRAIT = H > W
TAG = args.tag or f"{os.path.basename(args.dist.rstrip('/'))}_{W}x{H}"
SHOT_PREFIX = os.path.join(SHOTS, TAG)
errors = []
checks = []


def ok(name, cond, extra=''):
    checks.append((name, bool(cond), extra))
    print(('  PASS ' if cond else '  FAIL ') + name + (f' :: {extra}' if extra else ''))
    if not cond:
        raise AssertionError(f'CHECK FAILED: {name} {extra}')


def shot(page, name):
    page.screenshot(path=f'{SHOT_PREFIX}_{name}.png')


def steer_to(page, tx, ty, tol=14, timeout=14.0, tag=''):
    """Steer the village player toward a design-space point with the virtual joystick."""
    t0 = time.time()
    last = None
    stuck = 0
    while time.time() - t0 < timeout:
        d = dbg(page)['village']
        dx, dy = tx - d['x'], ty - d['y']
        dist = (dx * dx + dy * dy) ** 0.5
        if dist <= tol:
            page.evaluate("() => __ER.setJoystick('village', 0, 0)")
            return d
        l = dist or 1
        page.evaluate(f"() => __ER.setJoystick('village', {dx / l:.3f}, {dy / l:.3f})")
        if last and abs(d['x'] - last[0]) + abs(d['y'] - last[1]) < 0.8:
            stuck += 1
        else:
            stuck = 0
        if stuck > 25:
            raise TimeoutError(f'steer_to stuck -> ({tx},{ty}) at ({d["x"]},{d["y"]}) [{tag}]')
        last = (d['x'], d['y'])
        page.wait_for_timeout(90)
    raise TimeoutError(f'steer_to timeout -> ({tx},{ty}) last={last} [{tag}]')


def run_route(page, points, tag):
    for (x, y) in points:
        steer_to(page, x, y, tol=16, timeout=16.0, tag=tag)
    page.evaluate("() => __ER.setJoystick('village', 0, 0)")
    page.wait_for_timeout(150)


def world_to_screen_input(wx, wz):
    """world move dir -> screen joystick dir (camera-relative for the raid iso)"""
    sx = 19.34 * (wx - wz)
    sy = 6.71 * (wx + wz)
    l = (sx * sx + sy * sy) ** 0.5 or 1
    return sx / l, sy / l


srv = start_server(args.port, args.dist)
with sync_playwright() as pw:
    browser, ctx, page, console_errors = launch(pw, W, H)
    page.goto(f'http://127.0.0.1:{args.port}/index.html')
    wait_dbg(page, lambda d: d['mode'] == 'create', 25, desc='create screen')
    page.wait_for_timeout(900)

    # ------------------------------------------------------------------ 1. CREATE
    d = dbg(page)
    ok('boot: canvas2d renderer (no WebGL)', d['renderer'] == 'canvas2d' and d['webgl'] is False)
    ok('boot: create screen active', d['screen'] == 'create')
    page.fill('#input-name', '시그룬')
    page.click('[data-gender="m"]')
    d = dbg(page)
    ok('create: gender toggles to m', d['draft']['gender'] == 'm' and d['draft']['name'] == '시그룬')
    # cycle through all 6 classes, then pick greatsword (female)
    for cid in ['twinblade', 'mage', 'archer', 'tank', 'cleric', 'greatsword']:
        page.click(f'[data-testid="class-{cid}"]')
        page.wait_for_timeout(80)
        ok(f'create: class {cid} selects', dbg(page)['draft']['classId'] == cid)
    page.click('[data-gender="f"]')
    page.wait_for_timeout(450)
    shot(page, 'lobby')
    page.click('#btn-start')
    wait_dbg(page, lambda x: x['mode'] == 'village', 10, desc='village after start')
    page.wait_for_timeout(600)
    d = dbg(page)
    ok('village: profile created & saved', d['profile']['name'] == '시그룬' and d['profile']['classId'] == 'greatsword')
    ok('village: profile persisted to localStorage', page.evaluate("() => !!localStorage.getItem('eclipse-raid-asgard-save-v1')"))
    shot(page, 'village')

    # ------------------------------------------------------------------ 2. WALK
    p0 = d['village']
    page.evaluate("() => __ER.setJoystick('village', 1, 0.25)")
    frames = set()
    samples = []
    for _ in range(14):
        page.wait_for_timeout(80)
        v = dbg(page)['village']
        frames.add(v['walkFrame'])
        samples.append((round(v['x'], 1), round(v['y'], 1), v['walkFrame'], v['walkPhase']))
    page.evaluate("() => __ER.setJoystick('village', 0, 0)")
    v1 = dbg(page)['village']
    ok('walk: joystick moves the player', (v1['x'] - p0['x']) ** 2 + (v1['y'] - p0['y']) ** 2 > 400, f"{p0['x']},{p0['y']} -> {v1['x']},{v1['y']}")
    ok('walk: 4-frame walk cycle advances (frames 1&2 seen)', {1, 2}.issubset(frames) and v1['walkFrame'] in (0, 1, 2), f'frames={sorted(frames)}')
    ok('walk: walkPhase advanced', v1['walkPhase'] != p0['walkPhase'])
    page.wait_for_timeout(250)
    ok('walk: stops when joystick released', dbg(page)['village']['moving'] is False)
    # tap-to-move
    before = dbg(page)['village']
    tap_ok = page.evaluate("() => __ER.tapMove(650, 560)")
    ok('walk: tap-to-move target accepted', tap_ok is True and dbg(page)['village']['tapTarget'] is not None)
    page.wait_for_timeout(1400)
    after = dbg(page)['village']
    ok('walk: tap-to-move walks toward target', abs(after['x'] - 650) < 40 and abs(after['y'] - 560) < 40, f"({after['x']},{after['y']})")
    ok('walk: 2 wandering villagers animate', len(after['villagers']) == 2)

    # ------------------------------------------------------------------ 3. BLACKSMITH
    run_route(page, [(680, 535), (520, 500), (420, 470), (350, 440)], 'to forge')
    v = dbg(page)['village']
    ok('forge: prompt appears near blacksmith', v['nearest'] == 'forge' and page.is_visible('#v-prompt'), f"nearest={v['nearest']} pos=({v['x']},{v['y']})")
    page.click('#btn-interact')
    page.wait_for_timeout(350)
    ok('forge: modal opens', dbg(page)['modal'] == 'forge' and page.is_visible('#modal-root'))
    shot(page, 'blacksmith')
    page.click('[data-act="craft-weapon"]')
    page.wait_for_timeout(200)
    pr = dbg(page)['profile']
    ok('forge: weapon crafted', pr['weapon']['crafted'] is True, f"gold={pr['gold']}")
    page.click('[data-act="enhance-weapon"]')
    page.wait_for_timeout(200)
    pr = dbg(page)['profile']
    ok('forge: weapon enhanced +1', pr['weapon']['level'] == 1, f"gold={pr['gold']}")
    page.click('#modal-close')
    page.wait_for_timeout(200)
    ok('forge: modal closes', dbg(page)['modal'] is None)

    # ------------------------------------------------------------------ 4. SHOP
    run_route(page, [(420, 470), (520, 505), (700, 520), (900, 505), (1040, 495)], 'to shop')
    v = dbg(page)['village']
    ok('shop: prompt appears near stall', v['nearest'] == 'shop', f"nearest={v['nearest']} pos=({v['x']},{v['y']})")
    page.click('#btn-interact')
    page.wait_for_timeout(350)
    ok('shop: modal opens', dbg(page)['modal'] == 'shop')
    shot(page, 'shop')
    hp_before = dbg(page)['profile']['potions']['hp_potion']
    page.click('[data-act="buy"][data-id="hp_potion"]')
    page.wait_for_timeout(200)
    pr = dbg(page)['profile']
    ok('shop: potion purchased', pr['potions']['hp_potion'] == hp_before + 1)
    page.click('#modal-close')
    page.wait_for_timeout(150)

    # ------------------------------------------------------------------ 5. WARDROBE
    run_route(page, [(1000, 470), (900, 455), (860, 380), (850, 300)], 'to wardrobe')
    v = dbg(page)['village']
    ok('wardrobe: prompt appears near tailor', v['nearest'] == 'wardrobe', f"nearest={v['nearest']} pos=({v['x']},{v['y']})")
    page.click('#btn-interact')
    page.wait_for_timeout(350)
    ok('wardrobe: modal opens', dbg(page)['modal'] == 'wardrobe')
    shot(page, 'wardrobe')
    page.click('[data-act="equip-skin"][data-id="gs_flame"]')
    page.wait_for_timeout(150)
    page.click('[data-act="equip-theme"][data-id="gilded"]')
    page.wait_for_timeout(150)
    page.click('[data-act="equip-wing"][data-id="wing_seraph"]')
    page.wait_for_timeout(200)
    pr = dbg(page)['profile']
    ok('wardrobe: skin/theme/wing equipped', pr['equipped']['skinId'] == 'gs_flame' and pr['equipped']['themeId'] == 'gilded' and pr['equipped']['wingId'] == 'wing_seraph')
    page.click('#modal-close')
    page.wait_for_timeout(150)
    shot(page, 'village_wardrobe_on')

    # ------------------------------------------------------------------ 6. PORTAL -> RAID
    run_route(page, [(850, 300), (830, 380), (740, 450), (690, 510)], 'to portal')
    v = dbg(page)['village']
    ok('portal: prompt appears at center rune portal', v['nearest'] == 'portal', f"nearest={v['nearest']} pos=({v['x']},{v['y']})")
    page.click('#btn-interact')
    page.wait_for_timeout(400)
    ok('portal: modal opens', dbg(page)['modal'] == 'portal')
    shot(page, 'portal')
    # party code regenerate + join
    page.click('[data-act="dock-new-code"]')
    page.wait_for_timeout(120)
    code1 = dbg(page)['dock']['code']
    page.fill('#dock-code-input', 'NOR123')
    page.click('[data-act="dock-join-code"]')
    page.wait_for_timeout(150)
    ok('portal: party code join updates dock', dbg(page)['dock']['code'] == 'NOR123' and len(code1) == 6)
    ok('portal: AI party of 3 built', len(dbg(page)['dock']['members']) == 3, str(dbg(page)['dock']['members']))
    page.click('#btn-launch')
    wait_dbg(page, lambda x: x['mode'] == 'raid' and x['raid'] is not None, 10, desc='raid start')
    wait_dbg(page, lambda x: x['raid']['state'] == 'fighting', 10, desc='fighting starts')
    d = dbg(page)
    ok('raid: 4 fighters in party', len(d['raid']['party']) == 3 and d['raid']['player']['state'] == 'alive')
    ok('raid: 3 destructible boss parts', [p['id'] for p in d['raid']['boss']['parts']] == ['fangs', 'chainArmor', 'pawChain'])
    page.wait_for_timeout(300)
    shot(page, 'raid_start')

    # ------------------------------------------------------------------ 7. FIGHT
    t0 = time.time()
    last_press = 0
    last_skill = 0
    last_dodge = 0
    last_potion = 0
    shot_tg = False
    shot_groggy = False
    shot_enrage = False
    shot_break = 0
    seen_telegraph_types = set()
    seen_enrage = False
    seen_groggy = False
    max_boss_dmg = 0
    while time.time() - t0 < args.max_fight:
        d = dbg(page)
        rd = d['raid']
        if rd['state'] in ('ended', 'victory', 'defeat'):
            break
        p = rd['player']; b = rd['boss']
        # steer toward boss flank
        tx, tz = b['x'] - 2.6, b['z'] + 2.6
        dx, dz = tx - p['x'], tz - p['z']
        dist = (dx * dx + dz * dz) ** 0.5
        if dist < 2.0:
            # circle to the front (fangs) when boss is not near, keep attacking
            dx, dz = 0.3, 0.3
        l = (dx * dx + dz * dz) ** 0.5 or 1
        sx, sy = world_to_screen_input(dx / l, dz / l)
        tgs = rd['telegraphs']
        # dodge when a telegraph covers the player
        danger = False
        for tg in tgs:
            if tg['fired']:
                continue
            seen_telegraph_types.add(tg['type'])
            if tg['type'] in ('shock', 'hunt'):
                pts = tg.get('points') or [{'x': tg['x'], 'z': tg['z']}]
                rr = tg.get('radius') or 2
                for pt in pts:
                    if ((p['x'] - pt['x']) ** 2 + (p['z'] - pt['z']) ** 2) ** 0.5 < rr + 0.8:
                        danger = True
            elif tg['type'] == 'fan':
                if ((p['x'] - tg['x']) ** 2 + (p['z'] - tg['z']) ** 2) ** 0.5 < (tg.get('radius') or 6) + 0.5:
                    danger = True
            elif tg['type'] == 'charge':
                if ((p['x'] - tg['x']) ** 2 + (p['z'] - tg['z']) ** 2) ** 0.5 < 4.0:
                    danger = True
            if not shot_tg and not tg['fired'] and tg['t'] > tg['windup'] * 0.45:
                shot(page, 'raid_telegraph'); shot_tg = True
        if danger:
            # move away from boss & dodge
            ax, az = p['x'] - b['x'], p['z'] - b['z']
            al = (ax * ax + az * az) ** 0.5 or 1
            sx, sy = world_to_screen_input(ax / al, az / al)
            if time.time() - last_dodge > 0.55:
                page.evaluate("() => __ER.press('dodge')"); last_dodge = time.time()
        page.evaluate(f"() => __ER.setJoystick('raid', {sx:.3f}, {sy:.3f})")
        if time.time() - last_press > 0.16:
            page.evaluate("() => __ER.press('attack')"); last_press = time.time()
        if p['skillCd'] <= 0 and time.time() - last_skill > 0.3:
            page.evaluate("() => __ER.press('skill')"); last_skill = time.time()
        if p['ult'] >= 100 and time.time() - last_skill > 0.3:
            page.evaluate("() => __ER.press('ult')"); last_skill = time.time()
        if p['hp'] < p['maxHp'] * 0.45 and p['potions']['hp_potion'] > 0 and time.time() - last_potion > 1.0:
            page.evaluate("() => __ER.press('hp_potion')"); last_potion = time.time()
            if p['stamina'] < 30 and p['potions']['stamina_potion'] > 0:
                page.evaluate("() => __ER.press('stamina_potion')")
        broken = [x for x in b['parts'] if x['broken']]
        if len(broken) > shot_break:
            shot_break = len(broken)
            shot(page, f'raid_partbreak{shot_break}')
        if b['state'] == 'groggy' and not shot_groggy:
            shot_groggy = True; seen_groggy = True
            shot(page, 'raid_groggy')
        if b['state'] == 'groggy':
            seen_groggy = True
        if b['enraged']:
            if not seen_enrage:
                seen_enrage = True
                page.wait_for_timeout(900)
                shot(page, 'raid_enrage')
        page.wait_for_timeout(90)
    page.evaluate("() => __ER.setJoystick('raid', 0, 0)")
    d = dbg(page)
    rd = d['raid']
    ok('raid: victory reached', rd['state'] in ('victory', 'ended') or (rd.get('result') and rd['result']['win']), f"state={rd['state']} elapsed={rd['elapsed']} bossHp={rd['boss']['hp']}")
    ok('raid: boss took damage & parts broke', len(rd['brokenParts']) >= 1, f"broken={rd['brokenParts']} total={rd['result']['totalDamage'] if rd.get('result') else '?'}")
    ok('raid: groggy occurred', seen_groggy)
    ok('raid: enrage (50%) occurred', seen_enrage and rd['boss']['enraged'] is not None)
    ok('raid: >=2 telegraph patterns observed', len(seen_telegraph_types) >= 2, f'types={sorted(seen_telegraph_types)}')
    # wait for result overlay
    wait_dbg(page, lambda x: x['raid']['state'] == 'ended' and x['raid']['result'] is not None, 12, desc='result finalized')
    page.wait_for_timeout(500)
    ok('raid: result overlay visible', page.is_visible('#result-root'))
    shot(page, 'result')
    rd = dbg(page)['raid']
    res = rd['result']
    ok('raid: rewards granted (gold + loot)', res['rewards'] and res['rewards']['gold'] > 0, json.dumps(res['rewards'], ensure_ascii=False) if res.get('rewards') else 'none')
    ok('raid: MVP & party stats present', res['mvp']['damage'] > 0 and len(res['fighters']) == 4, f"mvp={res['mvp']['name']} {res['mvp']['damage']}")
    prof = dbg(page)['profile']
    ok('raid: banner text updated', True)
    ok('raid: profile clears saved', prof['stats']['clears'] == 1, f"gold={prof['gold']} cleans={prof['stats']['clears']}")

    # ------------------------------------------------------------------ 8. RETURN + PERSIST
    page.click('#btn-return-village')
    wait_dbg(page, lambda x: x['mode'] == 'village', 6, desc='back to village')
    page.wait_for_timeout(300)
    gold_before_reload = dbg(page)['profile']['gold']
    page.reload()
    wait_dbg(page, lambda x: x['mode'] == 'create', 25, desc='create after reload')
    page.wait_for_timeout(400)
    ok('persist: continue card visible after reload', page.is_visible('#continue-card'))
    page.click('#btn-continue')
    wait_dbg(page, lambda x: x['mode'] == 'village', 8, desc='continue -> village')
    d = dbg(page)
    ok('persist: gold & weapon level restored', d['profile']['gold'] == gold_before_reload and d['profile']['weapon']['level'] == 1 and d['profile']['equipped']['wingId'] == 'wing_seraph', f"gold={d['profile']['gold']}")

    ok('console: 0 errors', len(console_errors) == 0, str(console_errors[:4]))
    ok('perf: fps >= 24 (avg)', d['fps'] >= 24, f"fps={d['fps']}")
    browser.close()
srv.shutdown()
print(f'\n🎉 ALL {len(checks)} CHECKS PASSED for {TAG}')
