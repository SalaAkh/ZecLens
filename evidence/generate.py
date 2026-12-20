"""Regenerate test inputs from an independently obtained, pinned ZecPass formatter."""
import argparse
import hashlib
import importlib.util
import json
import subprocess
import sys
from pathlib import Path
import segno

parser = argparse.ArgumentParser()
parser.add_argument("zeclens", type=Path)
parser.add_argument("formatter", type=Path)
args = parser.parse_args()
source = args.formatter.resolve()
if hashlib.sha256(source.read_bytes()).hexdigest() != "21883ef4ccbebf21b94def7dca55a7483153039b178b3217479e8089985a41ad":
    sys.exit("Unexpected formatter. Check the ZecPass commit and file.")
spec = importlib.util.spec_from_file_location("zecpass_formatter", source)
formatter = importlib.util.module_from_spec(spec)
spec.loader.exec_module(formatter)
base = Path(__file__).resolve().parent
project = args.zeclens.resolve()
address = json.loads((project / "examples/order.json").read_text())["address"]
qr_dir = base / "png"
qr_dir.mkdir(exist_ok=True)
lines = []
for i in range(32):
    number = i + 4101
    uri = formatter.payment_uri(address, 648000, formatter.memo_for(number))
    lines.append(f"p{number}\t{uri}\n")
    image = segno.make_qr(uri, mode="byte", error="M", boost_error=False)
    image.save(str(qr_dir / f"p{number}.png"), scale=6, border=4)
(base / "links.tsv").write_bytes("".join(reversed(lines)).encode("ascii"))
scanned = subprocess.check_output([sys.executable, project / "checks/scan.py", qr_dir])
if scanned != "".join(lines).encode("ascii"):
    sys.exit("Scanned text differs from the formatter")
(base / "scans.tsv").write_bytes(scanned)
print("32 ZecPass links generated. Segno PNGs matched ZXing-C++ scans byte for byte.")
