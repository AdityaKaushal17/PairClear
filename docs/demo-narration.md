# Demo narration

The draft video uses synthetic narration and captures of the working receipt page. Aditya can replace this audio with a personal walkthrough.

0:00 — Two services can buy work from each other all day. When one delivery is disputed, what are they actually willing to pay for? This is PairClear. You are looking at a recorded settlement on Ethereum Sepolia. Both test accounts were operated by Aditya. You can inspect the receipt without connecting a wallet.

0:17 — Start with the three invoices. Account A owes ten test dollars for indexing. Account B owes seven for a summary. The two fixture receipt books agree on those jobs. There is also a two dollar charge for an unmatched delivery. Account A has no accepted receipt for it. The two parties agree on seventeen in gross obligations, leaving just three due to B.

0:38 — What exactly did those two accounts authorize? Both signed the same typed agreement. It commits to the ordered invoice list, the two parties, the spending cap, and the expiry. Try changing the indexing invoice from ten to eleven in a copy. Now zero of the two expected signers match. Restore the signed amount, and both signatures verify again.

0:59 — The payer held wrapped test ether. The creditor wanted exactly three test dollars. A fixed input swap would make the amount received depend on the price. PairClear used Uniswap version three in exact output mode instead. The payer signed a maximum input. The router delivered the three units to the creditor, and the contract returned the unused funding.

1:20 — Here is the Solidity that makes that promise enforceable. PairClear gives the router a capped allowance, sets the creditor as recipient and sets the net amount as the exact output. After the swap it clears the allowance and returns the remainder. If the swap fails, the invoice closures in the same transaction roll back.

1:38 — There are two ways to test the result. The local regression suite checks what happens if someone presents the same invoices again under a fresh nonce, changes the cap, or tries to exceed it. The public verifier takes a second route. It reads the actual Sepolia transaction and its logs, recovers both signer addresses, and checks the transfer from the pool.

2:00 — At block twelve million, two hundred sixty eight thousand, five hundred twenty three, the creditor received three test U S D C. Two invoice keys closed. The third key was still unconsumed at that block. That last result comes from a historical contract read. The delivery dispute itself is fixture data. Open the transaction link or run the verifier to reproduce these checks.
