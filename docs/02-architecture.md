# Architecture and trust boundaries

![Runtime architecture](architecture.png)

## Follow one invoice through the system

1. **Reconciliation offchain.** A row contains a job ID, a receipt hash, an integer amount and a direction. The review function accepts a row only when its ID exists and its other three fields match the book. Intersecting the two reviews produces the common list. The released browser helper now uses the same rule to assemble its fixed demo manifest. The earlier public run used the two preset accepted rows. The archived transaction records the agreed list.
2. **Quote and consent.** The quote probe can compare four v3 fee tiers. The deployed contract fixes the 100 tier, equal to 0.01%. The settlement UI queries QuoterV2 for its exact three-unit output, adds a rounded-up 2% input margin, and rejects a quote above the demo ceiling of 0.0001 test WETH. It binds the terms to a one-hour window and checks the local digest against the contract.
3. **Funding and signing.** A can wrap the missing test WETH and approve PairClear for the cap. A and B sign separately. The EIP-712 domain binds Ethereum Sepolia and the deployed contract. The creditor can sign without funding a gas balance. The signed message contains the invoice hash; the application supplies the readable invoice context.
4. **Settlement onchain.** Any caller can relay a valid signed proposal. PairClear verifies both parties, expiry and the invoice count (1–32), derives stable invoice keys and calculates directional totals. It closes a zero-net batch directly. A direct-token batch uses transferFrom. Swap mode transfers capped input, calls SwapRouter02, sends the exact output directly to the creditor and refunds any unused input.
5. **Evidence and replay.** The contract emits InvoiceClosed for each accepted row and one Settled event. A read-only verifier recovers signer addresses, checks the digest against PairClear’s emitted events, finds the v3 swap and USDC transfer, and reads consumed at the settlement block. The public receipt page embeds the verified agreement so anyone can repeat the signature check offline.

## What lives where

| Location | State or operation | Trust assumption |
| --- | --- | --- |
| Service workers | Work outputs, accepted receipt books, trading policy | Each party controls what it accepts. Real delivery and quality are external to the contract. |
| Browser and MetaMask | Example manifest, displayed quote, selected account and typed signatures | A user approves the displayed network and terms. Two accounts represent both roles for this demo. |
| Browser local storage | In-progress agreement, signatures and submitted hash | Used for recovery on this browser and origin. Public proof is recoverable independently from Sepolia. |
| PairClear contract | Immutable tokens, router and pool fee; closed digests and consumed keys | The configured router and ordinary ERC-20 behavior underpin payment. The contract has no admin path for updating these addresses. |
| V3 pool, router, quoter | Price discovery, capped swap and transfer to creditor | A quote can become stale. The transaction itself enforces the cap and output. |
| RPC and artifact | Transaction, logs, historical key status and archived signatures | CLI verification needs a Sepolia node able to serve the block and historical call. The static viewer verifies consent from a snapshot. |

## Two hashes with different jobs

The manifest hash is Keccak over ABI-encoded rows in order. Adding the domain and signed terms produces the statement digest. The separate invoice key is Keccak over issuer, customer and job ID. The same job cannot be charged twice for the same ordered pair in this deployment even if the amount, nonce or expiry changes. The issuer must give the same underlying job a stable ID. Assigning a new ID to the same work is a business-level duplicate that counterparties must catch.

## Failure and recovery

| Condition | Observable result |
| --- | --- |
| Missing local receipt | Local worker refuses the row; a batch of mutually accepted jobs can proceed. |
| Changed amount after signatures | Recomputed digest changes. Both originals fail the expected-address check. |
| Expired or duplicate statement | Contract reverts with Expired or AlreadyClosed; a reused invoice under a fresh statement reverts with InvoiceUsed. |
| Insufficient allowance, liquidity or signed cap | The settlement transaction reverts; the user can review a fresh quote. |
| Lost browser state after broadcast | Use the public hash and verifier. Check consumed keys before preparing another close. |
| Existing confirmed statement reopened | Check receipt reads the saved hash. The judge-facing page works independently of local storage or a connected wallet. |

## Boundaries of the public proof

The deployment is specific to two token contracts and one fee tier on Sepolia. Receipt hashes and settlement metadata become public for submitted jobs. The offchain disputed invoice was excluded from calldata. No assumption of private oracles, ZK proofs, dispute arbitration, global invoice uniqueness or measured gas savings is needed to explain the demo. The nine tests describe observed cases; production deployment would require broader threat modeling, token behavior review and independent verification.

[Public deployment](https://sepolia.etherscan.io/address/0x68aaf1ea323a7b9e54b40bc317ca7db404f2e02f) · [Uniswap deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments)
