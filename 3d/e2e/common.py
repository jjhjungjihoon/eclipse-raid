import os, sys, time, threading, functools, json
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, 'dist')
DOWNLOADS = '/workspace/downloads'
SHOTS = '/workspace/eclipse-raid-3d/e2e/shots'
os.makedirs(SHOTS, exist_ok=True)

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

def start_server(port=4173, directory=DIST):
    handler = functools.partial(QuietHandler, directory=directory)
    srv = ThreadingHTTPServer(('127.0.0.1', port), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv

def launch(pw, width=1280, height=720):
    browser = pw.chromium.launch(headless=True, args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist', '--enable-webgl', '--disable-dev-shm-usage',
        '--autoplay-policy=no-user-gesture-required',
    ])
    ctx = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1)
    page = ctx.new_page()
    errors, warnings = [], []
    page.on('console', lambda m: (errors if m.type == 'error' else warnings).append(m.text) if m.type in ('error',) else None)
    page.on('pageerror', lambda e: errors.append('PAGEERROR: ' + str(e)))
    return browser, ctx, page, errors

def wait_dbg(page, pred, timeout=30, interval=0.15, desc=''):
    t0 = time.time()
    last = None
    while time.time() - t0 < timeout:
        last = page.evaluate('() => window.__ER ? window.__ER.debug() : null')
        if last and pred(last):
            return last
        page.wait_for_timeout(int(interval * 1000))
    raise TimeoutError(f'wait_dbg timeout ({desc}) last={json.dumps(last, ensure_ascii=False)[:800]}')
