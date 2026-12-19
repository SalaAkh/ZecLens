# Trace input, decisions and evidence

ZecLens answers two questions. Where did the request first change? Does the final QR instead match another known invoice? An exact match is evidence about contents. Establishing why files moved or who controlled the checkout requires an independent investigation.

## Import a real batch

1. Export the approved payment instructions from a separately trusted system as `invoices.tsv`. Export the raw links produced by the checkout as `links.tsv`. Do not derive the expected values from the page being tested.
2. Both files use UTF-8, one order per line, no header. Each row contains an ID, one tab and a complete ZIP 321 URI. IDs are unique, case-sensitive, 1–48 ASCII letters, digits, underscores or hyphens. Blank lines and extra columns are rejected. File order is irrelevant. Row numbers in reports start at 1 in invoice order. Payment indices within an order follow ZIP 321 and can start at 0.
3. Save the final QR for each order as `ID.png`. Use a single static, upright QR on an opaque background. The browser accepts 1–32 orders, up to 5 MiB per PNG, 4096 pixels per side and 24 MiB per selection. Select both TSVs and every PNG at once. Missing or unexpected keys abort the batch.
4. In a terminal use the optional independent reader. Its output contains the complete payment URIs. Keep it in a private directory. Use the checkout side's files as inputs to the scanner.

```sh
python3 checks/scan.py examples/trace/swap > scans.tsv
node cli.js trace examples/trace/swap/invoices.tsv examples/trace/swap/links.tsv scans.tsv
```

This example writes a synthetic scan table. In CI use a fresh temporary file, check the scanner exit code before continuing, and discard raw output after comparison. The CLI accepts decoded tables from any reader conforming to the format. A supplied table alone cannot establish which image it came from.

## Reading a decision

| Field | Meaning |
| --- | --- |
| linkChanges | Expected invoice compared with issued link |
| qrChanges | Issued link compared with decoded PNG |
| finalChanges | Expected invoice compared with decoded PNG |
| firstDifference | First mismatch, either link or qr. Null if no fields changed. |
| sameAsRow | Unique other invoice matching the entire decoded QR, if one exists |
| ambiguous | Expected fields or matching QR contents are shared by multiple invoices |
| flags | Union of local warnings across stages. Contact detection is heuristic. |

Each payment is compared by index, address, amount in integer zatoshis, memo, label and message. Parameter order and extra trailing decimal zeroes do not change an order. A later correction cannot hide a bad intermediate payment link. Identical invoices are held for review because switching their images would leave no observable difference.

The batch command exits 0 if every row passes, 1 on a change or review, and 2 for invalid input. A matching multi-output request or a public memo alone is allowed. Other indicators, including open amounts, possible personal data, transparent recipients or fallbacks, hold the row. This policy is stricter than the single-link `compare` command, which reports warnings separately. The batch check never launches a wallet.

The redacted JSON retains the number of orders, payment indices, field names, warning codes and relationships between rows. This structure may itself be sensitive. Limit distribution accordingly. Anyone with raw files or access to the display can read the underlying payment instructions.

## Reproduction and scope

- [Fixture generator](../checks/fixtures.py) uses Python base64url and Segno 1.6.6 in byte mode, level M. To regenerate in a disposable checkout, install `segno==1.6.6` and run `python3 checks/fixtures.py`. The script rewrites the synthetic batches. The source of the public address is ZIP 321. No ZecLens parser, QR writer, or matching logic is imported.
- [Independent scan](../checks/verify_trace.py) uses ZXing-C++ 3.2.2 on nine PNGs across three folders. It checks the recorded text byte-for-byte after newline normalization and asserts the CLI outcomes. Several images intentionally repeat between scenarios. These are controlled experiments, not a sample of production checkouts.
- The browser reads the bundled Segno pixels with the local decoder. Segno's extra zero pad byte after a byte-mode terminator originally prevented a match. ZecLens now checks the terminator and supported pad sequences and reconstructs parity and the full sampled matrix. On imported files a browser may use its native QR reader. This fallback targets clean exports, without perspective correction or error recovery.
- [ZIP 316 vectors](../test/zip316-public.json) project only the address, known receiver names and unknown-type indicator from [the upstream file](https://github.com/zcash/zcash-test-vectors/blob/6a879331667069e13b206aef42d8713fc9011ecf/test-vectors/json/unified_address.json), SHA-256 `657f542c4802ec40ef0f495cfaf1e31c0fd3b048725a6c75a022a08e05c244df`. Receiver names are derived from non-null columns in preference order Orchard, Sapling, P2SH, P2PKH. All 45 supported entries matched. The other 15 valid entries contain unknown types. This restricted application refuses them and makes no claim of full ZIP 316 support.
- No live payment, merchant wallet, API purchase or user study is represented by these tests. A correct QR can still encode a malicious invoice supplied as a trusted reference.
