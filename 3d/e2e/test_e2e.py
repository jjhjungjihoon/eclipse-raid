# ⚔️ Eclipse Raid 3D — Playwright headless (SwiftShader WebGL) E2E acceptance test
# ① 캐릭터 생성 → ② 3D 마을 광장 보행(좌표·관절 각도) → ③ 대장간/상점/옷장 → ④ 선착장 파티코드·출격 → ⑤ 3D 전투 → 클리어·보상·마을 귀환 → 콘솔 에러 0
import sys, os, json, time, math, re
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

VW, VH = int(os.environ.get('VW', '640')), int(os.environ.get('VH', '360'))
T0 = time.time()
def log(*a): print(f'[{time.time()-T0:6.1f}s]', *a, flush=True)
def dbg(page): return page.evaluate('() => window.__ER.debug()')
def check(cond, msg):
    if not cond: raise AssertionError('CHECK FAILED: ' + msg)
    log('  ✔', msg)

def walk_to(page, tx, tz, tol=1.05, max_real=14.0, sample=False):
    joy = page.locator('#v-joy').bounding_box()
    cx, cy = joy['x'] + joy['width'] / 2, joy['y'] + joy['height'] / 2
    rad = joy['width'] * 0.34
    page.mouse.move(cx, cy); page.mouse.down()
    t0 = time.time(); samples = []
    while time.time() - t0 < max_real:
        d0 = dbg(page); v = d0['village']
        dx, dz = tx - v['x'], tz - v['z']; d = math.hypot(dx, dz)
        if sample:
            samples.append(v['char'])
        if d < tol: break
        yaw = v['camYaw']
        wx, wz = dx / d, dz / d
        mx = wx * math.cos(yaw) - wz * math.sin(yaw)
        my = -wx * math.sin(yaw) - wz * math.cos(yaw)
        page.mouse.move(cx + mx * rad, cy - my * rad, steps=2)
        page.wait_for_timeout(90)
    page.mouse.up(); page.wait_for_timeout(220)
    return dbg(page)['village'], samples

