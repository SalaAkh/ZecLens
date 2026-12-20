# ZecLens · Trace a Zcash checkout

**Zcash Build Weekend Kazakhstan · Category VI · Developer Tools & Infrastructure**

Three invoices pay the same address **0.025 ZEC** each. Two QR images were swapped. The amounts and recipients still match, but the shielded memos now point to the wrong orders. A merchant who reconciles by memo could credit the wrong customer.

ZecLens checks the invoice, the checkout link and the final QR for each order. It identifies the first discrepancy, shows which other invoice matches the scan, and produces a redacted report for CI.

[Open ZecLens](https://salaakh.github.io/ZecLens/) · [Source code](src/) · [Input format](docs/TRACE.md) · [Test results and fixtures](evidence/README.md)

**Try the larger batch.** Import all 34 files from [evidence/import-swap](evidence/import-swap) into Trace. Only the first and last orders should be held. To test every possible pair, run `node evidence/verify.cjs`. ZecLens identified both orders and the first divergent stage in **992 of 992 controlled replays**. These use decoded requests from 32 synthetic QR images. [Review inputs, method and limits](evidence/README.md).

**Try it in under a minute.** Open the [GitHub Pages app](https://salaakh.github.io/ZecLens/) or download the repository and open `index.html`. No wallet, account or payment is needed.

1. Select **Swapped QRs**. Open KZ-41 and KZ-42. Each QR carries the other invoice's memo. Two orders are held.
2. Click **Rebuild sample QRs from links**. All three pass after fresh QR pixels are generated and read back.
3. Choose **Exposed email**. Rebuild again. One order stays blocked because the email was in the checkout link before rendering.
4. Download **Redacted JSON**. The report identifies a memo change and an email indicator without including the email or order IDs.

## 1. Team

**Salamat** — solo entrant, project owner and presenter.

**Development disclosure** — Salamat supplied the original ZecLens v2 project and directed the product and test scenarios. The starting archive contained the inspector, composer, CLI, tests and optional service. Work during Build Weekend added batch tracing, independent QR fixtures, release checks, privacy defaults and a static web deployment.

OpenAI Codex generated substantial portions of the code, tests and documentation and ran the checks. The submission uses synthetic narration and edited application captures. Third-party components retain their own licenses.

## 2. Project description

A QR can scan perfectly while requesting more money than a shop intended. Checking only the first address or comparing strings can miss a second payment or flag an innocent reordering. ZecLens compares decoded fields by payment index. It identifies changed addresses, amounts, memos, labels, messages and added or removed payments. A reference should come from an independently trusted order system.

- **Trace** joins two independent TSV exports and 1–32 PNGs by order ID. The CLI takes a third table of scans. The release check holds changed orders, risky requests and indistinguishable invoices. Rebuilding is limited to samples.
- **Create** builds one ZEC request from an address, amount and optional memo. Save a PNG, copy a link, or read back the actual pixels.
- **Inspect** accepts an existing link or a clean QR image. It shows full addresses, amounts, network, decoded text, warnings and a JSON report. Enable comparison for your own invoice. A local risk review flags possible contact information, external links, credential requests and visible metadata. The wallet link is limited to matching single-recipient Testnet requests without blocking risk flags. The public café address is excluded from wallet links and merchant checkout. Select RU for Russian.
- **CLI** provides reproducible checks for wallet and checkout developers. A mismatch and a parsing error have distinct exit codes.

## 3. Zcash integration

- [ZIP 321](https://zips.z.cash/zip-0321) ZEC profile. Indexed payments, exact integer zatoshis, UTF-8 memos in unpadded base64url, decimal normalization, label and message decoding. Reject ambiguous fields, mixed networks, malformed escapes and transparent memos. Missing amounts make the total unknown.
- Transparent P2PKH/P2SH addresses use Base58Check with double SHA-256 through Web Crypto. Sapling uses Bech32. Unified v0 uses Bech32m, [ZIP 316](https://zips.z.cash/zip-0316) inverse F4Jumble, HRP padding and ordered receiver parsing. The local unkeyed BLAKE2b implementation is scoped to public address decoding. The inspector shows available receivers, including transparent fallback.
- QR export uses byte mode, error correction M and a four-module quiet zone. The reader samples an upright grid, removes masking, deinterleaves blocks and checks the reconstructed matrix against the input.

**Data boundary** — Processing happens in memory on the user's device. The standalone file and GitHub Pages version process requests locally without telemetry or persistent app storage. GitHub serves the initial page. Payment details and imported files stay on the device. The URI and QR reveal the address, amount and memo to anyone who obtains them. Trace reports omit IDs, amounts, addresses and text. Inspect omits those by default and offers an explicit one-time full export. Row numbers, field types, payment indices, matching rows and warning flags can still reveal structure. Full exports, CLI inspection output, the raw scan table, clipboard history and saved files can expose payment data. Use only public payment addresses. The tool has no signing or spending functionality.

## 4. Installation

Download and extract the archive. Open the bundled `index.html` in a current browser with Web Crypto and BigInt. For the CLI, install Node.js 22 or newer. Tested with Node.js 24. No npm install, account, wallet, server or API key is required. The distributed HTML is generated by `node build.js` from `src/`, the fixed `examples/trace/` samples and `vendor/`.

## 5. Running the project

### Release check

The Node-only example uses recorded ZXing-C++ scans. Run the two commands separately. The clean batch exits 0. The swapped images intentionally exit 1.

```sh
node cli.js trace examples/trace/clean/invoices.tsv examples/trace/clean/links.tsv examples/decoded/clean.tsv
node cli.js trace examples/trace/swap/invoices.tsv examples/trace/swap/links.tsv examples/decoded/swap.tsv
```

To independently scan the nine sample images and both 32-order batches, use Python 3.12 with the optional reader dependencies.

```sh
python3 -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python3 checks/verify_trace.py
```

Expected CLI exits are **1, 1, 0** for swap, leak and clean. The verification script checks those outcomes and exits 0. See [Trace](docs/TRACE.md) for integrating real exports, privacy controls and exit 2 on invalid input.

### Individual requests

Run from the repository root. SVG export creates a new file and refuses to overwrite an existing one.

```sh
node cli.js create examples/order.json order.svg > order.txt
node cli.js inspect order.txt
node cli.js compare examples/expected.txt order.txt
node cli.js compare examples/expected.txt examples/extra.txt
node cli.js inspect examples/duplicate.txt
```

Use a JSON object with string fields `address`, `amount` and optional `memo` for creation. Inspect and compare accept UTF-8 text files containing one URI. Use `-` for stdin. The CLI generates SVG. The browser imports PNG/JPEG. For another independent check, render the SVG at native size and decode it using a separate QR reader such as ZBar. With ImageMagick 7 and zbar-tools installed, run the following.

```sh
magick order.svg order.png
zbarimg --quiet --raw order.png > scanned.txt
node cli.js compare examples/expected.txt scanned.txt
```

**Automation** — Compare a trusted fixture to the URI emitted by a checkout on every build. The process exits with 0 on success, 1 on a comparison mismatch and 2 on rejection or a file error. Warnings are informational. Applications can enforce additional policies using the JSON result.

```js
const { inspect, compare } = require('./src/request');
async function verify(orderURI, checkoutURI) {
  const expected = await inspect(orderURI);
  const observed = await inspect(checkoutURI);
  return { differences: compare(expected, observed), warnings: observed.warnings };
}
```

### Optional service

GitHub Pages serves the standalone app from the `gh-pages` branch. It needs no API key and cannot place paid orders. **Inspect → Exposed email → AI remediation brief** shows a local checklist. For the optional server, run `node service/start.js` and open http://127.0.0.1:8787. See the [Overpay setup and privacy notes](service/README.md) for configuration and simulated checkout tests.

## 6. Testing

Run `node --test` from the project root. The suite has 88 tests. It includes positive and negative ZIP 321 examples, exact arithmetic, Unicode, duplicate fields, address checksums, synthetic Unified structures, pixel round trips and CLI exit codes. The suite also checks all 60 entries in a pinned public Unified Address vector set. Of those, 45 have supported receivers and 15 exercise the deliberate rejection of unknown types. The synthetic Unified vectors in `test/unified.json` use structural receiver bytes and an independent Python hashlib forward transform. They are test data only.

| Check | Expected result |
| --- | --- |
| Trace → Import batch → select all files from examples/trace/swap | Two held rows with reciprocal QR matches |
| Create → Read back this QR | Match, one Sapling recipient, Testnet, 0.025 ZEC, readable memo |
| Save QR → Inspect → Open QR | Same decoded request |
| Extra recipient | Added output #1, transparent warning, total 0.125 ZEC |
| Change the amount on the first link and inspect | Amount difference at output #0 |
| Paste examples/duplicate.txt | DUPLICATE rejection |
| CLI comparison with expected, extra and duplicate respectively | Exit 0, 1 and 2 |

### Browser regression checks

The [GitHub Actions workflow](.github/workflows/ci.yml) runs the Node suite and all 992 swaps on Node 22 and 24, checks the HTML against a clean build, exercises the Worker and runs Chromium on Node 24. A separate browser case verifies that the static project page uses the local checklist without calling a server API. It needs no merchant settings. To reproduce the optional browser checks, start `node service/start.js` without any merchant settings. In another terminal with Python 3.12 available, run the following.

```sh
python3 -m pip install playwright==1.62.0
python3 -m playwright install chromium
python3 checks/browser.py
```

Set `CHROMIUM_PATH` to use an installed Chromium executable. Tests use a separate headless browser, disable media access and restrict page requests to the local service or simulated API responses. The browser checks cover English and Russian, all three batches, failed and successful file imports, rebuilt QR pixels, PNG export and import, JSON export, redaction, rejection of ambiguous amounts, wallet-link visibility, and a simulated checkout retry.

## 7. Project limitations

- A match only means agreement with the supplied reference. A compromised reference, recipient ownership, wallet behavior, settlement and fees are outside the comparison. Verify the recipient independently. No live transfer was performed.
- The inspector validates address encoding and structure. It does not validate curve points or key ownership. It supports Mainnet and Testnet, Sapling, standard transparent addresses and v0 Unified addresses with standard receiver types 0–3. Other formats, unknown extensions, custom assets, binary memos and control characters are rejected.
- Local limits are 16 KiB per URI, 32 payments, 512 characters per address and 512 bytes per memo. Decimal formatting and query order are normalized. Reassigned indices and different address casing are reported conservatively.
- Contact detection is heuristic and may miss sensitive data or flag benign text. A browser with BarcodeDetector can also scan photos and live frames. The local fallback for QR import targets clean, isolated, upright, byte-mode exports. Photos, rotated or damaged codes, multiple segments and other encodings may fail. Use the plain URI in these cases. Images are limited to 5 MiB and 4096 pixels per dimension.
- Automated checks cover the shared library, QR pixel path and CLI. Headless Chromium was checked over loopback HTTP at widths of 320, 390 and 1280 pixels. Physical devices, camera input, wallet interoperability and direct file opening require separate verification. The service tests use simulated wallet and Overpay responses.

## Credits

The [ZIP 321](https://zips.z.cash/zip-0321) sample addresses and examples are from Kris Nuttycombe and Daira-Emma Hopwood ([MIT](vendor/Zcash-ZIPs-LICENSE.txt)). The public [Zcash test vectors](https://github.com/zcash/zcash-test-vectors/blob/6a879331667069e13b206aef42d8713fc9011ecf/test-vectors/json/unified_address.json) are used under [MIT](vendor/Zcash-vectors-LICENSE.txt). Independent QR fixtures were generated with [Segno](https://segno.readthedocs.io/). Verification uses [ZXing-C++](https://github.com/zxing-cpp/zxing-cpp) and [Pillow](https://python-pillow.org/). These Python tools are optional and do not run in the browser.


QR Code for JavaScript by Kazuhiko Arase, via qrcode-terminal (MIT, distribution notices in [vendor/NOTICE.txt](vendor/NOTICE.txt) and [vendor/QRCode-LICENSE.txt](vendor/QRCode-LICENSE.txt)). Lucide icons are embedded in the HTML template under [their license](vendor/Lucide-LICENSE.txt). Source specifications include ZIP 321, ZIP 316 and [RFC 7693](https://www.rfc-editor.org/rfc/rfc7693).
