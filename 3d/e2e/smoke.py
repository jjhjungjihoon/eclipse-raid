import sys, os, json, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from playwright.sync_api import sync_playwright

srv = start_server(4173)
with sync_playwright() as pw:
    browser, ctx, page, errors = launch(pw)
    page.goto('http://127.0.0.1:4173/', wait_until='load')
    page.wait_for_function('() => window.__ER && window.__ER.mode === "create"', timeout=30000)
    page.wait_for_timeout(1500)
    dbg = page.evaluate('() => window.__ER.debug()')
    print('MODE', dbg['mode'], 'SCREEN', dbg['screen'], 'WEBGL', dbg['webgl'])
    print('STUDIO CHAR', json.dumps(dbg['studioChar'], ensure_ascii=False)[:400])
    print('RENDER', dbg['renderInfo'])
    page.screenshot(path=os.path.join(SHOTS, 'smoke_create.png'))
    print('ERRORS', len(errors), errors[:5])
    browser.close()
srv.shutdown()