def range_of(vals):
    return max(vals) - min(vals) if vals else 0

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw, VW, VH)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(900)

    # ================= ① 캐릭터 생성 =================
    log('① 캐릭터 생성 화면')
    d = dbg(page)
    check(d['screen'] == 'create' and d['mode'] == 'create', '캐릭터 생성 화면 표시')
    check(d['webgl'] == 'webgl2', f"WebGL2 렌더링 ({d['webgl']})")
    cards = page.locator('.class-card').count()
    check(cards == 6, f'6직업 카드 렌더링 ({cards}개)')
    imgs_ok = page.evaluate("() => [...document.querySelectorAll('.class-card img, #avatar-img')].every(i => i.complete && i.naturalWidth > 0)")
    check(imgs_ok, '2D 아바타 이미지 로드 완료')
    # 직업 변경 → 3D 프리뷰 반영
    page.click('.class-card[data-class="mage"]'); page.wait_for_timeout(300)
    check(dbg(page)['studioChar']['classId'] == 'mage', '직업 변경 → 3D 프리뷰 mage 반영')
    page.click('.class-card[data-class="archer"]'); page.wait_for_timeout(250)
    check(dbg(page)['studioChar']['classId'] == 'archer', '직업 변경 → 3D 프리뷰 archer 반영')
    page.click('#gender-seg [data-gender="m"]'); page.wait_for_timeout(250)
    check(dbg(page)['studioChar']['gender'] == 'm', '성별 변경 → 3D 프리뷰 남성 반영')
    # 최종: 대검 여전사 + 이름
    page.click('.class-card[data-class="greatsword"]'); page.wait_for_timeout(200)
    page.click('#gender-seg [data-gender="f"]'); page.wait_for_timeout(200)
    page.fill('#input-name', '울프하트'); page.wait_for_timeout(150)
    d = dbg(page)
    check(d['studioChar']['classId'] == 'greatsword' and d['studioChar']['gender'] == 'f' and d['draft']['name'] == '울프하트', '최종 선택: 대검 여전사 · 울프하트')
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(600)
    d = dbg(page)
    check(d['profile']['name'] == '울프하트' and d['profile']['classId'] == 'greatsword' and d['profile']['gender'] == 'f', '프로필 생성 완료 (이름/직업/성별)')
    check(d['profile']['gold'] == 1800 and d['profile']['loot']['fang'] == 3, '초기 지원금·전리품 지급')
    check(d['village']['char']['classId'] == 'greatsword', '마을에 3D 플레이어 캐릭터 스폰')

    # ================= ② 3D 마을 광장 보행 =================
    log('② 3D 마을 광장 보행 (조이스틱)')
    v0 = d['village']; idle_joints = d['village']['char']['joints']
    check(v0['char']['state'] == 'idle', '스폰 직후 idle 상태')
    # 실제 조이스틱 pointer 드래그로 대장간(-5.3, -3.2)까지 보행하며 관절 샘플링
    v_forge, samples = walk_to(page, -5.3, -3.2, tol=1.15, sample=True)
    moved = math.hypot(v_forge['x'] - v0['x'], v_forge['z'] - v0['z'])
    check(moved > 3.5, f'조이스틱 이동: ({v0["x"]:.2f},{v0["z"]:.2f}) → ({v_forge["x"]:.2f},{v_forge["z"]:.2f}) · {moved:.2f}m 이동')
    check(v_forge['nearest'] == 'forge', '대장간 거점에 도착 → 상호작용 프롬프트 활성 (nearest=forge)')
    legL = [s['joints']['legL'] for s in samples]; legR = [s['joints']['legR'] for s in samples]
    armL = [s['joints']['armL'] for s in samples]; armR = [s['joints']['armR'] for s in samples]
    bodyY = [s['joints']['bodyY'] for s in samples]
    check(range_of(legL) > 0.5 and range_of(legR) > 0.5, f'걷기 중 양다리 관절 각도 변화 (legL Δ{range_of(legL):.2f}, legR Δ{range_of(legR):.2f})')
    check(range_of(armL) > 0.25 or range_of(armR) > 0.25, f'걷기 중 양팔 교차 스윙 (armL Δ{range_of(armL):.2f}, armR Δ{range_of(armR):.2f})')
    check(range_of(bodyY) > 0.02, f'걷기 상하 바운스 (bodyY Δ{range_of(bodyY):.3f})')
    check(abs(legL[samples.index(max(samples, key=lambda s: s['joints']['legL']))] - legL[samples.index(min(samples, key=lambda s: s['joints']['legL']))]) > 0.3, '다리 관절이 실제로 움직임')
    # 카메라 드래그 회전
    yaw0 = v_forge['camYaw']
    tb = page.locator('#touch-layer').bounding_box()
    cxp, cyp = tb['x'] + tb['width'] * 0.72, tb['y'] + tb['height'] * 0.4
    page.mouse.move(cxp, cyp); page.mouse.down(); page.mouse.move(cxp - 140, cyp, steps=6); page.mouse.up()
    page.wait_for_timeout(200)
    check(abs(dbg(page)['village']['camYaw'] - yaw0) > 0.2, '우측 화면 드래그 → 3D 카메라 회전')
    # 카메라 원복
    page.mouse.move(cxp, cyp); page.mouse.down(); page.mouse.move(cxp + 140, cyp, steps=6); page.mouse.up(); page.wait_for_timeout(200)

    # ================= ③-1 대장간 =================
    log('③ 대장간 — 제작/강화')
    page.click('#btn-interact'); page.wait_for_timeout(350)
    check(page.is_visible('#modal-root') and page.inner_text('#modal-title') == '대장간', '대장간 모달 열림')
    check(dbg(page)['modal'] == 'forge', 'modal=forge')
    page.click('[data-act="craft-weapon"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    check(p['weapon']['crafted'] is True and p['gold'] == 1100, f"직업 전용 무기 제작 (골드 1800→{p['gold']})")
    page.click('[data-act="enhance-weapon"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    check(p['weapon']['level'] == 1 and p['gold'] == 850, f"무기 강화 +1 (골드 →{p['gold']})")
    page.click('[data-act="craft-armor"][data-id="chest"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    check(p['armors']['chest']['crafted'] is True and p['armors']['chest']['level'] == 0, '공용 방어구(흉갑) 제작')
    toast = page.inner_text('#modal-toast')
    check('제작 완료' in toast, f'대장간 결과 토스트: "{toast}"')
    page.click('#modal-close'); page.wait_for_timeout(250)
    check(page.is_hidden('#modal-root'), '대장간 모달 닫기')

    # ================= ③-2 잡화상점 =================
    log('③ 잡화상점 — 구매')
    v_shop, _ = walk_to(page, 5.3, -3.2)
    check(v_shop['nearest'] == 'shop', f"잡화상점 도착 (nearest={v_shop['nearest']})")
    page.click('#btn-interact'); page.wait_for_timeout(300)
    check(page.inner_text('#modal-title') == '잡화상점', '잡화상점 모달 열림')
    gold_before = dbg(page)['profile']['gold']
    hp_before = dbg(page)['profile']['potions']['hp_potion']
    page.click('[data-act="buy"][data-id="hp_potion"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    check(p['potions']['hp_potion'] == hp_before + 1 and p['gold'] == gold_before - 120, f"체력 포션 구매 ({hp_before}→{p['potions']['hp_potion']}, 골드 -120)")
    page.click('[data-act="buy"][data-id="stamina_potion"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    check(p['potions']['stamina_potion'] == 3 and p['gold'] == 150, f"스태미나 물약 구매 (2→{p['potions']['stamina_potion']}, 골드 →{p['gold']})")
    check(page.locator('[data-act="buy"][data-id="feather"]').is_disabled(), f"골드 부족(150 < 280) 시 부활 깃털 구매 버튼 비활성화")
    page.click('#modal-close'); page.wait_for_timeout(250)

    # ================= ③-3 옷장 =================
    log('③ 옷장 — 스킨/테마/날개 장착 → 3D 즉시 반영')
    v_ward, _ = walk_to(page, -5.3, 3.6)
    check(v_ward['nearest'] == 'wardrobe', f"옷장 도착 (nearest={v_ward['nearest']})")
    page.click('#btn-interact'); page.wait_for_timeout(300)
    check(page.inner_text('#modal-title') == '옷장', '옷장 모달 열림')
    page.click('[data-act="equip-theme"][data-id="crimson"]'); page.wait_for_timeout(200)
    page.click('[data-act="equip-wing"][data-id="wing_seraph"]'); page.wait_for_timeout(200)
    page.click('[data-act="equip-skin"][data-id="gs_frost"]'); page.wait_for_timeout(250)
    p = dbg(page)['profile']
    look = dbg(page)['village']['char']['look']
    check(p['equipped']['themeId'] == 'crimson' and look['theme'] == 'crimson', '갑옷 컬러 테마 변경 → 3D 반영')
    check(p['equipped']['wingId'] == 'wing_seraph' and look['wing'] == 'wing_seraph', '날개(세라핌) 장착 → 3D 반영')
    check(p['equipped']['skinId'] == 'gs_frost' and look['skin'] == 'gs_frost', '무기 스킨(서리결의 대검) 장착 → 3D 반영')
    page.click('#modal-close'); page.wait_for_timeout(250)

    # ================= ④ 선착장 — 파티 코드 & 출격 =================
    log('④ 선착장 — 파티 코드 시뮬레이션 & 4인 AI 파티 출격')
    v_dock, _ = walk_to(page, 0, -6.4)
    check(v_dock['nearest'] == 'dock', f"선착장 도착 (nearest={v_dock['nearest']})")
    page.click('#btn-interact'); page.wait_for_timeout(300)
    check(page.inner_text('#modal-title') == '선착장', '선착장 모달 열림')
    check(page.locator('.party-slot').count() == 4, '파티 슬롯 4개 (나 + AI 3인)')
    code0 = dbg(page)['dock']['code']
    check(re.match(r'^[A-Z0-9]{6}$', code0) is not None, f'파티 코드 발급 형식 (6자리: {code0})')
    page.click('[data-act="dock-new-code"]'); page.wait_for_timeout(250)
    code1 = dbg(page)['dock']['code']
    check(code1 != code0 and re.match(r'^[A-Z0-9]{6}$', code1) is not None, f'새 파티 코드 발급 ({code0}→{code1})')
    page.fill('#dock-code-input', 'RAID99'); page.click('[data-act="dock-join-code"]'); page.wait_for_timeout(300)
    d = dbg(page)
    check(d['dock']['code'] == 'RAID99' and len(d['dock']['members']) == 3, f"코드 'RAID99' 합류 → AI 동료 구성 갱신 {d['dock']['members']}")
    page.click('#btn-launch')
    page.wait_for_function('() => window.__ER.mode === "raid" && window.__ER.raid', timeout=10000)
    page.wait_for_function("() => window.__ER.debug().raid && window.__ER.debug().raid.state === 'fighting'", timeout=30000)
    page.wait_for_timeout(300)
    d = dbg(page)['raid']
    check(len(d['party']) == 3 and len(d['party']) + 1 == 4, f"4인 파티 출격: {[p['name'] for p in d['party']]}")
    check(d['fenrir']['mode'] in ('idle', 'run', 'bite', 'slam', 'howl', 'stun', 'groggy', 'hunt'), f"펜리르 3D 모델 등장 (mode={d['fenrir']['mode']}, joints={list(d['fenrir']['joints'].keys())})")
    check(len(d['fenrir']['joints']) >= 8 and len(d['fenrir']['parts']) == 3, '펜리르 관절(목·머리·턱·4다리·몸통) & 부위 3곳 존재')

    # ================= ⑤ 3D 레이드 전투 =================
    log('⑤ 3D 전투 — 이동·공격·회피·스킬·궁극기·장판·피해 수치·부활')
    joy = page.locator('#r-joy').bounding_box()
    jcx, jcy = joy['x'] + joy['width'] / 2, joy['y'] + joy['height'] / 2
    jrad = joy['width'] * 0.34
    def raid_joy_world(wx, wz):
        r = dbg(page)['raid']; yaw = page.evaluate('() => window.__ER.raid.cam.yaw')
        mx = wx * math.cos(yaw) - wz * math.sin(yaw); my = -wx * math.sin(yaw) - wz * math.cos(yaw)
        return mx, my
    # --- 이동 (실제 pointer 드래그) + 관절 샘플 ---
    start_rd = dbg(page)['raid']
    px0, pz0 = start_rd['player']['x'], start_rd['player']['z']
    page.mouse.move(jcx, jcy); page.mouse.down()
    walk_samples = []; t_walk = time.time()
    while time.time() - t_walk < 6.0:
        rd = dbg(page)['raid']
        px, pz = rd['player']['x'], rd['player']['z']; bx, bz = rd['boss']['x'], rd['boss']['z']
        dx, dz = bx - px, bz - pz; dist = math.hypot(dx, dz)
        walk_samples.append(rd['player']['char'])
        if dist < 4.2: break
        mx, my = raid_joy_world(dx / dist, dz / dist)
        page.mouse.move(jcx + mx * jrad, jcy - my * jrad, steps=2)
        page.wait_for_timeout(90)
    page.mouse.up(); page.wait_for_timeout(150)
    rd = dbg(page)['raid']
    moved_r = math.hypot(rd['player']['x'] - px0, rd['player']['z'] - pz0)
    check(moved_r > 2.0, f"레이드 이동: ({px0:.2f},{pz0:.2f}) → ({rd['player']['x']:.2f},{rd['player']['z']:.2f}) · {moved_r:.2f}m")
    rleg = [s['joints']['legL'] for s in walk_samples]; rarm = [s['joints']['armR'] for s in walk_samples]
    check(range_of(rleg) > 0.5 and (range_of(rarm) > 0.2 or range_of([s['joints']['armL'] for s in walk_samples]) > 0.2), f"레이드 이동 중 3D 관절 걷기 애니메이션 (legL Δ{range_of(rleg):.2f}, armR Δ{range_of(rarm):.2f})")

    # --- 공격 콤보 + 피해 수치 ---
    boss_hp0 = rd['boss']['hp']
    atk_actions = 0; max_float = 0
    for i in range(5):
        page.locator('#btn-attack').dispatch_event('pointerdown')
        page.wait_for_timeout(200)
        rd = dbg(page)['raid']
        if rd['player']['char']['action'] == 'attack': atk_actions += 1
        max_float = max(max_float, rd['floatingCount'])
        # keep close to boss
        px, pz = rd['player']['x'], rd['player']['z']; bx, bz = rd['boss']['x'], rd['boss']['z']
        dist = math.hypot(bx - px, bz - pz)
        if dist > 4.4:
            mx, my = raid_joy_world((bx - px) / dist, (bz - pz) / dist)
            page.mouse.move(jcx, jcy); page.mouse.down(); page.mouse.move(jcx + mx * jrad, jcy - my * jrad, steps=2); page.wait_for_timeout(160); page.mouse.up()
    page.wait_for_timeout(300)
    rd = dbg(page)['raid']
    check(atk_actions >= 2, f'공격 버튼 → 3D 공격 모션 재생 ({atk_actions}회 관측)')
    check(rd['boss']['hp'] < boss_hp0, f"공격 적중 → 보스 HP {boss_hp0}→{rd['boss']['hp']}")
    check(max_float >= 1 or rd['floatingCount'] >= 1, f'피해 수치 플로팅 텍스트 표시 (관측 {max(max_float, rd["floatingCount"])}개)')

    # --- 회피 구르기 ---
    st0 = rd['player']['stamina']; pos_d0 = (rd['player']['x'], rd['player']['z'])
    page.mouse.move(jcx, jcy); page.mouse.down(); page.mouse.move(jcx - jrad * 0.9, jcy, steps=2)
    page.wait_for_timeout(120)
    st_before_dodge = dbg(page)['raid']['player']['stamina']
    page.locator('#btn-dodge').dispatch_event('pointerdown')
    page.wait_for_timeout(140)
    rd = dbg(page)['raid']
    dodge_action = rd['player']['char']['action']
    page.mouse.up(); page.wait_for_timeout(350)
    check(dodge_action == 'dodge', f'회피 버튼 → 구르기 3D 모션 (action={dodge_action})')
    check(rd['player']['stamina'] < st_before_dodge - 15 or st_before_dodge < st0, f"회피 스태미나 소모 ({st_before_dodge:.0f}→{rd['player']['stamina']:.0f})")
    # --- 스킬 ---
    rd = dbg(page)['raid']
    if rd['player']['skillCd'] > 0: page.wait_for_timeout(int(rd['player']['skillCd'] * 1100) + 100)
    # move close to boss so skill lands
    px, pz = rd['player']['x'], rd['player']['z']; bx, bz = rd['boss']['x'], rd['boss']['z']; dist = math.hypot(bx - px, bz - pz)
    if dist > 4.2:
        mx, my = raid_joy_world((bx - px) / dist, (bz - pz) / dist)
        page.mouse.move(jcx, jcy); page.mouse.down(); page.mouse.move(jcx + mx * jrad, jcy - my * jrad, steps=2); page.wait_for_timeout(450); page.mouse.up()
    # software renderer can stretch the dodge animation: wait until the player can act before casting
    page.wait_for_function("() => { const p = window.__ER.raid && window.__ER.raid.player; return p && (!p.act || (p.act.type !== 'dodge' && !(p.act.type === 'attack' && p.act.t < p.act.def.windup))); }", timeout=8000)
    rd = dbg(page)['raid']; hp_before_skill = rd['boss']['hp']
    page.locator('#btn-skill').dispatch_event('pointerdown')
    # software WebGL can run below real time: wait for the skill's wind-up to land instead of a fixed sleep
    try:
        page.wait_for_function(f"() => {{ const d = window.__ER.debug().raid; return d && d.boss.hp < {hp_before_skill}; }}", timeout=9000)
    except Exception:
        pass
    page.wait_for_timeout(150)
    rd = dbg(page)['raid']
    check(rd['player']['skillCd'] > 0 and rd['boss']['hp'] < hp_before_skill, f"스킬(대지 가르기) 발동 → 쿨다운 {rd['player']['skillCd']}s, 보스 HP {hp_before_skill}→{rd['boss']['hp']}")

    # --- 본격 전투 루프: 장판 관찰, 피격/포션, 궁극기, 부활, 클리어 ---
    log('⑤ 전투 루프 시작 (장판·궁극기·부활·클리어까지)')
    tele_seen = set(); tele_fired = set(); max_tele = 0
    took_hit = False; potion_used = False; ult_used = False; revive_seen = False; downed_seen = False; part_break_seen = False
    dropped = False
    t_fight = time.time(); la = 0; lu = 0; ls = 0; last_print = 0
    while time.time() - t_fight < 250:
        rd = dbg(page)['raid']
        if rd is None: break
        if rd['result'] is not None: break
        if rd['state'] != 'fighting':
            page.wait_for_timeout(120); continue
        pl = rd['player']; boss = rd['boss']
        px, pz = pl['x'], pl['z']; bx, bz = boss['x'], boss['z']; dx, dz = bx - px, bz - pz; dist = math.hypot(dx, dz)
        tgs = rd['telegraphs']
        max_tele = max(max_tele, len(tgs))
        for tg in tgs:
            if tg['fired']: tele_fired.add(tg['type'])
            else: tele_seen.add(tg['type'])
        if any(p['broken'] for p in boss['parts']): part_break_seen = True
        if pl['state'] == 'downed' or any(p['state'] == 'downed' for p in rd['party']): downed_seen = True
        if rd['brokenParts'] and len(rd['brokenParts']) > 0: part_break_seen = True
        if pl['state'] == 'alive' and pl['hp'] < pl['maxHp']: took_hit = True
        # threat avoidance (like a player)
        wx, wz = 0.0, 0.0
        threat = None
        for tg in tgs:
            if tg['fired']: continue
            if tg['type'] == 'shock':
                if math.hypot(px - tg['x'], pz - tg['z']) < 5.6: threat = (px - tg['x'] + 0.01, pz - tg['z'] + 0.01)
            elif tg['type'] == 'fan':
                if math.hypot(px - tg['x'], pz - tg['z']) < 7.0: threat = (-(pz - tg['z']) + 0.01, (px - tg['x']) + 0.01)
            elif tg['type'] == 'charge':
                if math.hypot(px - tg['x'], pz - tg['z']) < 12: threat = (-(pz - tg['z']) + 0.01, (px - tg['x']) + 0.01)
            elif tg['type'] == 'hunt':
                for pt in (tg.get('points') or [{'x': tg['x'], 'z': tg['z']}]):
                    if math.hypot(px - pt['x'], pz - pt['z']) < 3.2: threat = (px - pt['x'] + 0.01, pz - pt['z'] + 0.01)
        if threat:
            l = math.hypot(threat[0], threat[1]) or 1; wx, wz = threat[0] / l, threat[1] / l
        elif dist > 4.3:
            wx, wz = dx / dist, dz / dist
        mx, my = raid_joy_world(wx, wz)
        page.mouse.move(jcx, jcy); page.mouse.down(); page.mouse.move(jcx + mx * jrad, jcy - my * jrad, steps=2)
        page.wait_for_timeout(70)
        page.mouse.up()
        # potion test once when hurt
        if took_hit and not potion_used and pl['state'] == 'alive' and pl['hp'] < pl['maxHp'] * 0.92 and pl['potions']['hp_potion'] > 0:
            hp_b = pl['hp']; cnt_b = pl['potions']['hp_potion']
            page.locator('#btn-pot-hp').dispatch_event('pointerdown'); page.wait_for_timeout(150)
            rd2 = dbg(page)['raid']['player']
            if rd2['potions']['hp_potion'] == cnt_b - 1 and rd2['hp'] > hp_b:
                potion_used = True
                log(f'  · 체력 포션 사용: HP {hp_b}→{rd2["hp"]} (보유 {cnt_b}→{rd2["potions"]["hp_potion"]})')
        if pl['state'] == 'alive':
            if pl['ult'] >= 100 and time.time() - lu > 1.0:
                page.locator('#btn-ult').dispatch_event('pointerdown'); lu = time.time(); ult_used = True
            elif pl['skillCd'] <= 0 and dist < 4.8 and time.time() - ls > 0.8:
                page.locator('#btn-skill').dispatch_event('pointerdown'); ls = time.time()
            elif dist < 4.7 and time.time() - la > 0.24:
                page.locator('#btn-attack').dispatch_event('pointerdown'); la = time.time()
        if time.time() - last_print > 12:
            last_print = time.time()
            log(f"  · t={rd['elapsed']}s boss={boss['hp']}/{boss['maxHp']} {boss['state']}{' enraged' if boss['enraged'] else ''} player={pl['hp']}/{pl['maxHp']}({pl['state']}) ult={pl['ult']} party={[(p['name'],p['state'],p['hp']) for p in rd['party']]} tele={sorted(tele_seen|tele_fired)}")
    # 결과 대기
    for _ in range(120):
        rd = dbg(page)['raid']
        if rd and rd['result'] is not None: break
        page.wait_for_timeout(200)
    rd = dbg(page)['raid']
    result = rd['result'] if rd else None
    log('전투 종료:', json.dumps(result, ensure_ascii=False)[:400] if result else None)
    check(tele_seen and tele_fired, f'3D 붉은 장판 예고 → 발동 관찰 (예고 {sorted(tele_seen)} / 발동 {sorted(tele_fired)})')
    check(ult_used, '궁극기(게이지 100%) 발동')
    check(result is not None and result['win'] is True, f"레이드 클리어 (elapsed {result['elapsed'] if result else '-'}s, win={result['win'] if result else '-'})")
    check(part_break_seen and len(result['brokenParts']) >= 1, f"부위 파괴: {result['brokenParts']}")
    check(result['rewards'] and result['rewards']['gold'] > 0, f"클리어 보상 골드 {result['rewards']['gold']}, 전리품 {result['rewards']['loot']}")
    check(page.is_visible('#result-root'), f"결과 화면 표시: {page.inner_text('#result-title')}")
    prof_after = dbg(page)['profile']
    check(prof_after['stats']['clears'] == 1 and prof_after['gold'] > 850, f"보상 반영 → 골드 {prof_after['gold']}, 클리어 {prof_after['stats']['clears']}회, 전리품 {prof_after['loot']}")
    log(f'  · 피격={took_hit} 포션사용={potion_used} 다운관찰={downed_seen} 부활 횟수={result.get("revives")}')

    # ================= 마을 귀환 → 대장간 재방문 (순환 루프) =================
    log('⑥ 마을 귀환 & 보상으로 대장간 강화 (순환 루프)')
    page.click('#btn-return-village')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(500)
    d = dbg(page)
    check(d['mode'] == 'village' and d['village']['char']['classId'] == 'greatsword', '마을로 귀환 → 3D 캐릭터 유지')
    check(d['profile']['gold'] == prof_after['gold'] and d['profile']['stats']['clears'] == 1, '보상 프로필 유지')
    v_again, _ = walk_to(page, -5.3, -3.2)
    check(v_again['nearest'] == 'forge', '귀환 후 대장간 재방문')
    page.click('#btn-interact'); page.wait_for_timeout(300)
    lv_before = dbg(page)['profile']['weapon']['level']; gold_b = dbg(page)['profile']['gold']
    page.click('[data-act="enhance-weapon"]'); page.wait_for_timeout(300)
    p = dbg(page)['profile']
    check(p['weapon']['level'] == lv_before + 1 and p['gold'] < gold_b, f"클리어 보상으로 무기 강화 +{p['weapon']['level']} (골드 {gold_b}→{p['gold']})")
    page.click('#modal-close'); page.wait_for_timeout(200)
    # 저장 확인 (localStorage)
    saved = page.evaluate("() => JSON.parse(localStorage.getItem('eclipse-raid-3d-save-v1'))")
    check(saved and saved['weapon']['level'] == p['weapon']['level'] and saved['stats']['clears'] == 1, '프로필 localStorage 저장 확인')

    # ================= 콘솔 에러 0건 =================
    log('콘솔 에러 검사')
    check(len(errors) == 0, f'콘솔 에러 0건 (pageerror/console.error={len(errors)})' + (f' {errors[:3]}' if errors else ''))
    log('🎉 E2E 전체 통과!')
    browser.close()
srv.shutdown()
