# Hackathon Idea Report: Dev3Pack Global Hackathon, Agentic Track

*Research date: 2026-11-29. Sources: Colosseum Copilot (skill v2.2.0, project records from Renaissance 2024 through Crypto World's Fair 2026), plus the public pages linked below. Colosseum Copilot data covers Colosseum hackathons only. It has no record of the Dev3Pack event.*

**Track details (from a members-only page screenshot the user shared on 2026-11-29; not publicly verifiable):** "Best Agentic App on Solana" (AI), 1st place 250 USDC. Brief: "Build something where AI and Solana each do real work… use AI to make on-chain activity smarter, safer or easier." The listed starter ideas include (a) agents with **spending limits** (Idea B), (b) **natural-language requests turned into transactions "with clear confirmation before signing"**, and (c) **security tools that "explain what a transaction will do or flag risky programs, tokens and wallets before a user signs"** (Idea A). **Goal and constraint (from the user):** under 5 hours to build and submit; the aim is a useful, not-yet-overbuilt project, and winning is not required.

---

## 1. Summary

**Recommendation: Idea A, reframed for the agentic track as a pre-sign check on transactions that an AI agent builds for a human to sign. It is not a recommendation to build A as a generic explainer.**

Both ideas are crowded. Idea A's concept appears in about 20 hackathon entries, and Idea B's in about 20 more. Within Copilot's category for Idea B ("Agent wallets, spend limits & trust"), Frontier alone produced 144 projects. A is still the better bet for three reasons. First, the strongest B entries (REIN, Enclz, AgentGuard Protocol) enforce limits on-chain with Anchor programs and x402 flows. An off-chain policy engine built in a few hours would look weaker than that bar. Second, a convincing A demo needs no on-chain program: it can rely on decoding plus `simulateTransaction`. Third, the one prize-winning project in A's category, [Sudont](https://colosseum.com/projects/explore/sudont) (Frontier winner, $10,000), won with a demo aimed at agents, in which the agent read a policy denial and corrected itself. The plain human-facing explainer has been built many times without a recorded win (SolGuard, WalletPulse Guardian, ChainGPT, SolExplain, WaitWhat.sol). So the angle should be: **"an AI agent prepares the transaction and the human signs it. Before they sign, show in plain language whether the transaction does what they asked, flag the risks, and give the agent the reason for any rejection so it can try again."** Similar "intent versus simulated effect" work already exists for agents that sign their own transactions (Ostira and AVAL, both Crypto World's Fair entries whose results have not been announced). Differentiation will therefore come from the human-signer user experience and the quality of the demo, not from novelty.

**Fit with the track:** the reframed idea combines two of the track's own starter ideas: (b) a natural-language request turned into a transaction with clear confirmation, and (c) a pre-sign explanation and risk flag. Because both ideas are on the starter list, other Dev3Pack entrants will likely build (b) or (c) on their own. The **intent match** ("does this transaction do what you asked your agent?") is what sets it apart. A recheck on 2026-11-29 for agent-built transactions signed by a human found mostly agent-self-signing guards (Ostira, AVAL, Graphite, Agent Guard). Copilot also surfaced Signed AI (on-chain audit trails of agent decisions) and SolIntent (a natural-language interface on devnet). I read only their one-line summaries, and neither appears to check agent-built transactions before a human signs.

---

## 2. Comparison table

| | **Idea A: Tx explainer + risk flagger** (reframed) | **Idea B: Spending-limited agent** |
|---|---|---|
| **Overlap** | **High.** About 20 close matches. 234 projects in Copilot's "On-chain security & risk-control" category, counted by main category across Renaissance to Frontier. | **High, and higher than A.** About 20 close matches. 150 projects in Copilot's "Agent wallets, spend limits & trust" category, 144 of them from Frontier alone. Commercial products (Crossmint, Turnkey) also advertise agent spending limits. |
| **Distinct angle** | Checks transactions an agent builds for a human to sign. Compares the user's chat request with the decoded and simulated effects. Rules decide, the LLM only explains, and the rejection reason goes back to the agent. | Hard to find. Per-transaction caps, daily caps, allowlists, audit logs and x402 flows are all already demonstrated, many with on-chain enforcement. |
| **Feasibility (working demo)** | **Good.** Roughly 6–9 focused build hours for the 4-feature MVP below, on devnet, with no custom program. *(My estimate, unverified.)* | **Good off-chain** (roughly 4–6 h). **Poor on-chain** (an Anchor program for caps and allowlists adds an estimated 6–10+ h). Without on-chain enforcement it is weaker than the median close match. |
| **Demo risk** | **Medium.** Decoding v0 transactions with address lookup tables, devnet RPC reliability, and LLM latency during a live demo. | **Low** for the off-chain version (deterministic). **Medium-high** for on-chain (program deploy and debugging). |
| **Prize fit** | **Better.** The track's starter list names both a natural-language request turned into a transaction "with clear confirmation before signing" and pre-sign security tools. The agentic loop (the agent proposes, the guard checks, the agent re-plans) also matches the pattern of the only winner in its category (Sudont). *The judging rubric was not provided.* | **Weaker.** 1 winner among 150 projects in its category (Mercantill, Cypherpunk Stablecoins 4th). 0 winners among the 144 Frontier projects, against a Frontier-wide rate of 28 winners in 2,858 projects. The numbers are small, so treat this as a weak signal. |

Counts come from Colosseum Copilot data: projects by main category, across Renaissance, Radar, Breakout, Cypherpunk and Frontier. Crypto World's Fair projects did not appear in the category counts, and that event's results have not been announced.

---

## 3. Closest existing projects

### Idea A: Transaction explainer and risk flagger

Overlap is **high**. The exact concept (decode, explain in plain English, assign a risk level, then sign) has been built repeatedly, including the specific rules in your brief: approvals, `SetAuthority` and owner changes, unknown programs. None of the five closest matches won a prize. Some of the entries' pitch videos showed no working product.

| # | Project | Event | What it does (from its Copilot record) |
|---|---|---|---|
| 1 | [SolGuard](https://colosseum.com/projects/explore/solguard-3) | Frontier, no award | Next.js app. Runs `simulateTransaction` on an unsigned base64 transaction, then has Claude explain the logs and balance changes in plain English and assign a risk level (safe/low/medium/high/critical). Also includes a token-approval manager and a revoke action. The pitch video showed no demo. |
| 2 | [WalletPulse Guardian](https://colosseum.com/projects/explore/walletpulse-guardian) | Frontier, no award | Deterministic verdicts (green/yellow/red) from a wallet-history engine plus a pre-sign simulation engine. Flags `Approve`/`ApproveChecked`, `SetAuthority` and `Assign`. Its motto is "Rules decide. AI explains." This is the closest match to your proposed rule set. |
| 3 | [ChainGPT](https://colosseum.com/projects/explore/chaingpt) | Breakout, no award | Chrome extension that intercepts `window.solana` sign calls, parses instructions, checks programs against verified and flagged lists, and explains the transaction with GPT. The demo shows a Jupiter swap marked safe and a Moonshot swap marked unsafe. |
| 4 | [Second Look](https://colosseum.com/projects/explore/second-look) | Crypto World's Fair, results not announced | Simulates a proposed transaction on devnet before signing and reports its effect on the wallet. |
| 5 | [Solana Clear Signing SDK](https://colosseum.com/projects/explore/solana-clear-signing-sdk) | Crypto World's Fair, results not announced | Open-source Rust and Swift SDK that turns supported instructions into readable actions, amounts and addresses using enriched IDLs. Aimed at wallets. |

Other near matches: [SolExplain](https://colosseum.com/projects/explore/solexplain), [WaitWhat.sol](https://colosseum.com/projects/explore/waitwhat.sol), [TxLens](https://colosseum.com/projects/explore/txlens), [Airwave wallet](https://colosseum.com/projects/explore/airwave-wallet), [SolShield](https://colosseum.com/projects/explore/solshield-1), [Solana Sentinel](https://colosseum.com/projects/explore/solana-sentinel), [TxScope](https://colosseum.com/projects/explore/txscope) and [PreSign](https://colosseum.com/projects/explore/ai-web3-security-agent-and-defender) (both for Squads multisig proposals), and [Agentic Bro](https://colosseum.com/projects/explore/agentic-bro-wallet-prorection).

**Incumbent outside hackathons:** Phantom acquired Blowfish on Nov 19, 2024. Blowfish provides transaction and message previews that "warn you about potential risks" ([Phantom blog](https://phantom.com/learn/blog/phantom-acquires-blowfish)). Judges will likely ask why anyone needs this when Phantom already warns. That is one more reason to target agent-built transactions rather than generic ones.

**Matches for the reframed agentic angle (overlap: high).** All of these are Crypto World's Fair entries whose results have not been announced:
- [Ostira](https://colosseum.com/projects/explore/ostira): the agent declares its intent ("pay Alice 500 USDC"), Ostira simulates the unsigned transaction and compares it with that intent.
- [AVAL](https://colosseum.com/projects/explore/veto-1): simulates unsigned agent transactions and turns the diff into structured effects to catch prompt injection.
- [Graphite](https://colosseum.com/projects/explore/graphite): semantic pre-sign check for agents, returning Approved, Blocked or Inconclusive.
- [Agent Guard](https://colosseum.com/projects/explore/agent-guard-1): decodes transactions, applies policy, and flags them for human review.

**Gap or angle that remains:** these four protect **agents that sign their own transactions**. Your original design has a **human** signing after reading an explanation. Keep that, and make the transaction source an AI agent (for example a chat agent that builds swaps and transfers, as [Synto](https://colosseum.com/projects/explore/synto), Breakout AI 6th, does). The distinct pitch is: *"Your agent built this transaction. Here is, in plain words, whether it does what you asked, what else it does, and how risky it is. If you reject it, the agent learns why and rebuilds it."* None of the records I read from Copilot's results combines all three of these: a human signer, an agent-built transaction, and a rejection reason fed back to the agent. Missing results do not prove nobody has built it.

### Idea B: Spending-limited agent

Overlap is **high**, the most saturated of the two ideas. Every feature in the brief (per-transaction cap, daily cap, program and recipient allowlist, blocked-request log) appears in several projects, most with **on-chain** enforcement. Crossmint ("Define spending limits, approved destinations, and expiration dates, enforced onchain", Solana listed among its chains, per [its product page](https://www.crossmint.com/products/agentic-wallets)) and Turnkey ("spending caps" and destination allowlists for agents, per [its docs](https://docs.turnkey.com/solutions/company-wallets/agentic-wallets); Solana-specific policy fields are not shown on that page) sell this commercially.

| # | Project | Event | What it does (from its Copilot record) |
|---|---|---|---|
| 1 | [Enclz](https://colosseum.com/projects/explore/enclz) | Frontier, no award | Anchor program with PDA-enforced per-spend limits, daily allowances, hourly caps and recipient whitelists. Fleet dashboard, CLI and MCP and SKILL.md onboarding, x402 pay-per-request. The demo shows an allowed transfer and a blocked one with a policy error. |
| 2 | [AgentGuard Protocol](https://colosseum.com/projects/explore/agentguard-protocol) | Frontier, no award | Anchor guard program: policy vault, merchant allowlist, per-transaction and 24-hour limits, pause, `PaymentReceipt` PDA, and an x402 flow that rejects over-limit payments before funds move. |
| 3 | [REIN](https://colosseum.com/projects/explore/rein-trust-gated-wallet-for-ai-agents) | Frontier, no award | Anchor policy engine: daily and per-transaction caps, allowlists and blocklists, expiry, pause, step-up approvals, `SpendReceipt` PDAs with disputes, and optional shielded execution through Umbra. |
| 4 | [AgentWallet](https://colosseum.com/projects/explore/agentwallet) | Frontier, no award | "Brex/Ramp-style spend controls for AI agents": Next.js control plane, hosted agent wallets, audit log, policy simulator, Telegram bot, x402 settlement. |
| 5 | [AgentPay](https://colosseum.com/projects/explore/agentpay) | Crypto World's Fair, results not announced | On-chain spending policies: authorized agents, approved recipients, per-transaction and daily limits, expiry, emergency pause. |

Other near matches: [x402guard](https://colosseum.com/projects/explore/x402guard), [CAPKEY v2](https://colosseum.com/projects/explore/capkey-v2), [OnLeash](https://colosseum.com/projects/explore/onleash-2), [Onleash](https://colosseum.com/projects/explore/onleash) (Token-2022 transfer hooks), [PolicyRail](https://colosseum.com/projects/explore/agenttreasury), [Solanaut](https://colosseum.com/projects/explore/solanaut), [Aegis](https://colosseum.com/projects/explore/aegis-18), [Burnrate Vault](https://colosseum.com/projects/explore/burnrate-vault), [Agent Guardrails](https://colosseum.com/projects/explore/agent-guardrails), [SentinelAi](https://colosseum.com/projects/explore/sentinelai-1), [ChainWrit](https://colosseum.com/projects/explore/writ), [REINS](https://colosseum.com/projects/explore/reins), [Warden Pay](https://colosseum.com/projects/explore/warden-pay).

**Gap or angle:** I found no clear gap that could be built in hackathon time. AVAL's own description names one critique of B: "wallet policies only check limits, programs and allowlists. They cannot tell that a transfer within the limit was never what the user asked for." That critique points back toward Idea A's angle.

### Prize-winning projects in similar categories

Each award comes from the project's Copilot record:

- **[Sudont](https://colosseum.com/projects/explore/sudont)**, Frontier winner, $10,000. Local RPC sidecar and "execution firewall" that simulates state diffs with LiteSVM. Its pitch showed an agent blocked by a policy (`SUDONT_POLICY_DENY`) that interpreted the denial, scaled down the transfer and resubmitted it. The pitch also showed MEV-sandwich blocking and trojan-contract detection, all running live against mainnet slot data with latency figures. Primary category: on-chain security, medium confidence. Secondary category: agent control plane.
- **[Mercantill](https://colosseum.com/projects/explore/mercantill)**, Cypherpunk Stablecoins 4th place, $10,000. "Enterprise banking infrastructure for AI agents": audit trails, team controls and spending safeguards, built on Squads Grid. It is the only winner in the "Agent wallets, spend limits & trust" category. Its Copilot record has no repository, pitch or demo summary, so I can't describe more than its own description says.
- **[NetSepio](https://colosseum.com/projects/explore/netsepio)**, Radar DePIN 4th place. Its on-chain security placement is low confidence (tentative), and it is not comparable to either idea.
- An adjacent agentic winner: **[Clawpump](https://colosseum.com/projects/explore/clawpump)**, Frontier winner, $10,000. It deploys autonomous DeFi agents and claims "$65M+ volume. 3K+ agents. ~$650K in rev" (a team claim, unverified).

**What the winners had in common**, from these records (my reading, not a causal claim):
1. Each was a **real system with a concrete buyer**: quant and agent operators for Sudont, enterprises for Mercantill, traders for Clawpump. None was a generic "make Web3 safer for everyone" tool.
2. Each was **built on serious infrastructure**: LiteSVM, Squads Grid, 80+ integrated tools.
3. The demos **showed the product working**. Sudont showed live blocks and agent self-correction. Several non-winning close matches had pitch videos with no product on screen (SolGuard, WalletPulse Guardian, AgentWallet).

---

## 4. Recommended MVP scope (Idea A, reframed)

**Name idea (placeholder):** "Sign-Check", a check on agent-built transactions before a human signs.

**At most 4 features:**
1. **Agent proposes a transaction.** A chat agent turns a request ("send 0.1 SOL to X", "approve Y to spend 5 USDC") into an unsigned **devnet** transaction. Supported actions: SOL transfer, SPL transfer, SPL `Approve`. Pasting a raw base64 transaction also works.
2. **Decode and simulate.** Decode instructions for the System, SPL Token, Token-2022, Associated Token Account, Compute Budget and Memo programs. Run `simulateTransaction` for balance changes. Label any other program ID "unknown program".
3. **Deterministic rules, plus an intent match.** The rule set returns low, medium or high risk with reasons: unknown program, transfer above a user-set amount, delegate or approval granted, `SetAuthority` or account owner change, and a mint not on a small allowlist. Separately, compare the user's original request with the decoded effects (recipient, amount, mint), and treat any mismatch as high risk. The LLM writes the explanation only. It never decides the risk level.
4. **Explain, then gate signing.** A plain-language card ("This will send 0.1 SOL to 7xK…; it also grants Program Z permission to move your USDC → HIGH") with Sign or Reject through Phantom on devnet. A rejection returns the structured reasons to the agent, which rebuilds the transaction and the check runs again.

**Time plan for under 5 hours (my estimate, solo, TypeScript, devnet):**
| Time | Work |
|---|---|
| 0:00–0:30 | Scaffold a Vite or Next.js app with Solana wallet-adapter (Phantom, devnet) and fund a devnet wallet. |
| 0:30–1:30 | Feature 1: an LLM call turns the chat request into JSON `{action, to, amount, mint}`, and code (not the LLM) builds the transaction. Add a "compromised agent" toggle that appends a hidden `Approve`. |
| 1:30–2:30 | Features 2 and 3: decode with `SystemInstruction` and `@solana/spl-token` `decodeInstruction`, run `simulateTransaction`, apply the rules, then the intent match against the JSON. |
| 2:30–3:15 | Feature 4: build the explanation card from **templates** (deterministic, fast, no LLM latency in the demo), add Sign and Reject, and send the rejection reason back to the agent so it rebuilds. |
| 3:15–4:15 | Fix bugs, write the README (what it is, how to run it, the rules list), and record the 3-minute video. |
| 4:15–4:45 | Buffer, then submit. |

**Cut first if behind:** the agent rebuild loop (show a rejection only), simulation (decode only), and the raw-transaction paste box. **Never cut** the intent-match check: it is the one part that sets this apart from the crowded entries.

**Out of scope:** a browser extension that intercepts every dApp, mainnet, scam or OFAC databases, Jupiter and other DeFi program decoding, full address-lookup-table edge cases, an on-chain program, spending-limit vaults (Idea B), and mobile.

**3-minute demo script:**
- **0:00–0:20 Problem.** "Agents now build transactions for people. Wallets show you what a transaction does, but not whether it is what you asked your agent for." Show one line: Phantom previews exist, but intent checks don't.
- **0:20–1:00 Happy path.** Type "send 0.1 SOL to Alice." The agent builds the transaction, and the card reads "Sends 0.1 SOL to Alice (matches your request) · LOW". Sign in Phantom on devnet and show the confirmed signature.
- **1:00–1:50 Attack path.** Turn on "compromised agent" mode, which simulates a prompt-injected agent. The same request now produces a transaction that also includes `Approve` for an unknown delegate. The card reads "Your request: send 0.1 SOL. This transaction ALSO lets 9fQ… spend all your USDC. Unknown program. HIGH", with each rule that fired listed.
- **1:50–2:30 Agent loop.** Click Reject. The agent receives `{rejected: delegate_approval_not_requested}`, rebuilds a clean transaction, and the card shows LOW, matching the request. Sign it.
- **2:30–3:00 Why it matters and what's next.** Rules decide and the AI only explains, so the verdict is auditable. Next steps: an SDK for agent-wallet apps and more program decoders. Close on the repository link.

**Spike:** **Not built.** Research took well under 4 hours and the recommendation is clear enough. I still held back, for two reasons. The brief puts building out of scope unless a spike is warranted. And the Dev3Pack track rules and judging criteria (open question 1) are unverified, and they could change the framing. Once those are confirmed, a 1–2 hour spike of features 2 and 3 (decode, simulate and rules against a crafted devnet transaction) is the right first build step.

---

## 5. Open questions and unverified claims

1. **Dev3Pack event details are partly confirmed.** Copilot has no Dev3Pack data, and the event pages are members-only. The user shared a screenshot of the track name, the 250 USDC first prize, the brief and the starter ideas (summarized at the top of this report). Still unknown: the judging rubric, the deadline time, submission requirements (video, repository, live link), and whether pre-existing code is allowed. The nearest verifiable Colosseum precedent is the separate Agent Hackathon (Feb 2–12, 2026). Its [announcement](https://blog.colosseum.com/announcing-colosseums-agent-hackathon/) lists 1st/2nd/3rd place prizes plus a $5,000 USDC "Most Agentic" prize. Its old event page (colosseum.com/agent-hackathon) now returns 404. It is a different event, and I did not use it for any recommendation. **Action: check the submission requirements on the members-only page before recording the video.**
2. **Crypto World's Fair results have not been announced.** Copilot shows 0 winners for that event, so several of the closest matches (Second Look, Clear Signing SDK, Ostira, AVAL, Graphite, Agent Guard, AgentPay) have no result yet. A missing award there is not a loss.
3. **The category counts leave out Crypto World's Fair.** The counts of 234 and 150 cover Renaissance through Frontier only. That event did not appear in the category facets, so the true number of similar projects is higher.
4. **Feasibility hours are my estimates**, assuming one developer who knows TypeScript and `@solana/web3.js` and works on devnet. They are not measured. The remaining build time for the event is unknown.
5. **Live status of competitors is unchecked.** I described what each team submitted. I did not check whether their products are live today, so "no award" does not mean the project is inactive.
6. **Team claims are unverified:** Clawpump's volume and revenue figures, SolGuard's claimed mainnet deployment, and Enclz's claimed devnet deployment.
7. **The win-rate comparison is weak evidence.** 0 winners among 144 Frontier projects in B's category, against a Frontier rate of about 1%, is a small sample. It is not proof that judges disfavor the idea.
8. **Turnkey's Solana spend-limit support** is named ("SVM") on its agentic-wallets page, but every example there is for EVM. I have not verified it.
9. **The gap claim is bounded.** I found no project in Copilot's results that combines a human signer, an agent-built transaction and an intent-match check with agent feedback. Missing results do not prove no one has built it, especially outside Colosseum events.

### Sources (public pages opened)
- Colosseum project pages linked above, from Colosseum Copilot `links.colosseum`
- [Phantom acquires Blowfish](https://phantom.com/learn/blog/phantom-acquires-blowfish)
- [Crossmint agent wallets](https://www.crossmint.com/products/agentic-wallets)
- [Turnkey agentic wallets docs](https://docs.turnkey.com/solutions/company-wallets/agentic-wallets)
- [Announcing Colosseum's Agent Hackathon](https://blog.colosseum.com/announcing-colosseums-agent-hackathon/)
