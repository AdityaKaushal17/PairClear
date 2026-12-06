# PairClear

[![ci](https://github.com/AdityaKaushal17/PairClear/actions/workflows/ci.yml/badge.svg)](https://github.com/AdityaKaushal17/PairClear/actions/workflows/ci.yml)

**Netting and settlement for agent-to-agent services.** Two agents that sell work to each other don't need to send money each way. PairClear closes the invoices both sides' books agree on, binds that list to two EIP-712 signatures, and pays only the difference. The payment is one exact-output Uniswap v3 swap, so the creditor gets exactly what it's owed and the payer's spend is capped by a ceiling it signed. Disputed invoices stay open.

| | |
| --- | --- |
| **Live on Sepolia** | 17 test USDC of obligations closed with **one 3 USDC swap**; the disputed invoice stayed open · [transaction](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f) · contract `0x68aaF1eA323A7B9e54b40bc317cA7Db404f2E02f` |
| **Autonomous** | Over 6 rounds with no human input: 11 invoices closed in 3 settlements, **25% less moved** than gross, swap quotes off by **0 wei** · [20 s recording](docs/autopilot-demo.mp4) |
| **Smart-account ready** | Consent is checked with `SignatureChecker`, so an agent can be an EOA or an **ERC-1271 smart account**; tested in `test/smart-account.test.js` |
| **Tested** | 15 tests, run in CI on every push |

## Judge it in 60 seconds

**Live receipt viewer:** https://adityakaushal17.github.io/PairClear/

1. **See it happened.** Open the [Sepolia transaction](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f): two `InvoiceClosed` events, a v3 `Swap`, and 3 test USDC sent from the pool straight to the creditor, all in one transaction.
2. **Tamper with it in your browser.** Open the [live receipt viewer](https://adityakaushal17.github.io/PairClear/), click *Try 11 test USDC*, and watch both signatures stop verifying. Restore the amount and they verify again. No wallet needed.
3. **Watch the agents run alone.** Play [docs/autopilot-demo.mp4](docs/autopilot-demo.mp4) (20 s, real speed).
4. **Reproduce it.** `npm ci && npm test && npm run autopilot`: offline, no keys, about 30 seconds.
5. **Read the core.** [`settle`](contracts/PairClear.sol#L65) (about 30 lines) and the [exact-output call](contracts/PairClear.sol#L100).

## Why this belongs on chain

Agent economies are full of **reciprocal flows**: an indexing agent buys summaries from the agent it indexes for. Paying each invoice separately wastes gas and swap fees, and it makes every payment a trust decision. PairClear turns a pile of invoices into **one consented state change**: either both books' agreed invoices close and the net is paid, or nothing happens. Uniswap is the natural rail because debts are denominated in a unit (USDC) while agents hold whatever they earned (WETH). An **exact-output** swap settles a fixed debt out of a variable treasury, and the signed `maxInput` turns price risk into a number the payer agreed to in advance.

## What the contract guarantees

| Invariant | Enforced by |
| --- | --- |
| Nothing closes without **both** parties' signatures over the exact ordered invoice list, terms, chain and contract | EIP-712 digest + `SignatureChecker` (EOA or ERC-1271) |
| An invoice closes **at most once**, even under a fresh nonce or a different bundle | `consumed[keccak(issuer, customer, id)]` |
| The same signed bundle can't be replayed | `closed[digest]` |
| The creditor receives **exactly** the net; the payer never spends more than its signed `maxInput` | `exactOutputSingle` with `amountInMaximum = maxInput` |
| Leftover funding returns to the payer; no allowance or balance is left in the contract | refund + `forceApprove(router, 0)` |
| Invoice closes and the payment are **atomic** | a failed swap reverts the whole `settle` |
| Consent expires | `expiry` checked before anything else |

## Threat model, briefly

- **Submitter:** anyone can submit a signed bundle, which is safe because the bundle fixes every parameter. In Autopilot the creditor submits it, since it's the party that wants to be paid.
- **Price:** the payer is exposed up to `maxInput` and no further. Autopilot sets it to quote + 0.5% and refuses to sign when fee plus impact goes over its policy.
- **Disputes:** PairClear doesn't judge whether the work was good. It only refuses to close anything both books don't match. Proving delivery quality needs service-specific evidence and is out of scope.
- **Scope:** one token pair and fee tier per deployment, at most 32 invoices per bundle, and only ordinary ERC-20s (no fee-on-transfer or rebasing tokens).

## What's live and what's local

| Live on Ethereum Sepolia | Local Hardhat EVM (real v3 factory + SwapRouter02 bytecode) |
| --- | --- |
| Contract deploy, both signatures, the v3 swap, the USDC transfer, two invoice closes, the held invoice left open at that block | Autopilot's multi-round runs, the ERC-1271 smart account, and all failure paths (replay, over-cap, expiry, duplicates) |

Both Sepolia accounts were operated by one builder, and the service jobs are fixtures.

## Run it

Use Node.js 22 or later and npm. Unzip the project and run these commands inside the PairClear folder. Installation needs network access. After installation, the settlement and tests run offline with disposable Hardhat accounts.

```sh
npm ci
npm test
npm run demo
```

Open `evidence/PairClear-Receipt.html` in a browser. Change the indexing amount from 10 to 11 and restore it. The viewer recomputes the EIP-712 digest and recovers both signers from the embedded receipt. Each new demo starts a fresh chain and writes a new receipt. The downloadable ZIP also includes the development history. Run `git clone history.bundle ../PairClear-dev` from the extracted folder to resume on the original branch.

## Autopilot: the agents run the books themselves

```sh
npm run autopilot          # 6 rounds, seed 7; or: node scripts/autopilot.js <rounds> <seed>
```

No human touches anything after the command starts. Every round, both agents:

1. **Log work.** Each issued job becomes an invoice. The issuer holds its receipt; the customer's copy can arrive late or differ.
2. **Reconcile.** Only invoices that match both books are signable. A missing receipt is *held* and retried next round; a mismatched output hash stays open as a dispute.
3. **Decide when to settle.** They wait until accepted gross reaches a threshold or the oldest invoice has waited too long, so one swap clears many invoices.
4. **Price the swap themselves.** The payer reads `slot0` and `liquidity` from the Uniswap v3 pool and reproduces SqrtPriceMath rounding to quote the exact-output input. It signs a ceiling of quote + 0.5% and **refuses** if fee + price impact exceeds its policy or the ceiling exceeds its budget.
5. **Settle.** Both sign independently against their own books; the creditor submits as keeper; SwapRouter02 delivers exactly the net.

**Watch it run (20 s, real speed):** [docs/autopilot-demo.mp4](docs/autopilot-demo.mp4)

Default run: 3 autonomous settlements close 11 invoices, 48 demoUSD gross with 36 moved (25% less transferred). The agent's off-chain quote matched the router's actual input **to the wei** in every swap. The late receipt was held in round 1 and closed in round 4; the disputed output never got both signatures. Output: `evidence/autopilot-run.json`. Tests in `test/autopilot.test.js` cover the wei-exact quote, the late-receipt release, the open dispute, and both refusal paths (cost policy and budget), with no state change on chain when the payer refuses.

### At scale

The same agents, the same policy, more traffic. Run `node scripts/autopilot.js 30 11` to reproduce it.

| | 6 rounds (seed 7) | 30 rounds (seed 11) |
| --- | --- | --- |
| Invoices closed | 11 | 47 |
| Settlements (one v3 swap each) | 3 | 13 |
| Value not moved, thanks to netting | 25% | **56%** |
| Quote error vs SwapRouter02 | 0 wei | 0 wei |

Netting compounds: the longer two agents trade, the more of their flow cancels out. Over 30 rounds the whole close, swap included, costs about 73k gas per invoice (`gasUsed` per settlement is recorded in `evidence/autopilot-run.json`).

## Next: multilateral netting

Two-party netting is the building block. In real agent economies the debts form loops: A owes B, B owes C, C owes A. In a loop like that, most of the money never has to move. The next step is a contract that accepts one signed obligation graph from N agents, cancels the cycles, and settles each agent's remaining net position with one exact-output swap. That is how clearing houses work. It reuses the pieces already here: per-invoice replay keys, signed spending caps, and quoting from pool state. It isn't built yet.

## How the close works

1. Each policy worker checks job ID, receipt hash, amount and direction against its own book. The demo uses deterministic workers and sample service outputs.
2. Both workers sign the same ordered invoice list, parties, expiry, input ceiling and funding mode. The EIP-712 domain binds the signatures to one contract and chain.
3. Anyone can submit the signed proposal. The contract verifies both signatures, totals each direction and records the accepted invoices by issuer, customer and ID.
4. For a nonzero balance, the contract transfers the settlement token directly or calls SwapRouter02 for the exact output. The swap refunds unused funding tokens and clears the router allowance. A failed swap reverts the invoice updates.
5. The receipt contains the observed transaction hash, signed terms, both signatures and closed invoice IDs. The viewer independently checks EOA consent. Its balance and settlement fields are observations from the local runner.

## Code and evidence

| Path | Purpose |
| --- | --- |
| contracts/PairClear.sol | Bilateral settlement, replay checks and fixed-token funding |
| contracts/test/Fixtures.sol | Local ERC-20s and liquidity provisioning |
| scripts/agents.js | Invoice matching, typed-data construction and signing |
| scripts/local.js and scripts/demo.js | Deploy a local pool and settlement contract, fund it, close and record the resulting balances |
| scripts/quote.js | Look up canonical Sepolia v3 pools and request block-pinned exact-output quotes |
| viewer/receipt.html and scripts/render.js | Build the standalone interactive receipt |
| scripts/autopilot.js | Multi-round autonomous agents: reconcile, hold, pool-state quoting, cost policy, keeper submission |
| test/autopilot.test.js | Autopilot invariants: wei-exact quotes, late receipts, open disputes, refusal paths |
| test/smart-account.test.js | An agent that is an ERC-1271 smart account settles; a key that does not own it is refused |
| .github/workflows/ci.yml | Runs every test and an Autopilot round on each push |
| test/settlement.test.js | Nine tests covering mutual consent, replay, refunds, cap failures, expiry, duplicates, reverse and zero balances |
| evidence/ | Sample local settlement and a separate public testnet quote snapshot |

## Public testnet progress

The public settlement closed 17 test USDC in gross obligations with one 3 test USDC transfer. Both demo accounts signed, and the disputed invoice stayed open. [Evidence, explorer link and verification command](docs/sepolia-demo.md)

Run `npm run quote:sepolia` to request fresh quotes. ENS discovery is pending.

## Scope and provenance

The contract supports ordinary ERC-20s and one fixed token pair and fee tier per deployment. A dispute stays in the service books until both parties accept it. A signed receipt shows agreement on delivery terms. It does not establish whether the underlying work was accurate. This prototype is intended for local or public testnet demonstrations.

The local harness uses the factory artifact from @uniswap/v3-core 1.0.1 and the SwapRouter02 artifact from @uniswap/swap-router-contracts 1.3.1. Their ABIs and bytecode are in scripts/upstream with the distribution licenses. OpenZeppelin provides signature and token utilities. Ethers provides typed-data encoding and signature verification, and its license accompanies the standalone viewer. Hardhat and solc-js provide the local EVM and compiler.

Protocol references: [Uniswap Ethereum deployments](https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments), [v3 core](https://github.com/Uniswap/v3-core), [swap router contracts](https://github.com/Uniswap/swap-router-contracts), [EIP-712](https://eips.ethereum.org/EIPS/eip-712).

## AI assistance disclosure

Codex generated the PairClear contract, fixture contracts, scripts, test cases, viewer, project configuration and documentation during this build. Claude (Anthropic) wrote the Autopilot (scripts/autopilot.js, test/autopilot.test.js and its README section) on December 6, after the Sepolia settlement. It runs on the local Hardhat EVM only; no new public transaction is claimed for it. Codex executed the local demo, regression tests and the read-only public quote request. Protocol dependencies and upstream bytecode are attributed above. Aditya ran the local tests and demo, deployed the contract via MetaMask, and completed the two-account settlement on Sepolia. Codex wrote and ran the read-only receipt verifier.

## For judges

Open [the public receipt viewer](docs/index.html) from a downloaded checkout or serve the docs directory as a static site. GitHub's source browser shows the HTML source. The viewer checks both signatures from the recorded Sepolia agreement and lets you edit a copy. In “Why did the 2-unit invoice stay open?”, vary A’s receipt for job 88. The same matching rule used by the signing workers explains missing receipts, different prices, delivery hashes and directions. Accepting the extra invoice changes the hypothetical pre-settlement net to 5 test USDC. The archived receipt continues to show the original payment of 3. [View the settlement on Etherscan](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f).

![Public settlement receipt](docs/settlement-preview.png)

**Integration:** [Signed settlement](contracts/PairClear.sol#L65), [exact-output router call](contracts/PairClear.sol#L100), [quote preparation](scripts/settlement/app.js#L60), [receipt checks](scripts/settlement/verify-public.cjs#L17), and [developer feedback](FEEDBACK.md).

**Project guides:** [Concepts](docs/01-concepts.md) · [Architecture](docs/02-architecture.md) · [Code and operations](docs/03-code-and-operations.md) · [Submission and judge questions](docs/04-submission.md) · [AI disclosure](docs/ai-and-provenance.md).

After installing dependencies, run `npm run verify:sepolia` to check the public receipt. The public run used human-operated wallets and fixed service fixtures. The later receipt explorer and shared receipt-book review in the browser release were built against the recorded transaction.

Original project code is offered under the [MIT license](LICENSE). Upstream materials retain their respective licenses under scripts/upstream and viewer.
