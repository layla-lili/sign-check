# Sign-Check

**Status:** in development for the Dev3Pack Global Hackathon (Best Agentic App on Solana). This repository currently holds the research and planning report ([hackathon_idea_report.md](hackathon_idea_report.md)); the app code is being added.

Sign-Check is a pre-signing check for transactions that AI agents build for people. Agents let users ask for a transfer or token approval in plain language, but wallets show only raw instructions. Sign-Check decodes each transaction, simulates it on Solana devnet, and checks it against deterministic rules: unknown programs, transfers above a set amount, token approvals, and owner changes. It then compares the decoded effects with the user's original request, and any mismatch is high risk. Users see a plain-language card rated LOW, MEDIUM or HIGH, and can sign or reject. A rejection returns the reasons to the agent, which rebuilds the transaction and runs the check again. The AI writes the explanation only. The rules decide the risk level.

## How it uses Solana

Sign-Check uses Solana for the transaction layer. It builds unsigned transactions on devnet with @solana/web3.js and @solana/spl-token, simulates each one with simulateTransaction before signing, and sends it through the Phantom wallet adapter. An LLM agent only proposes the transaction and writes the explanation. The risk rules run on the decoded transaction, not on the AI's output.
