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
| test/settlement.test.js | Nine tests covering mutual consent, replay, refunds, cap failures, expiry, duplicates, reverse and zero balances |
| evidence/ | Sample local settlement and a separate public testnet quote snapshot |

## Public testnet progress

Run `npm run quote:sepolia` to request new quotes. Optionally set `SEPOLIA_RPC_URL` to an Ethereum Sepolia RPC endpoint. The sample in `evidence/sepolia-quote.json` contains four fee tiers that returned quotes for 3 test USDC at block 12,268,258. A quote describes that block. Public PairClear deployment, two-party signing and a mined public settlement are outstanding. The next acceptance test is a single Sepolia receipt with both PairClear and Uniswap pool events plus evidence of the creditor's test USDC increase. ENS counterparty discovery is a subsequent milestone.

## Scope and provenance

The contract supports ordinary ERC-20s and one fixed token pair and fee tier per deployment. A dispute stays in the service books until both parties accept it. A signed receipt shows agreement on delivery terms. It does not establish whether the underlying work was accurate. This prototype is intended for local or public testnet demonstrations.

The local harness uses the factory artifact from @uniswap/v3-core 1.0.1 and the SwapRouter02 artifact from @uniswap/swap-router-contracts 1.3.1. Their ABIs and bytecode are in scripts/upstream with the distribution licenses. OpenZeppelin provides signature and token utilities. Ethers provides typed-data encoding and signature verification, and its license accompanies the standalone viewer. Hardhat and solc-js provide the local EVM and compiler.

Protocol references: [Uniswap Ethereum deployments](https://docs.uniswap.org/contracts/v3/reference/deployments/ethereum-deployments), [v3 core](https://github.com/Uniswap/v3-core), [swap router contracts](https://github.com/Uniswap/swap-router-contracts), [EIP-712](https://eips.ethereum.org/EIPS/eip-712).

## AI assistance disclosure

Codex generated the PairClear contract, fixture contracts, scripts, test cases, viewer, project configuration and documentation during this build. Codex executed the local demo, regression tests and the read-only public quote request. Protocol dependencies and upstream bytecode are attributed above. Aditya's independent implementation, testing and review should be documented as they occur.
