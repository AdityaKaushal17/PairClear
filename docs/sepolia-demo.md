# PairClear on Ethereum Sepolia

Two service invoices for 10 and 7 test USDC were accepted in opposite directions. Both demo accounts signed the same EIP-712 agreement. The deployed contract closed the two invoice IDs and funded the 3 test USDC residual through Uniswap v3. A separate 2-unit charge lacked a matching delivery receipt in the fixture books. Its invoice ID was still unconsumed at the settlement block.

| Observation | Value |
| --- | --- |
| Network and block | Ethereum Sepolia, 12,268,523 |
| Creditor transfer | 3 test USDC from the v3 pool |
| Swap input | 0.00006367548503502 test WETH |
| Signed input cap | 0.000064948994735721 test WETH |
| PairClear | 0x68aaF1eA323A7B9e54b40bc317cA7Db404f2E02f |
| Uniswap v3 pool | 0xFeEd501c2B21D315F04946F85fC6416B640240b5 |

[Settlement on Etherscan](https://sepolia.etherscan.io/tx/0x41e9bddbcfd245385e840496b851e8614a14aeeb74d5b56fd75019a3ba42036f) · [Structured evidence](../evidence/sepolia-settlement.json)

## Reproduce the check

From the repository root with dependencies installed, run:

```sh
node scripts/settlement/verify-public.cjs
```

This read-only command retrieves the transaction, recovers both signers from the signed invoice list, checks the emitted invoice keys and receipt events, and reads the disputed invoice’s status at the recorded block. Set SEPOLIA_RPC_URL to override the default Ethereum Sepolia RPC if needed.

The two accounts are operated by one solo builder. The service outputs and dispute are demo fixtures. The signatures, swap, token transfer and invoice closures are public testnet operations.
