"""Clicks through the public demo (site/), where the server and PostgreSQL run inside the browser.
Run: npm run build:demo && python3 tests/demo_browser.py   (needs Python playwright and Chrome)"""
import functools, http.server, os, sys, threading, traceback, zlib
from playwright.sync_api import sync_playwright, expect
expect.set_options(timeout=15000)
ROOT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'site')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, p): return super().translate_path(p.replace('/MOAS_NEW', '', 1))
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=ROOT)); threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{srv.server_port}/MOAS_NEW/'
errors = []

def pdf():
    text = zlib.compress(b'BT /F1 14 Tf 72 720 Td (Priya Raman, Python developer) Tj 0 -20 Td (Skills: Python, PyTorch, PostgreSQL, Docker) Tj ET')
    parts = [b'<</Type/Catalog/Pages 2 0 R>>', b'<</Type/Pages/Kids[3 0 R]/Count 1>>', b'<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', b'<</Length %d/Filter/FlateDecode>>stream\n%s\nendstream' % (len(text), text), b'<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>']
    return b'%PDF-1.4\n' + b''.join(b'%d 0 obj%sendobj\n' % (i + 1, x) for i, x in enumerate(parts)) + b'trailer<</Size 6/Root 1 0 R>>\n%%EOF'
PNG = bytes.fromhex('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d49444154789c6360f8cfc0f01f00050001ff89993d1d0000000049454e44ae426082')

def page(b, **k):
    cx = b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True, **k); return cx, tab(cx)
def tab(cx):
    pg = cx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: errors.append(m.text[:300]) if ' - 5' in m.text and 'WARN' not in m.text or 'Not saved' in m.text else None); return pg
def enter(pg, who):
    pg.goto(URL); pg.get_by_role('button', name=who).click(); expect(pg.get_by_role('button', name='Logout')).to_be_visible()
def leave(pg): pg.get_by_role('button', name='Logout').click(); expect(pg.get_by_role('heading', name='Login to MOAS')).to_be_visible()
def menu(pg, name): pg.locator('aside').get_by_role('button', name=name).click()
def api(pg, path): return pg.evaluate("(p) => fetch(p, {headers: {Authorization: 'Bearer ' + localStorage.getItem('moas_auth_token')}}).then(r => r.json())", path)

def test_sign_up(b):
    cx, pg = page(b); pg.goto(URL); pg.get_by_role('button', name='Create Account', exact=True).click()
    def fill(email):
        pg.get_by_role('button', name='Looking for a job').first.click()
        pg.get_by_placeholder('e.g. Priya Sharma').fill('Priya Raman'); pg.get_by_placeholder('e.g. priyasharma24').fill('priya_raman'); pg.get_by_placeholder('candidate@example.com').fill(email); pg.get_by_placeholder('+91 98765 43210').fill('+91 90000 00001')
        pg.get_by_placeholder('Enter 11+ char password').fill('Strong@Pass2026'); pg.get_by_placeholder('Confirm your password').fill('Strong@Pass2026'); box = pg.locator('input[type=checkbox]'); box.check(); pg.locator('button[type=submit]').click()
        code = pg.locator('strong.font-mono').inner_text(); assert len(code) == 6
        pg.locator('input[inputmode=numeric], input[maxlength="1"]').first.click()
        for d in code: pg.keyboard.type(d)
        pg.get_by_role('button', name='Verify').first.click()
    fill('priya@example.com'); expect(pg.get_by_text('Welcome back, Priya')).to_be_visible()
    pg.reload(); expect(pg.get_by_text('Welcome back, Priya')).to_be_visible(); leave(pg)
    pg.get_by_role('button', name='Create Account', exact=True).click(); fill('priya@example.com'); expect(pg.get_by_text('already registered')).to_be_visible()
    # forgotten password, without email
    pg.get_by_role('button', name='Back to Login').click(); pg.get_by_role('button', name='Forgot Password?').click(); d = pg.locator('.fixed').last; d.locator('input').first.fill('priya@example.com'); d.locator('button[type=submit]').click()
    expect(pg.get_by_text('demo cannot send email')).to_be_visible(); assert len(d.locator('input').first.input_value()) == 64; cx.close()

def test_apply_and_hire(b):
    cx, pg = page(b); enter(pg, 'Enter as a job seeker'); menu(pg, 'Resume & CV')
    pg.locator('input[type=file]').first.set_input_files({'name': 'Priya.pdf', 'mimeType': 'application/pdf', 'buffer': pdf()}); expect(pg.get_by_text('Priya.pdf').first).to_be_visible()
    menu(pg, 'Find Jobs'); pg.get_by_placeholder('job title', exact=False).first.fill('Agentic') if False else None
    job = next(j for j in api(pg, '/api/jobs?limit=50')['jobs'] if j['company'] == 'Google DeepMind')
    pg.locator('main input[type=text]').first.fill(job['title'][:18]); pg.keyboard.press('Enter'); pg.get_by_text(job['title']).first.click()
    pg.get_by_role('button', name='Apply').last.click(); pg.locator('textarea').last.fill('I would like to join your team.'); pg.get_by_role('button', name='Submit Application').click()
    expect(pg.get_by_text('Google DeepMind').first).to_be_visible(); pg.wait_for_timeout(2600); menu(pg, 'My Applications'); expect(pg.get_by_text(job['title']).first).to_be_visible()
    apps = api(pg, '/api/applications')['applications']; assert len(apps) == 1 and apps[0]['coverLetter'] == 'I would like to join your team.' and apps[0]['resumeName'] == 'Priya.pdf', apps
    leave(pg); pg.get_by_role('button', name='Enter as an employer').click(); expect(pg.get_by_text('Alex Vance').first).to_be_visible(); expect(pg.get_by_text('Candidate Pipeline (1)')).to_be_visible()
    pg.get_by_text('Cover letter', exact=True).click(); expect(pg.get_by_text('I would like to join your team.')).to_be_visible()
    with pg.expect_download() as d: pg.get_by_role('link', name='Resume').click()
    assert open(d.value.path(), 'rb').read() == pdf()
    pg.locator('select').filter(has_text='Shortlisted').last.select_option('Shortlisted'); pg.wait_for_timeout(800); leave(pg)
    pg.get_by_role('button', name='Enter as a job seeker').click(); menu(pg, 'My Applications'); assert api(pg, '/api/applications')['applications'][0]['status'].lower() == 'shortlisted'; cx.close()

