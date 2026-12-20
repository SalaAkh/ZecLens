"""Headless UI regression checks. Run against the unconfigured local Node server."""
import json
from pathlib import Path
import os
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
URL = 'http://127.0.0.1:8787/'
EXPECTED = (ROOT/'examples/expected.txt').read_text().strip()
DEMO_MERCHANT = json.loads((ROOT/'test/unified.json').read_text())['single']


def exercise(browser, width, locale):
    errors, requests = [], []
    page = browser.new_page(viewport={'width': width, 'height': 820}, locale=locale,
                            permissions=[], service_workers='block')
    page.set_default_timeout(5000)
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.on('console', lambda msg: errors.append(msg.text) if msg.type == 'error' else None)
    page.add_init_script("Object.defineProperty(navigator, 'mediaDevices', {value:undefined})")

    def restrict(route):
        request = route.request
        requests.append((request.method, request.url))
        if request.method == 'GET' and request.url in [URL, URL+'api/config']:
            return route.continue_()
        errors.append(request.url)
        route.abort()

    page.route('**/*', restrict)
    page.goto(URL)
    el = page.locator

    def activate(selector):
        el(selector).evaluate('button => button.click()')

    def fits():
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), width

    expect(el('html')).to_have_attribute('lang', locale[:2])
    expect(el('#batchList .pathRow')).to_have_count(3)
    expect(el('#batchList .changed.pathRow')).to_have_count(2)
    expect(el('#traceDetail .diagnosis')).to_contain_text('KZ-42')
    fits()
    activate('.pathRow:nth-child(2)')
    expect(el('#traceDetail .diagnosis')).to_contain_text('KZ-41')
    activate('#reprint')
    expect(el('#release.go')).to_be_visible()
    expect(el('#batchList .pass')).to_have_count(3)
    activate('#leakBatch')
    expect(el('#batchList .changed.pathRow')).to_have_count(1)
    expect(el('#traceDetail .diagnosis')).to_contain_text('email')
    with page.expect_download() as download:
        activate('#shareTrace')
    payload = download.value.path().read_text()
    assert all(word not in payload for word in ['KZ-', 'demo@example.org', '0.025', 'ztestsapling', 'zcash:'])
    issue = json.loads(payload)['rows'][0]
    assert issue['firstDifference'] == 'link' and 'EMAIL' in issue['flags']
    activate('#reprint')
    expect(el('#release.hold')).to_be_visible()
    expect(el('#batchList .changed.pathRow')).to_have_count(1)
    activate('#cleanBatch')
    expect(el('#release.go')).to_be_visible()
    activate('#bring')
    expect(el('#bringDialog')).to_be_visible()
    files = sorted((ROOT/'examples/trace/swap').glob('*'))
    el('#batchFiles').set_input_files(files[1:])
    expect(el('#traceStatus.mismatch')).to_be_visible()
    expect(el('#traceBody')).to_be_hidden()
    el('#batchFiles').set_input_files(files)
    expect(el('.pathRow.changed')).to_have_count(2)
    expect(el('#reprint')).to_be_hidden()
    activate('#traceDetail summary')
    expect(el('#traceDetail .traceFields')).to_contain_text('KZ-42')
    fits()
    # A real PNG import is separate from the in-memory replay checks.
    activate('#bring')
    el('#batchFiles').set_input_files(sorted((ROOT/'evidence/import-swap').glob('*')))
    expect(el('.pathRow')).to_have_count(32, timeout=15000)
    expect(el('.pathRow.pass')).to_have_count(30)
    expect(el('.pathRow.changed')).to_have_count(2)
    expect(el('#traceDetail .diagnosis')).to_contain_text('p4132')
    activate('.pathRow:last-child')
    expect(el('#traceDetail .diagnosis')).to_contain_text('p4101')
    with page.expect_download() as batch_export:
        activate('#shareTrace')
    batch = json.loads(batch_export.value.path().read_text())
    assert batch == json.loads((ROOT/'evidence/import-result.json').read_text())
    fits()
    activate('#auditTab')
    expect(el('#report .output')).to_have_count(2)
    expect(el('#report .danger')).to_have_text('0.125 ZEC')
    expect(el('#walletBox')).to_be_hidden()
    fits()
    activate('#match')
    expect(el('.summary.match')).to_be_visible()
    expect(el('#walletBox')).to_be_hidden()
    activate('#leak')
    expect(el('.output')).to_contain_text('demo@example.org')
    with page.expect_download() as download:
        activate('#export')
    report = json.loads(download.value.path().read_text())
    assert 'payments' not in report and 'demo@example.org' not in json.dumps(report)
    el('#fullExport').evaluate('e=>e.click()')
    with page.expect_download() as full:
        activate('#export')
    assert 'demo@example.org' in full.value.path().read_text()
    expect(el('#fullExport')).not_to_be_checked()
    assert 'EMAIL' in report['review']['findings']
    assert not report['review']['walletEligible']
    assert requests == [('GET', URL)], requests
    activate('#brief')
    expect(el('.notice')).to_be_visible()
    assert json.loads(el('#redacted').inner_text()) == {
        'language': locale[:2], 'flags': ['EMAIL', 'PUBLIC_MEMO'], 'changes': ['memo']}
    assert '@' not in el('#aiDialog').inner_text()
    assert requests[-1] == ('GET', URL+'api/config')
    fits()
    activate('#closeAI')
    activate('#lang')
    expect(el('html')).to_have_attribute('lang', 'en' if locale.startswith('ru') else 'ru')
    activate('#buildTab')
    fits()
    el('#amount').fill('0')
    expect(el('#verify')).to_be_disabled()
    expect(el('#buildError')).to_be_visible()
    el('#amount').fill('0,025')
    expect(el('#verify')).to_be_enabled()
    with TemporaryDirectory() as folder:
        filename = Path(folder)/'order.png'
        with page.expect_download() as png:
            activate('#download')
        png.value.save_as(filename)
        activate('#verify')
        expect(el('.summary.match')).to_be_visible()
        expect(el('#uri')).to_have_value(EXPECTED)
        activate('#clear')
        el('#file').set_input_files(filename)
        expect(el('.summary.match')).to_be_visible()
        expect(el('#uri')).to_have_value(EXPECTED)
    el('#uri').fill(EXPECTED+'&amount=1')
    activate('#parse')
    expect(el('.summary.mismatch')).to_be_visible()
    expect(el('#export')).to_be_disabled()
    activate('#buildTab')
    el('#address').fill(DEMO_MERCHANT)
    expect(el('#verify')).to_be_enabled()
    activate('#verify')
    expect(el('#walletBox')).to_be_visible()
    assert el('#wallet').get_attribute('href').startswith('zcash:'+DEMO_MERCHANT+'?')
    el('#uri').fill(EXPECTED)
    expect(el('#walletBox')).to_be_hidden()
    assert el('#wallet').get_attribute('href') is None
    assert len(requests) == 2 and not errors, (requests, errors)
    page.close()
    print(f'OK {width}px {locale} · 32-order import, QR, totals, redaction, JSON, validation and wallet gating')


