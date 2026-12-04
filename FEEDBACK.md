# Uniswap developer feedback

PairClear used Uniswap v3 contracts directly on Ethereum Sepolia. The payer owed exactly 3 test USDC after netting two invoices. It signed a WETH input ceiling and both parties signed the invoice manifest. The integration needed to deliver an exact amount to a third-party creditor.

## What worked

- QuoterV2 returned exact-output quotes for four fee tiers at the same observed block. Reading the factory first gave us a concrete pool address for later verification.
- SwapRouter02 let us set the creditor as recipient. The confirmed transaction includes both a transfer from the pool to the creditor and a v3 Swap event. We could verify the result independently of our UI.
- The published factory and router artifacts let our local tests exercise a real swap against seeded liquidity, including rejection when the cap is too small.

## Where a small example would help

An end-to-end Sepolia example that connects four pieces would shorten setup: the version-specific SwapRouter02 exact-output tuple, token decimal conversion, a capped approval with a refund, and a receipt assertion that the creditor received the requested output. Our local token uses 18 decimals while Sepolia test USDC uses 6. Showing both representations alongside the calldata would make unit errors easier to catch. The quote-to-receipt example could also show a genuine zero-liquidity or over-cap path. We used the onchain quoter and router in this build. We have no hosted Trading API usage or bug to report.

[Quote implementation](scripts/settlement/app.js#L60) · [Router call](contracts/PairClear.sol#L100) · [Public transaction](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f)