def test_post_job(b):
    cx, pg = page(b); enter(pg, 'Enter as an employer'); before = api(pg, '/api/jobs?limit=50')['total']; menu(pg, 'Post a Job')
    pg.get_by_placeholder('e.g. Senior Machine Learning Engineer').fill('Demo Test Engineer'); pg.get_by_placeholder('Provide a thorough overview', exact=False).fill('Write tests for the demo.')
    pg.get_by_role('button', name='Save as Draft').click(); expect(pg.get_by_text('saved as draft')).to_be_visible(); assert api(pg, '/api/jobs?limit=50')['total'] == before, 'a draft must stay private'
    pg.get_by_role('button', name='Publish Job Opening').click(); expect(pg.get_by_text('published live')).to_be_visible(); pg.wait_for_timeout(500); assert api(pg, '/api/jobs?limit=50')['total'] == before + 1; cx.close()

def test_photo_and_two_tabs(b):
    cx, pg = page(b); enter(pg, 'Enter as a job seeker')
    r = pg.evaluate("""async (hex) => { const f = new FormData(); f.append('photo', new Blob([new Uint8Array(hex.match(/../g).map(x => parseInt(x, 16)))], {type: 'image/png'}), 'me.png');
      return (await fetch('/api/v1/users/photo', {method: 'POST', body: f, headers: {Authorization: 'Bearer ' + localStorage.getItem('moas_auth_token')}})).json() }""", PNG.hex()); assert r['success'], r
    pg.reload(); expect(pg.locator('img[src^="blob:"]').first).to_be_visible()
    two = tab(cx); two.goto(URL); expect(two.get_by_text('Welcome back, Alex')).to_be_visible(); pg.close()
    assert api(two, '/api/auth/me')['user']['email'] == 'candidate@moas.ai', 'the second tab takes over when the first closes'; cx.close()

def test_ai_key(b):
    # A stand-in for Gemini: checks the wiring, not the quality of the answers
    cx, pg = page(b); seen = []
    def gemini(r): seen.append(r.request.headers.get('x-goog-api-key')); r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body='{"candidates":[{"content":{"role":"model","parts":[{"text":"Hello from the stand-in."}]}}]}')
    cx.route('**/generativelanguage.googleapis.com/**', gemini); enter(pg, 'Enter as a job seeker'); menu(pg, 'Messages & AI'); box = pg.get_by_placeholder('Ask in English', exact=False)
    box.fill('Who is the CM of Tamil Nadu now?'); box.press('Enter'); expect(pg.get_by_text('AI is off in this demo').first).to_be_visible(); assert not seen
    pg.get_by_role('button', name='Turn on AI').click(); pg.locator('dialog input').fill('test-key'); pg.get_by_role('button', name='Save key').click()
    box.fill('Who is the CM of Tamil Nadu now?'); box.press('Enter'); expect(pg.get_by_text('Hello from the stand-in.').first).to_be_visible(); assert seen[0] == 'test-key'; cx.close()

def test_start_again(b):
    cx, pg = page(b); enter(pg, 'Enter as a job seeker'); pg.on('dialog', lambda d: d.accept()); pg.get_by_role('button', name='Start again').click(); expect(pg.get_by_role('button', name='Enter as a job seeker')).to_be_visible(); enter(pg, 'Enter as a job seeker'); cx.close()

def test_every_page(b):
    for w in (375, 1280):
        for who in ('Enter as a job seeker', 'Enter as an employer'):
            cx, pg = page(b); pg.set_viewport_size({'width': 1280, 'height': 850}); enter(pg, who); names = [x for x in pg.locator('aside button').all_inner_texts() if x and 'Logout' not in x and 'assistant' not in x]
            for n in names:
                n = n.split('\n')[0]; pg.set_viewport_size({'width': 1280, 'height': 850}); menu(pg, n); pg.wait_for_timeout(500); pg.set_viewport_size({'width': w, 'height': 800}); pg.wait_for_timeout(150)
                over = pg.evaluate('document.documentElement.scrollWidth - innerWidth'); assert over <= 1, (w, n, over)
                if os.environ.get('SHOTS'): pg.screenshot(path=f"{os.environ['SHOTS']}/{who[-6:].strip()}-{w}-{n[:9].strip()}.png", full_page=True)
            cx.close()

with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', args=['--no-sandbox']); bad = 0
    for name, f in list(globals().items()):
        if name.startswith('test_') and (len(sys.argv) < 2 or sys.argv[1] in name):
            errors.clear()
            try: f(b); assert not errors, errors; print('ok  ', name, flush=True)
            except Exception as e: bad += 1; print('FAIL', name, 'line', traceback.extract_tb(e.__traceback__)[1].lineno, traceback.extract_tb(e.__traceback__)[1].line[:0], str(e)[:900], flush=True); [c.pages and c.pages[-1].screenshot(path=f'/tmp/fail-{name}.png') for c in b.contexts]; [c.close() for c in b.contexts]
    sys.exit(bad)
