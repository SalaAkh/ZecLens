# Reproduce the ZecLens demo

[Short pitch](docs/ZecLens-pitch.mp4) · [Captioned walkthrough](docs/ZecLens-demo.mp4). The examples describe Testnet payment requests. No transactions were sent. No external AI service is needed.

## One minute in the browser

Run `node service/start.js` without merchant settings, open http://127.0.0.1:8787 and leave **Trace** selected. The standalone HTML includes the same three samples. To test file import, click **Import batch** and select all five files in one of the folders below.

| Folder under examples/trace | What changes | Expected result |
| --- | --- | --- |
| swap | Two QR images have traded places | Rows 1 and 2 point to each other. Both links match their own invoices. |
| leak | The link for KZ-41 includes an email in its memo | Row 1 changes at the link stage. Its QR accurately encodes the incorrect link. |
| clean | Query parameters are reversed and amounts have more decimal places | All three orders pass. |

Open **Payment fields** on KZ-41 to compare the actual decoded text. To repeat the repair experiment, choose a built-in sample and press **Rebuild sample QRs from links**. The swap disappears, but the email stays in the faulty link. This experiment never changes imported files.

## Independent scan

Run the following from the project root in a Python 3.12 environment with Node 22+ on PATH.

```sh
python3 -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python3 checks/verify_trace.py
```

The check decodes nine PNG files with ZXing-C++ and invokes the real Node CLI. The test passes when the two intentionally faulty batches return exit 1, the clean batch returns 0 and all expected first differences and cross-order matches are present.

## Reproduce the last 20 seconds of the pitch

Select **Import batch** and choose every file under [evidence/import-swap](evidence/import-swap). The first and last images are exchanged. Compare the redacted export with [the recorded browser report](evidence/import-result.json). These files contain synthetic requests only.

Run `node evidence/verify.cjs` from the repository root. This exercises every pair of 32 orders at two stages. The 992 comparisons use previously decoded text. The separate Python check above scans both sets of 32 images and compares the swapped result to the browser report. [Full methodology and fixture provenance](evidence/README.md).

## Additional checks

- **Inspect → Extra recipient** shows the invoice at 0.025 ZEC and the two-output QR at 0.125 ZEC.
- **Create → Read back this QR** compares freshly rendered pixels with a draft. This is a round trip. It provides no independent assurance of the draft's origin.
- **Inspect → Exposed email → AI remediation brief** shows the summary allowed for an optional external request. In an unconfigured installation the checklist is local. The paid path has been simulated only.

The pitch illustrates a checkout mix-up using animated receipts and the actual Testnet QR fixtures. Column highlights, tap markers, counters and captions are editorial overlays. The longer walkthrough shows actual application states with edited timing, highlights, English captions and synthetic narration. The JSON excerpt is from the downloaded report and the terminal excerpt is captured from the verification script. The demo uses synthetic order identifiers, a reserved example email domain and public Testnet addresses.
