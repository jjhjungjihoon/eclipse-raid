import sys, os, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(SHOTS, 'ex_create.png'))
    page.click('#btn-start')
    page.wait_for_function('() => window.__ER.mode === "village"', timeout=10000)
    page.wait_for_timeout(1200)
    page.screenshot(path=os.path.join(SHOTS, 'ex_village.png'))
    d0 = page.evaluate('() => window.__ER.debug()')
    print('VILLAGE START', d0['village']['x'], d0['village']['z'], d0['village']['char']['joints'])
    # joystick drag toward forge
    joy = page.locator('#v-joy').bounding_box()
    cx, cy = joy['x'] + joy['width']/2, joy['y'] + joy['height']/2
    page.mouse.move(cx, cy); page.mouse.down()
    page.mouse.move(cx - 34, cy - 30, steps=5)
    page.wait_for_timeout(600)
    mid = page.evaluate('() => window.__ER.debug()')
    print('MID WALK', mid['village']['x'], mid['village']['z'], mid['village']['char']['joints'])
    page.screenshot(path=os.path.join(SHOTS, 'ex_village_walk.png'))
    page.wait_for_timeout(1100)
    page.mouse.up()
    page.wait_for_timeout(300)
    d1 = page.evaluate('() => window.__ER.debug()')
    print('AFTER WALK', d1['village']['x'], d1['village']['z'], 'nearest', d1['village']['nearest'])
    page.screenshot(path=os.path.join(SHOTS, 'ex_village_near.png'))
    print('ERRORS', len(errors), errors[:5])
    browser.close()
srv.shutdown()
