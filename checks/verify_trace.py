"""Independently read each PNG with ZXing, then exercise the actual Node CLI."""
import json
from pathlib import Path
import subprocess
import tempfile

from scan import scan

ROOT = Path(__file__).resolve().parents[1]
print('ZecLens   /   ZIP 321 checkout verification')
print('Independent reader   ZXing-C++     •     9 Testnet PNGs\n')
for name, expected, stages in [
    ('swap', 2, ['qr', 'qr', None]),
    ('leak', 1, ['link', None, None]),
    ('clean', 0, [None, None, None]),
]:
    directory = ROOT/'examples/trace'/name
    with tempfile.TemporaryDirectory() as tmp:
        scans = Path(tmp)/'scans.tsv'
        scans.write_bytes(scan(directory))
        recorded = (ROOT/'examples/decoded'/(name+'.tsv')).read_text()
        if scans.read_text() != recorded:
            raise ValueError('Recorded scan differs from PNG for '+name)
        result = subprocess.run(['node', ROOT/'cli.js', 'trace', directory/'invoices.tsv',
                                 directory/'links.tsv', scans], capture_output=True, text=True)
    if result.returncode != int(expected > 0):
        raise ValueError('Unexpected CLI status for '+name)
    report = json.loads(result.stdout)
    if report['blocked'] != expected or [r['firstDifference'] for r in report['rows']] != stages:
        raise ValueError('Unexpected stage or count for '+name)
    if name == 'swap' and [r['sameAsRow'] for r in report['rows']] != [2, 1, None]:
        raise ValueError('Wrong cross-order matches')
    if name == 'leak' and 'EMAIL' not in report['rows'][0]['flags']:
        raise ValueError('Expected email warning')
    if any(x in result.stdout for x in ('@', 'KZ-', 'zcash:', '0.025', 'ztestsapling')):
        raise ValueError('Unredacted report')
    print(f'{name.upper():7}   {expected} held   exit {result.returncode}   first difference: '
          + ' / '.join(s or 'OK' for s in stages))
print('\nPASS    All 3 scenarios produced the expected decisions.')

evidence = ROOT/'evidence'
if scan(evidence/'png') != (evidence/'scans.tsv').read_bytes():
    raise ValueError('The 32 independent scans do not match the saved replay input')
directory = evidence/'import-swap'
with tempfile.TemporaryDirectory() as tmp:
    scans = Path(tmp)/'swapped.tsv'
    scans.write_bytes(scan(directory))
    result = subprocess.run(['node', ROOT/'cli.js', 'trace', directory/'invoices.tsv',
                             directory/'links.tsv', scans], capture_output=True, text=True)
if result.returncode != 1 or json.loads(result.stdout) != json.loads((evidence/'import-result.json').read_text()):
    raise ValueError('The swapped 32-order export differs from the recorded browser report')
print('PASS    32 control PNGs decoded. Swapped PNGs reproduce the two held orders.')
