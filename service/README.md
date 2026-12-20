# Optional Overpay integration

Run all commands from the repository root. The [static site](https://salaakh.github.io/ZecLens/) has no backend and always uses a local checklist.

This prototype offers checkout developers a short remediation plan and a suggested regression test in English or Russian. The free inspector runs independently. The default version shows the redacted input and a clearly labeled local checklist while merchant configuration is absent. The public [Overpay inference listing](https://overpay.com/docs/services/inference) can be checked anonymously. Wallet confirmation, order creation and delivery have been tested with simulated responses. No real payment or paid generation is required for the demo.

## Verify without spending

Run the commands below with no keys or wallet. Only `service/check.js` needs network access. It makes one anonymous GET request and checks the listing ID, USD authorization amount, model and prompt schema. It does not check a token, account balance or permission to place an order.

```sh
node service/check.js
node examples/privacy.js
node --test test/service.test.js
node build.js
node worker-build.js
node checks/worker.mjs
```

On Node 24 behind an environment proxy, use `node --use-env-proxy --use-system-ca service/check.js`. To show the offline flow, choose **Inspect → Exposed email → AI remediation brief**. The preview includes only the language, indicator names and changed fields. The exact email stays in the local report. The checklist is produced locally.

## Optional merchant setup for a paid run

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
