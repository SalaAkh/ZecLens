# ZecLens demo for Zcash Build Weekend Kazakhstan

**Pitch** — A QR can scan successfully and still ask for five times the intended payment. ZecLens reads the pixels and compares each ZIP 321 output with a trusted invoice. Checkout developers can run the same comparison before shipping a change.

Use the bundled HTML or run `node service/start.js` from a clean terminal with no merchant settings. On the local server, `GET /api/config` should return `{"checkout":null}`. No wallet, keys, camera or funding are needed.

| Time | Action | What to point out |
| --- | --- | --- |
| 0–15 s | Choose **Original** | One Testnet recipient matches the café order for 0.025 ZEC. |
| 15–35 s | Choose **Extra recipient** | Output #0 stays the same. The extra transparent output adds 0.1 ZEC and raises the total to 0.125 ZEC. |
| 35–50 s | Choose **Exposed email** and open **AI remediation brief** | The local report identifies the email. The preview contains EMAIL, PUBLIC_MEMO and a memo change. No invoice text is sent to Overpay. |
| 50–65 s | Close the preview. Choose **Create → Read back this QR** | The checker decodes the rendered QR and compares the result with the draft. |
| 65–90 s | Run the comparisons below | The same rules can reject a changed checkout in CI. |

```sh
node cli.js compare examples/expected.txt examples/expected.txt
node cli.js compare examples/expected.txt examples/extra.txt
node cli.js compare examples/expected.txt examples/duplicate.txt
```

Expected exit codes are 0 for a match, 1 for the added recipient and 2 for an ambiguous duplicate. Run the commands individually in a shell that exits on errors.

**Overpay status** — The optional service sells a remediation brief for 0.001 Testnet ZEC. A merchant confirms a received payment and issues a one-hour receipt. Only redemption of a valid receipt can initiate a paid inference order. The merchant would authorize up to USD 0.25 from their Overpay credits. The public listing was verified. Order creation, polling and wallet confirmation used simulated responses. The local checklist is a preview.

**Scope** — A match does not prove ownership of an address, payment settlement or safety. Always source the reference independently. Use the included fixtures for the presentation and keep real invoices, personal data and credentials out of shared reports.
