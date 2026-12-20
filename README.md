# ZecLens · Trace a Zcash checkout

**Zcash Build Weekend Kazakhstan · Category VI · Developer Tools & Infrastructure**

Three invoices pay the same address **0.025 ZEC** each. Two QR images were swapped. The amounts and recipients still match, but the shielded memos now point to the wrong orders. A merchant who reconciles by memo could credit the wrong customer.

ZecLens checks the invoice, the checkout link and the final QR for each order. It identifies the first discrepancy, shows which other invoice matches the scan, and produces a redacted report for CI.

[Watch the 57-second pitch](docs/ZecLens-pitch.mp4) · [Full walkthrough](docs/ZecLens-demo.mp4) · [Reproduce the demo](DEMO.md) · [Input format](docs/TRACE.md)

**Try the larger batch.** Import all 34 files from [evidence/import-swap](evidence/import-swap) into Trace. Only the first and last orders should be held. To test every possible pair, run `node evidence/verify.cjs`. ZecLens identified both orders and the first divergent stage in **992 of 992 controlled replays**. These use decoded requests from 32 synthetic QR images. [Review inputs, method and limits](evidence/README.md).

**Try it in under a minute.** Download the repository and open `index.html`, or run `node service/start.js` with no merchant settings and visit http://127.0.0.1:8787. No wallet, account or payment is needed.

1. Select **Swapped QRs**. Open KZ-41 and KZ-42. Each QR carries the other invoice's memo. Two orders are held.
2. Click **Rebuild sample QRs from links**. All three pass after fresh QR pixels are generated and read back.
3. Choose **Exposed email**. Rebuild again. One order stays blocked because the email was in the checkout link before rendering.
4. Download **Redacted JSON**. The report identifies a memo change and an email indicator without including the email or order IDs.

![Testnet batch with two swapped checkout codes](docs/trace.png)

## 1. Team

**Salamat** — solo entrant, project owner and presenter.

**Development disclosure** — Salamat chose the event, supplied the project and requirements, and directed the review of other submissions. The starting ZecLens v2 archive already contained the inspector, composer, CLI, tests and optional service. During Build Weekend we added batch tracing, independent QR fixtures, release checks, privacy defaults and the walkthrough. The supplied archive describes the initial implementation as weekend work. Pre-existing libraries, public vectors and specifications are credited below.

OpenAI Codex generated substantial portions of the code, tests and documentation, ran the checks and edited the demo from headless browser captures and CLI output. The short pitch uses synthetic Kokoro narration, original synthesized music, motion graphics and actual application captures. The longer walkthrough uses Piper narration (en_US-ljspeech-medium). The original project code has no general redistribution license declared. Third-party components retain their own licenses.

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

**Data boundary** — Processing happens in memory on the user's device. The standalone file uses no remote scripts, telemetry, network requests or app storage. The URI and QR reveal the address, amount and memo to anyone who obtains them. Trace reports omit IDs, amounts, addresses and text. Inspect omits those by default and offers an explicit one-time full export. Row numbers, field types, payment indices, matching rows and warning flags can still reveal structure. Full exports, CLI inspection output, the raw scan table, clipboard history and saved files can expose payment data. Use only public payment addresses. The tool has no signing or spending functionality.

## 4. Installation

Download and extract the archive. Open the bundled `index.html` in a current browser with Web Crypto and BigInt. For the CLI, install Node.js 22 or newer. Tested with Node.js 24. No npm install, account, wallet, server or API key is required. The distributed HTML is generated by `node build.js` from `src/`, the fixed `examples/trace/` samples and `vendor/`.

## 5. Running the project

### Release check

The Node-only example uses recorded ZXing-C++ scans. Run the two commands separately. The clean batch exits 0. The swapped images intentionally exit 1.

```sh
node cli.js trace examples/trace/clean/invoices.tsv examples/trace/clean/links.tsv examples/decoded/clean.tsv
node cli.js trace examples/trace/swap/invoices.tsv examples/trace/swap/links.tsv examples/decoded/swap.tsv
```

For the complete nine-PNG verification, use Python 3.12 with the optional reader dependencies.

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

### Optional paid AI brief

