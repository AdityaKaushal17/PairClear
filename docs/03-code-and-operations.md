# Code walkthrough and operations

## Start with evidence

Open `docs/index.html` in a browser. Read the three invoice rows, click **Try 11 test USDC**, then restore the signed amount. All assets are embedded. This page uses the public Sepolia signatures. The separate `evidence/PairClear-Receipt.html` shows the local Hardhat run. The Sepolia CLI checks the network; the HTML checks archived consent offline.

## Follow the implementation in this order

| Source | Start here | What to inspect |
| --- | --- | --- |
| scripts/agents.js | review, signClose, invoicesHash | Each party compares the job ID, receipt hash, amount and direction against its own book. Unknown or inconsistent rows are held. |
| scripts/settlement/fixtures.cjs | prepareFixture | Independently constructed demo books feed both review calls. The same three jobs make the deployed example reproducible. |
| contracts/PairClear.sol | digestOf (line 56), invoiceKey (61) | The EIP-712 digest binds authorization to a deployment. The invoice key binds consumption to a pair and a stable ID. |
| contracts/PairClear.sol | settle (65) | Verify both signatures; limit to 32 rows; mark accepted IDs; derive gross, net, payer and creditor. Any failure reverts the settlement. |
| contracts/PairClear.sol | _pay (92), exactOutputSingle (100) | Direct transfers enforce maxInput in settlement-token units. Swap mode enforces the cap in funding-token units, sets the creditor as recipient, clears approval and refunds the excess. |
| scripts/quote.js | main | Checks chain ID, freezes a block number, reads token decimals and requests four fee-tier quotes against that same block. A missing pool or failed quote has its own status. |
| scripts/settlement/app.js | prepare, fund, sign, settle, verify | Wallet flow handles separate account selection, funding deficit, cap approval, both signatures, preflight simulation and mined receipt checks. |
| scripts/settlement/verify-public.cjs | main | A read-only check pinned to the published demonstration transaction. MetaMask wrapped the call, so the script locates its settle payload and binds it to the digest emitted by the actual PairClear address. |
| viewer/public.html and scripts/build-public.cjs | check and build script | Embeds the public terms, signatures, viewer code and ethers bundle. During an edit it recalculates invoice hash, typed digest and both recovered addresses. |
| scripts/sepolia/serve.cjs and deploy.js | deployment helper | Compiles PairClear locally and serves a loopback-only page. MetaMask signed a zero-value creation transaction with the four Sepolia constructor inputs. |
| scripts/local.js, scripts/demo.js and contracts/test/Fixtures.sol | setup, run, DemoLP | Creates demo tokens, real v3 factory/router bytecode, a funded pool and two signers on a local EVM. The token ledgers and service jobs are fixtures. |
| test/settlement.test.js and scripts/settlement/test-local.cjs | regression suite and wallet flow | Separate contract-level tests from the local wallet-flow exercise. Its quote is stubbed; the local swap actually executes. |
| scripts/compile.js and scripts/upstream/ | compile | Uses pinned solc-js and OpenZeppelin imports. Prepackaged v3 bytecode and upstream licenses are included for the local harness. |

## Walk the signed bytes

1. Encode rows as `tuple(bytes32 id,bytes32 receipt,uint128 amount,bool aOwesB)[]`. USDC 10 becomes the integer 10000000. Hash the encoded bytes with Keccak-256.
2. Build the `Close` typed message using `a, b, nonce, expiry, swap, maxInput, invoicesHash`. Its domain contains name PairClear, version 1, chainId 11155111 and the deployed address.
3. Recover both addresses with `verifyTypedData` and compare them to the two expected accounts. For this public record, the digest starts with `0x4b1753ce`. Merely finding a transaction sent by A would give no evidence that B accepted the manifest.
4. Decode the contract’s two invoice-closed events and its settlement event. Match the digest, addresses, gross, net and keys. Find the USDC transfer from the selected v3 pool to B, then confirm the pool emitted its swap event.
5. Query the held key using the settlement block as the block tag. A later settlement could change the current value. The historical check answers what happened at the time.

## Runbook on macOS

From the release repository root with Node 22+:

```sh
npm ci
npm test
npm run test:wallet
npm run verify:sepolia
npm run build:receipt
open docs/index.html
```

The checkout already includes the finished receipt. Only dependency installation and public RPC verification need network access. To run a fresh local example, use `npm run demo`; it regenerates local evidence with fresh local transaction details. To check changing market quotes use `npm run quote:sepolia`. If the RPC is unavailable, set `SEPOLIA_RPC_URL` to a functioning Ethereum Sepolia endpoint with historical state support. Keep any provider credentials outside Git. Fee estimates and testnet prices can change.

## How to reproduce without changing public state

| Question | Command or action | Expected observation |
| --- | --- | --- |
| Was B paid? | npm run verify:sepolia | receivedTestUSDC is 3 and bothEoaSignaturesVerified is true. |
| Is the disputed job still open at that block? | Same command | heldInvoiceConsumedAtSettlementBlock is false. |
| Does a signed cap survive editing? | npm test | Changing the cap is rejected. |
| Does a fresh nonce bypass invoice consumption? | npm test | Reusing a consumed key is rejected; creditor balance remains at the first payment. |
| What if a swap exceeds the cap? | npm test | Balances and invoice state roll back within that settlement. |
| Is the transaction still needed to record a demo? | Open docs/index.html and run the verifier | The existing public receipt supplies the evidence. Replaying the same close is intentionally rejected. |

The remaining regression cases cover mismatched service receipts, real exact-output payment and refund, duplicate rows in a single batch, expiry, reverse direction and zero net. The wallet-flow exercise simulates account switching and checks the UI can reopen a receipt.

## Known limits and handoff

The browser settlement form is tailored to this one example, and holds partial progress in browser local storage. The public verifier is deliberately specific to this transaction and wrapper layout. Contract-wallet signatures are accepted through OpenZeppelin SignatureChecker, while the public verifier covers the two EOA signatures used here. The local test tokens and Sepolia USDC use different decimals. Public metadata reveals counterparties, amounts and receipt hashes. Audit status is hackathon prototype; the initial install reported 21 npm audit findings. Review the current audit and runtime exposure separately before using the project beyond testnets.
