# Sign-Check

**Status:** working prototype on Solana devnet, built for the Dev3Pack Global Hackathon (Best Agentic App on Solana).

Sign-Check is a pre-signing check for transactions that AI agents build for people. Agents let users ask for a transfer or token approval in plain language, but wallets show only raw instructions. Sign-Check decodes each transaction, simulates it on Solana devnet, and checks it against deterministic rules: unknown programs, transfers above a set amount, token approvals, and owner changes. It then compares the decoded effects with the user's original request, and any mismatch is high risk. Users see a plain-language card rated LOW, MEDIUM or HIGH, and can sign or reject. A rejection returns the reasons to the agent, which rebuilds the transaction and runs the check again. The AI writes the explanation only. The rules decide the risk level.

## How it uses Solana

Sign-Check uses Solana for the transaction layer. It builds unsigned transactions on devnet with @solana/web3.js and @solana/spl-token, simulates each one with simulateTransaction before signing, and sends it through the Phantom wallet adapter. An LLM agent only proposes the transaction and writes the explanation. The risk rules run on the decoded transaction, not on the AI's output.

## Run it

Requires Node.js 20+ and the [Phantom](https://phantom.com) browser extension switched to **Solana Devnet** (in Phantom's developer / testnet settings).

```sh
cd app
npm install
npm run dev        # http://localhost:5173
npm test           # offline tests for the parser, decoder and rules
npm run devnet-check   # optional: decode + simulate against real devnet
```

Optional: set `VITE_RPC_URL` in `app/.env` to use your own devnet RPC.

## Try it

1. Connect Phantom (devnet) and get test SOL from [faucet.solana.com](https://faucet.solana.com). The devnet RPC airdrop is closed.
2. Click **Create DEMO token** to mint 1,000 test tokens to yourself.
3. Ask the agent: `send 0.1 SOL to Alice`. The card shows LOW and "matches your request". Sign it.
4. Switch **Agent behaviour** to a compromised mode and ask again. The card shows HIGH and names the mismatch.
5. Click **Reject & tell the agent**. The agent gets the rejection codes and rebuilds the transaction from your request.

The "compromised agent" modes are a simulation of a prompt-injected or buggy agent, so the checks can be demonstrated safely.

## How the check works

| Step | What happens |
|---|---|
| Parse | A built-in rule-based parser turns the request into a structured intent (action, recipient, amount, token). |
| Build | The agent builds an unsigned v0 transaction from that intent. |
| Decode | Instructions for System, SPL Token, Token-2022, Associated Token Account, Compute Budget and Memo are decoded from the transaction bytes. Any other program is flagged. |
| Simulate | `simulateTransaction` on devnet, with before and after balances for your wallet and every token account touched. |
| Rules | Unknown program (HIGH), authority or owner change (HIGH), unlimited approval (HIGH), token approval (MEDIUM), transfer above your limit (MEDIUM), token not on your trusted list (MEDIUM), failed simulation (MEDIUM). |
| Intent match | Recipient, amount and token must match the request, and any extra action is HIGH. |

Code: [`app/src/core`](app/src/core): `intent.ts` (parser), `agent.ts` (builder), `decode.ts`, `rules.ts`, `chain.ts` (simulation).