This prototype offers checkout developers a short remediation plan and a suggested regression test in English or Russian. The free inspector runs independently. The default version shows the redacted input and a clearly labeled local checklist while merchant configuration is absent. The public [Overpay inference listing](https://overpay.com/docs/services/inference) can be checked anonymously. Wallet confirmation, order creation and delivery have been tested with simulated responses. No real payment or paid generation is required for the demo.

#### Verify without spending

Run the commands below with no keys or wallet. Only `service/check.js` needs network access. It makes one anonymous GET request and checks the listing ID, USD authorization amount, model and prompt schema. It does not check a token, account balance or permission to place an order.

```sh
node service/check.js
node examples/privacy.js
node --test test/service.test.js
node build.js
node worker-build.js
node checks/worker.mjs
```

On Node 24 behind an environment proxy, use `node --use-env-proxy --use-system-ca service/check.js`. To show the offline flow, choose **Inspect → Exposed email → AI remediation brief**. The preview includes only the language, indicator names and changed fields. The exact email stays in the local report. The checklist is produced locally. For a short walkthrough see [Demo guide](DEMO.md).

#### Optional merchant setup for a paid run

The following steps involve a Testnet payment and real Overpay credits. Skip them for a local demo.

1. With Node.js 22+ run `node service/setup.js` in an interactive terminal. Enter your own shielded-only Testnet address and a limited [Overpay developer key](https://overpay.com/account/api_keys) at the hidden prompt. The key stays in the server process. Keep the terminal running. The approval secret resets on restart.
2. Open http://127.0.0.1:8787. Inspect a sample and open **AI remediation brief**. The checkout quotes 0.001 Testnet ZEC for one brief. This is a test price with no real revenue. The server spends actual Overpay credits only after approval and redemption. An inference order authorizes up to $0.25 and settles according to usage. The merchant should compare billed cost with a proposed fiat price before setting any production price.
3. From a second Testnet wallet, use the service checkout QR and keep the generated ZL2 memo intact. Use a single-receiver Testnet address for the automated check. Never use the sample café invoice for this step. The payment memo binds a random nonce to the normalized language, warning and change codes. Keep the tab open to retain the nonce.
4. The merchant must check the **received** amount, destination, confirmation and memo in their own wallet. Enter the memo from that confirmed transaction in the server terminal and type YES once for this payment. Return the generated receipt privately to the customer. A screenshot from a buyer is insufficient proof.
5. The customer pastes the receipt and requests the brief. The server validates the HMAC, expiry, price, destination and exact summary before placing the order. The same reference becomes the Overpay idempotency key. The server allows up to 40 seconds for the provider and checks the paid status and order ID on every poll. Retry in the same tab with the same code on a timeout. A receipt lasts one hour. Overpay remembers idempotency keys for 24 hours. Manual repeat approval after that period could create another order. Keep a merchant ledger and issue one receipt per payment.
6. For read-only wallet verification instead of manual confirmation, use `node service/confirm.js TXID` with a local [zecd](https://zecd.org) daemon. Set ZEC_TESTNET_ADDRESS, OVERPAY_TOKEN and the same randomly generated APPROVAL_SECRET (at least 32 characters) on both processes. Start the server with `node service/start.js`. For the confirmation process set ZECD_PORT and ZECD_AUTH (RPC username and password joined by a colon). The adapter calls only gettransaction on loopback and requires one matching recent, confirmed receive output with a text memo. Some wallets display a different encoding for the actual receiver. This adapter rejects such mismatches.

**Hosted runtime** — Run `node build.js` then `node worker-build.js` to produce the ES module at dist/server/index.js. The same three merchant settings belong in the Worker's protected runtime configuration. Keep credentials out of source, shell history, screenshots and the browser. The CLI can issue receipts from the same configuration. Checkout stays disabled with incomplete configuration. The operator must provide a private channel to deliver receipts.

**Provider boundary** — The client sends the order nonce, the merchant receipt and an allowlisted summary to the service. The [Overpay API](https://overpay.com/docs/services/inference) receives a fixed instruction plus only language, indicator names and changed field types, along with a pseudonymous idempotency key. Original payment fields never enter the prompt. The service provider can observe request metadata. A hosted service can see the client's network information. The free checks do not contact Overpay. The model's response is rendered as plain text and cannot change the local verdict or open a wallet.

**Verification** — Run `node examples/privacy.js` to see local redaction and `node --test test/service.test.js` to exercise the provider contract, rejections, receipt binding, retry behavior and simulated RPC responses. A live Overpay order and actual Testnet payment remain prerequisites for demonstrating the paid flow to the challenge judges.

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

The [GitHub Actions workflow](.github/workflows/ci.yml) runs the Node suite on Node 22 and 24, verifies the checked-in HTML against a clean build, exercises the generated Worker and runs Chromium on Node 24. It needs no merchant settings. To reproduce the optional browser checks, start `node service/start.js` without any merchant settings. In another terminal with Python 3.12 available, run the following.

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
