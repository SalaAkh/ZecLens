"""Rebuild the synthetic checkout with Python and Segno 1.6.6, independently of ZecLens."""
from base64 import urlsafe_b64encode
from pathlib import Path
import json
import segno

root = Path(__file__).resolve().parents[1]/'examples'
address = json.loads((root/'order.json').read_text())['address']
orders = ['KZ-41', 'KZ-42', 'KZ-43']


def uri(memo, normalized=False):
    data = urlsafe_b64encode(memo.encode()).decode().rstrip('=')
    query = f'amount=0.025&memo={data}' if normalized else f'memo={data}&amount=0.02500000'
    return f'zcash:{address}?{query}'


def save(path, records):
    path.write_bytes(''.join(f'{key}\t{value}\n' for key, value in records.items()).encode())


for name in ['swap', 'leak', 'clean']:
    directory = root/'trace'/name
    directory.mkdir(exist_ok=True)
    save(directory/'invoices.tsv', {key: uri(key, True) for key in orders})
    links = {key: uri(key) for key in reversed(orders)}
    if name == 'leak':
        links['KZ-41'] = uri('KZ-41 demo@example.org')
    save(directory/'links.tsv', links)
    actual = links.copy()
    if name == 'swap':
        actual['KZ-41'], actual['KZ-42'] = actual['KZ-42'], actual['KZ-41']
    for key, value in actual.items():
        qr = segno.make_qr(value, mode='byte', error='M', boost_error=False)
        qr.save(str(directory/(key+'.png')), scale=8, border=4)
