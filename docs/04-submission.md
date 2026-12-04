# Submission and demo guide

## What to do at 9 p.m. IST

1. Open the release. Double-click docs/index.html, try the 11-unit edit, then restore the signed amount. Run the public verifier from the repository root. The previously confirmed transaction supplies all the evidence; it costs nothing to replay the checks.
2. Make and document a meaningful contribution you can explain. One useful option is to distinguish a missing receipt from a mismatched price or output hash in the reviewer. Implement it yourself, test both branches, keep accepted rows identical, and describe the trade-off in your own words. Another option is to independently trace the matched invoice bytes from calldata to the event and document your findings and regression test. Record what you actually completed. ETHGlobal considers meaningful builder involvement when AI was used.
3. Confirm your source, review the third-party notices, FEEDBACK.md and AI disclosure, and keep the incremental Git history. Once ready, publish the release to your own public GitHub repository.
4. Review the draft demo video, then record your own explanation or use the reviewed draft. Include the public receipt link. If you host the receipt with GitHub Pages, use the docs directory and test the URL in a private browser window.
5. Complete the Uniswap developer feedback form using the public URL to your root FEEDBACK.md. Save its confirmation. Select **Building from Scratch**, **Finalist and Partner Prizes**, and the **Build with Uniswap** from-scratch prize on the event dashboard. Include the repo, video, contract, transaction and direct links to the implementation. Submit and verify the dashboard receipt.

**Official deadline:** Sunday, December 6, 2026 at 12 p.m. EST, or 10:30 p.m. IST. Target 8:30 p.m. IST to allow for upload or access problems. A 2–4 minute video is required. Retain time for any judging invitation. The current release targets the finalist competition and the Uniswap track. ENS discovery remains a possible future feature; it is outside this submission’s demonstrated integrations.

[Organizer rules](https://ethglobal.com/events/agenticmarkets/info/details) · [Official prize requirements](https://ethglobal.com/events/agenticmarkets/prizes) · [Uniswap feedback form](https://developers.uniswap.org/hackathon-feedback) · [Project dashboard](https://ethglobal.com/events/agenticmarkets/project)

## Resume the release on a Mac

Save the release ZIP to Desktop and extract it once. For a fresh checkout alongside your existing work:

```sh
git clone ~/Desktop/PairClear-Release/history.bundle ~/Developer/PairClear-release
cd ~/Developer/PairClear-release
npm ci
npm test
npm run test:wallet
npm run verify:sepolia
open docs/index.html
```

Your original ~/Developer/PairClear folder is separate. Keep any personal changes you made there. The cloned release has a local bundle as its origin. When you choose to publish, create an empty public GitHub repo in your own account. Use its exact URL:

```sh
git remote rename origin release-bundle
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPO.git
git push -u origin main
```

Replace YOUR-ACCOUNT and YOUR-REPO first. If your repo already has commits, use a review branch and inspect the differences before merging. Check that the public README displays its image and all three links to code, FEEDBACK.md, and the chain proof. Review the proposed MIT license for the original project before publication. It matches the original Solidity SPDX identifier. Vendored dependencies retain their own notices.

## Project form copy

**Name:** PairClear

**Tagline:** Two service agents agree on completed invoices and settle the difference in one exact-output payment.

**Description:** Two services buy work from one another. Their books agree on an indexing job and a summary, while a third charge lacks an accepted receipt. PairClear binds the accepted invoice list to two signatures, closes each invoice once, and pays the net balance. In our Ethereum Sepolia demonstration, 17 test USDC in gross obligations settled with a 3 test USDC transfer. The disputed invoice stayed open. Visitors can edit a copy of the signed proposal and see whether either original signer still matches.

**How it’s made:** Deterministic Node workers reconcile fixture receipts. A Solidity contract validates EIP-712 consent, blocks statement and invoice reuse, and derives the payer, creditor and amount. Exact-output mode uses Uniswap v3 SwapRouter02 to deliver test USDC directly to the creditor within the signed WETH ceiling. A wallet-free receipt viewer verifies the recorded signatures; a separate CLI checks deployed events, the token transfer and historical invoice state. The Sepolia signing flow used two MetaMask accounts operated by the solo builder. See docs/ai-and-provenance.md for the AI-assisted files and human work.

**Uniswap field:** QuoterV2 estimated WETH input for an exact 3 test USDC output. The deployed contract fixed the 0.01% pool fee and passed the signed maximum and creditor address into SwapRouter02.exactOutputSingle. The pool’s Swap event and its USDC transfer to the creditor appear in the same transaction as the two InvoiceClosed events. Link contracts/PairClear.sol around line 100, scripts/settlement/app.js around line 60, FEEDBACK.md and the transaction.

## Judge questions

| Question | Short answer |
| --- | --- |
| Why use a blockchain here? | Both counterparties can verify which invoice IDs closed and whether payment happened in the same transaction. Offchain receipt matching keeps the workload small. |
| Why Uniswap? | A held WETH and B was owed USDC. Exact-output execution fits a fixed-denomination debt; the signed cap bounds the payer’s exposure. |
| What was genuinely live? | Deployment, both account signatures, a v3 swap, the token transfer and two invoice closures on Sepolia. The businesses, services and their delivery books were demo fixtures. |
| Why did the 2-unit invoice stay open? | It was absent from A’s accepted book and excluded from the signed list. Its consumed key was false at the settlement block. |
| Does the demo prove an agent delivered good work? | The two signatures prove agreement on stated terms. Authenticating delivery quality needs service-specific evidence. |
| Can someone submit twice? | The statement digest blocks identical replays. A separate invoice key blocks billing for the same ID under a fresh statement. |
| What would you build after submission? | Pilot with two independent service operators. Measure repeated reciprocal volume, disputed-job frequency and net savings after gas before adding more payment rails. |

## Final review

- Public repository opens without login, with code, license selection, history, attribution, feedback and integration links.
- Run the tests and historical verifier in a clean checkout. Run the failure demo from docs/index.html.
- Open the video as a judge would. Verify duration, sound, legibility, captions and external access.
- Check your actual dashboard fields, eligibility and chosen track. Upload and submit personally. Keep the confirmation.
