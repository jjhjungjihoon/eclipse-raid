import os, sys, time, threading, functools, json, http.server

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SHOTS = os.path.join(ROOT, 'e2e', 'shots')
os.makedirs(SHOTS, exist_ok=True)


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()


def start_server(port, directory):
    handler = functools.partial(QuietHandler, directory=directory)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', port), handler)
    t = threading.Thread(target=srv.serve_forever, daemon=True)
    t.start()
    return srv


def launch(pw, width=1280, height=720):
    browser = pw.chromium.launch(headless=True, args=[
        '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required',
        '--enable-unsafe-swiftshader', '--force-device-scale-factor=1',
    ])
    ctx = browser.new_context(viewport={'width': width, 'height': height}, device_scale_factor=1)
    page = ctx.new_page()
    errors = []
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.on('pageerror', lambda e: errors.append('PAGEERROR: ' + str(e)))
    return browser, ctx, page, errors


def dbg(page):
    return page.evaluate('() => window.__ER ? window.__ER.debug() : null')


def wait_dbg(page, pred, timeout=30, interval=0.12, desc=''):
    t0 = time.time()
    last = None
    while time.time() - t0 < timeout:
        last = dbg(page)
        if last and pred(last):
            return last
        page.wait_for_timeout(int(interval * 1000))
    raise TimeoutError(f'wait_dbg timeout ({desc}) last={json.dumps(last, ensure_ascii=False)[:900]}')
