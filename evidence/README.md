# ZecLens v3 · Independent ZIP 321 checkout experiment

**Can a checker locate a misplaced memo when every invoice has the same amount and recipient?**

This experiment reproduces the 32-order import and 992 controlled swaps shown in the short demo. The ZecLens checkout implementation is unchanged from commit `3650bf9e6f780e5319f8c6a45e78f9d4c8714f30`. No funds, live wallets, Telegram bot or provider accounts were involved.

## Try the browser case

Open the bundled ZecLens v3 app. In **Trace → Import batch**, select all 34 files in [import-swap](import-swap). The expected result is 30 passes and two held orders. Select p4101 to see that its QR matches p4132. The reverse is true of the last order. The shared report refers to rows 1 and 32. See [the captured screen](import-check.png) and [downloaded report](import-result.json).

The 32 PNGs in [png](png) are the clean control. The import folder contains copies with exactly two file assignments exchanged. Synthetic invoice IDs are 4101–4132. All use a public Testnet example address and 648,000 zatoshis. Never send funds to a fixture.

## Reproduce the comparison offline

Run the commands below from `evidence/` with Node 22 or 24. The script reads the saved TSVs and imports the actual ZecLens trace and request modules.

```sh
node verify.cjs
```

| Controlled case | Observed |
| --- | --- |
| All link records in reverse order, correct IDs and scans | 32 of 32 pass |
| Exchange only the decoded QR texts for each unordered pair | 496 of 496 identify the QR stage |
| Exchange the links and the corresponding decoded QR texts | 496 of 496 identify the link stage |
| Two indistinguishable invoices and matching artifacts | Two rows held for review, no guessed partner |

Each of the 992 altered batches must flag exactly two rows, identify both reciprocal matches, identify the first stage, report only memo changes, pass every unaffected row and omit the tested raw values from shared JSON. One failure stops the script. [Recorded results](results.json).

The pair count is 32 × 31 ÷ 2. We decoded 32 original PNG files once, then permuted the text tables in memory. The 992 cases test matching logic on these fixed requests. They are neither 992 independent scans nor an estimate of sensitivity on production traffic. The separate Chromium case exercises actual PNG import. It used a headless session with local HTML, external requests blocked and device access disabled.

## Independently repeat the image scan

From this directory, with Python 3.12 and the scanner dependencies installed, the following commands are for a POSIX shell.

```sh
python3 -m pip install Pillow==13.0.0 zxing-cpp==3.2.2
python3 ../checks/scan.py png > rescanned.tsv
cmp scans.tsv rescanned.tsv
python3 ../checks/scan.py import-swap > swapped.tsv
node ../cli.js trace import-swap/invoices.tsv import-swap/links.tsv swapped.tsv
```

The final command intentionally exits 1. Its JSON should equal the browser report after parsing. All raw inputs used here are synthetic. Real scan tables expose the payment instructions.

## Provenance and optional regeneration

The [ZecPass ZIP 321 formatter](https://github.com/sabirovdanial5-ops/zecpass/blob/c6aa856df424e9eb733d572d2aabf1c7e04cf86b/zecpass/zip321.py) generated the links from the public Sapling test address in the ZecLens example. The ZecLens reference generator independently created the expected instructions. Segno 1.6.6 encoded the PNGs. ZXing-C++ 3.2.2 recovered the original URI bytes exactly. Only the public formatter was exercised. This experiment does not test the ZecPass bot, Ironwood, Telegram permissions, on-chain confirmation, or any real checkout. No defect in ZecPass is alleged. The swaps are deliberately injected by this experiment.

ZecPass source is not bundled. To regenerate, obtain and review the pinned Python file above. Its SHA-256 must be `21883ef4ccbebf21b94def7dca55a7483153039b178b3217479e8089985a41ad`. In a disposable copy, run the commands below. These rewrite the synthetic files.

```sh
python3 -m pip install segno==1.6.6 Pillow==13.0.0 zxing-cpp==3.2.2
python3 generate.py .. /path/to/zip321.py
node batch.cjs
node verify.cjs
```

OpenAI Codex prepared the companion scripts, synthetic fixtures, automated checks and documentation.
