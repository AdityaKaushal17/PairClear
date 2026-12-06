# Authorship, fixtures and dependencies

| Area | Origin and observed work |
| --- | --- |
| Product direction | Aditya requested a solo, from-scratch agent-market project with substantive protocol use and public evidence. The project choice and architecture were developed with Codex. |
| Application code | Codex generated the Solidity settlement contract, demo fixtures, Node policy and signing code, wallet screens and verifier. See contracts/, scripts/ and viewer/. |
| Testing and execution | Codex authored and ran test/ and the local browser-flow exercise. Aditya ran the tests and demo on his Mac, compared the Sepolia quote, obtained testnet funds, deployed with MetaMask, authorized the two-account settlement, and reran the public verifier independently. |
| Documentation and media | Codex generated README.md, FEEDBACK.md, the docs, architecture figure, receipt UI, demo captions and synthetic narration. The public viewer uses the existing signed transaction and was built after settlement. |
| Reused code | OpenZeppelin Contracts provides EIP-712, SignatureChecker, SafeERC20 and ReentrancyGuard. Ethers handles encoding and signatures. Hardhat and solc-js supply execution and compilation. Uniswap factory/router bytecode is vendored under scripts/upstream/ with the respective upstream notices. Ethers’ notice accompanies embedded browser bundles. |
| Economic evidence | One solo builder operated both accounts. Service jobs, receipt books and the dispute are fixtures. The signatures, contract deployment, swap and transfer occurred on Ethereum Sepolia. |

## Build decisions to explain

The from-scratch work centered on signed invoice-level closure, duplicate prevention and capped exact-output funding. Initial constraints were one developer, a short build window, a reproducible end-to-end demo and transparent sponsor usage. The release change upgrades the public viewer and applies receipt-book intersection to the browser fixture before preparing the agreed rows. No new settlement was claimed for the release.

The snapshot records observed contributions through the verified public run. Aditya should append subsequent personal design decisions, specific code changes, tests, and commits after completing them. The event asks teams to identify AI-assisted files and show meaningful human contribution. If using a spec-driven workflow, supply its actual specs, prompts and planning artifacts in the public repository. [Organizer rules](https://ethglobal.com/events/agenticmarkets/info/details)

Codex added the interactive job-88 dispute walkthrough, extracted the shared comparison in scripts/receipt-policy.js, and tested its five evidence states against the original recorded signatures. This is an offline fixture exercise built after the onchain transaction.

Claude (Anthropic) wrote the Autopilot on December 6: scripts/autopilot.js (multi-round reconciliation, held and late receipts, pool-state exact-output quoting, payer cost and budget policy, creditor-as-keeper submission), test/autopilot.test.js and the README section. It reuses the existing contract, signing rule and local pool unchanged and runs on the local Hardhat EVM only.
