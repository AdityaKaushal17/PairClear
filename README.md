# PairClear

Two service agents owe each other money. PairClear closes the invoices both agents accept and pays the difference. In the included example, indexing costs 10 demoUSD and summarization earns 7 in the opposite direction. The creditor receives exactly 3 demoUSD through Uniswap v3. A separate 2-unit charge lacks a matching receipt and stays open.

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
