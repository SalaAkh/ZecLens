"""Read standalone checkout PNGs with ZXing-C++. Outputs sensitive TSV on stdout."""
from pathlib import Path
import re
import sys

from PIL import Image
import zxingcpp


def scan(directory):
    files = sorted(p for p in directory.iterdir() if p.suffix.lower() == '.png')
    if not 1 <= len(files) <= 32:
        raise ValueError()
    records = []
    for path in files:
        if (not re.fullmatch('[A-Za-z0-9_-]{1,48}', path.stem) or path.is_symlink()
                or not path.is_file() or path.stat().st_size > 5*1024*1024):
            raise ValueError()
        with Image.open(path, formats=['PNG']) as img:
            if max(img.size) > 4096 or getattr(img, 'is_animated', False):
                raise ValueError()
            results = zxingcpp.read_barcodes(img.convert('RGB'), formats=zxingcpp.BarcodeFormat.QRCode)
            if len(results) != 1 or not re.fullmatch(rb'zcash:[!-~]{1,16378}', results[0].bytes):
                raise ValueError()
            records.append(path.stem.encode()+b'\t'+results[0].bytes+b'\n')
    return b''.join(records)


if __name__ == '__main__':
    try:
        sys.stdout.buffer.write(scan(Path(sys.argv[1])))
    except Exception:
        sys.exit('Expected 1–32 named static PNGs, each with one ZIP 321 QR.')