def static_site(browser):
    # Serve the built HTML at the Pages project path without leaving the test.
    page = browser.new_page(locale='en-US', permissions=[], service_workers='block')
    page.add_init_script("Object.defineProperty(navigator, 'mediaDevices', {value:undefined})")
    requests = []
    url = 'https://example.github.io/ZecLens/'

    def serve(route):
        requests.append(route.request.url)
        if route.request.url == url:
            return route.fulfill(path=ROOT/'index.html', content_type='text/html')
        route.abort()

    page.route('**/*', serve)
    page.goto(url)
    expect(page.locator('.pathRow.changed')).to_have_count(2)
    for button in ('#auditTab', '#leak', '#brief'):
        page.locator(button).evaluate('e => e.click()')
    expect(page.locator('#payment .notice')).to_be_visible()
    expect(page.locator('#payment a, #payment canvas')).to_have_count(0)
    assert requests == [url], requests
    page.close()
    print('OK static Pages path, local brief and zero API requests')


def checkout(browser):
    # Fulfil same-origin API requests in memory. Never navigate to a wallet.
    page = browser.new_page(viewport={'width': 390, 'height': 844}, locale='ru-RU',
                            permissions=[], service_workers='block')
    page.set_default_timeout(5000)
    page.add_init_script("Object.defineProperty(navigator, 'mediaDevices', {value:undefined})")
    errors, orders = [], []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    merchant = {'address': DEMO_MERCHANT, 'amount': '0.001'}

    def mock(route):
        req = route.request
        if req.url == URL and req.method == 'GET':
            return route.continue_()
        if req.url == URL+'api/config' and req.method == 'GET':
            return route.fulfill(json={'checkout': merchant})
        if req.url == URL+'api/brief' and req.method == 'POST':
            orders.append(req.post_data_json)
            if len(orders) == 1:
                return route.fulfill(status=502, json={'error': 'RETRY_SAME_ORDER'})
            return route.fulfill(json={'text': '<b>Тест</b>'})
        errors.append(req.url)
        route.abort()

    page.route('**/*', mock)
    page.goto(URL)
    el = page.locator
    el('#auditTab').evaluate('e => e.click()')
    expect(el('.output')).to_have_count(2)
    el('#brief').evaluate('e => e.click()')
    expect(el('#payment canvas')).to_be_visible()
    link = el('#payment a').get_attribute('href')
    assert link.startswith('zcash:'+DEMO_MERCHANT+'?amount=0.001&memo=')
    assert 'ZL2-' in el('#payment code').inner_text()
    el('#code').fill('TEST-ONLY')
    el('#payment button').evaluate('e => e.click()')
    expect(el('#aiText')).to_contain_text('без повторной оплаты')
    el('#payment button').evaluate('e => e.click()')
    expect(el('#aiText')).to_contain_text('<b>Тест</b>')
    expect(el('#aiText b')).to_have_count(0)
    expect(el('#payment canvas')).to_have_count(0)
    assert len(orders) == 2 and orders[0] == orders[1]
    assert set(orders[0]) == {'nonce', 'data', 'code'}
    assert orders[0]['data'] == {'language': 'ru', 'changes': ['added'],
                                 'flags': ['PUBLIC_MEMO', 'TRANSPARENT', 'MULTIPLE']}
    assert not errors, errors
    page.close()
    print('OK simulated checkout, redacted payload, same-order retry and plain text result')


with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path=os.getenv('CHROMIUM_PATH'),
                                 args=['--disable-background-networking', '--disable-audio-output'])
    for size, language in [(1280, 'en-US'), (390, 'ru-RU'), (320, 'en-US')]:
        exercise(browser, size, language)
    static_site(browser)
    checkout(browser)
    browser.close()
