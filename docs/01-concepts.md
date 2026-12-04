# Concepts and worked example

## The problem

Imagine two services that are each other's customers. An indexing service supplies search results; a summarization service turns results into reports. If each bills after every delivery, they need to reconcile two ledgers and decide what to do when a delivery is missing. PairClear allows the two counterparties to agree on a subset of invoices, pay the difference and preserve a record of exactly which invoices were closed. The first customer hypothesis is a marketplace with frequent repeat transactions between the same pair. The demo establishes the mechanics. Customer demand and savings after gas still need measurement.

## Work the example yourself

| Job | Who owes whom | Amount in test USDC | Evidence | Result |
| --- | --- | ---: | --- | --- |
| Indexing, job 87 | A owes B | 10 | Both fixture books match the receipt hash and invoice terms | Accepted |
| Summary, job 12 | B owes A | 7 | Both books match | Accepted |
| Indexing, job 88 | A is billed by B | 2 | A lacks an accepted delivery receipt | Held offchain |

The signed gross is 17. A owes ten and is also owed seven, so A pays B three. Including the disputed invoice would change the payment to five and would require a different signed agreement. In the confirmed transaction B received 3,000,000 USDC base units. USDC uses six decimals here. Test WETH uses eighteen. An allowance, a signed spending cap and the amount actually spent are three distinct numbers or permissions.

## The vocabulary behind the buttons

| Concept | What it does here |
| --- | --- |
| Service receipt | A job output identifier hashed by the fixture. Both books must agree on it. The hash commits to bytes; assessing the work itself belongs to the services. |
| Bilateral netting | Opposing accepted debts between two accounts cancel up to the smaller amount. Gross measures invoices closed; net measures money owed. |
| Manifest | An ordered list of job IDs, receipt hashes, amounts and directions. Reordering rows changes its hash. |
| EIP-712 | Each wallet signs typed fields and a domain containing chain ID and contract. The message binds both parties, funding cap, expiry, funding mode, nonce and the manifest hash. |
| Allowance | Permission given to a token contract for a spender to transfer up to an amount. The settlement needs both signatures even if the payer approved WETH. |
| Exact output | The receiver gets a specified number of USDC units. The amount of WETH spent varies with the pool price. The signed maximum bounds it. |
| Atomicity | If the swap reverts, the consumed-invoice writes and transfers in that settlement roll back together. Earlier wrapping and approval are separate transactions. |
| Replay protection | A closed statement digest cannot settle twice. A consumed invoice key also blocks reuse when a new statement uses a new nonce. |
| Gas | The account submitting a transaction pays the network separately. The test WETH spent on the swap excludes gas. |

## What the numbers establish

The payer signed a maximum of 0.000064948994735721 test WETH. The swap consumed 0.000063675485035020. The difference was 0.000001273509700701 test WETH. The contract returns unused funding to the payer in the same settlement. The two closed invoice events identify the accepted jobs, the USDC transfer names B, and a historical state read shows the held key was unconsumed in block 12,268,523. An unconsumed key proves it was open in this PairClear instance. The missing-delivery reason comes from the fixture.

## How much autonomy is present?

The local Node workers apply deterministic acceptance rules to separate fixture books and sign with local test accounts. In the public run, Aditya controlled both MetaMask accounts and approved both signatures. The browser uses an example workload. It does not call an LLM or execute real paid indexing jobs. The protocol can be called by an autonomous service with its own signing policy. A production pilot would need authentic service receipts, tenant separation, stable invoice IDs and independent counterparties.

## Check your understanding

- If A owes B 7 and B owes A 10, the payer reverses and B pays A 3.
- If the two sides each owe 10, both invoices can close with zero token movement.
- If the swap needs one wei more than the authorized maximum, settlement fails and both invoices remain available.
- If both parties intentionally sign a new agreement that includes a previously held, unconsumed job, it can close later. The UI here demonstrates the single confirmed pair and its fixed invoice set.

[Typed-data standard](https://eips.ethereum.org/EIPS/eip-712) · [Confirmed public settlement](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f)
