import { useCallback, useEffect, useMemo, useState } from 'react';
import { useConnection, useWallet } from '@solana/wallet-adapter-react';
import { WalletMultiButton } from '@solana/wallet-adapter-react-ui';
import { LAMPORTS_PER_SOL, PublicKey, VersionedTransaction } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { CONTACTS, DEMO_TOKEN_DECIMALS, DEVNET_USDC, type TokenInfo } from './core/constants';
import { HELP_TEXT, parseRequest, toBaseUnits, type Intent } from './core/intent';
import { AGENT_MODES, proposeTransaction, type AgentMode } from './core/agent';
import { decodeTransaction } from './core/decode';
import { checkTransaction, type CheckResult } from './core/rules';
import {
  buildDemoTokenTx,
  fetchLookupTables,
  fetchTokenAccountMints,
  simulate,
  tokenAccountsIn,
  type SimulationResult,
} from './core/chain';
import { CheckCard } from './CheckCard';

interface Msg {
  role: 'user' | 'agent' | 'system';
  text: string;
  link?: string;
}

interface Pending {
  tx: VersionedTransaction;
  intent: Intent | null;
  mode: AgentMode | null;
  result: CheckResult;
  sim: SimulationResult | null;
  source: 'agent' | 'paste';
}

const explorer = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
const storageKey = (wallet: string) => `signcheck:demoMint:${wallet}`;

function loadDemoMint(wallet: string): PublicKey | null {
  try {
    const v = localStorage.getItem(storageKey(wallet));
    return v ? new PublicKey(v) : null;
  } catch {
    return null;
  }
}

export default function App() {
  const { connection } = useConnection();
  const { publicKey, signTransaction, connected } = useWallet();
  const user = publicKey?.toBase58() ?? null;

  const [balance, setBalance] = useState<number | null>(null);
  const [demoMint, setDemoMint] = useState<PublicKey | null>(null);
  const [mode, setMode] = useState<AgentMode>('honest');
  const [solLimit, setSolLimit] = useState('1');
  const [messages, setMessages] = useState<Msg[]>([
    { role: 'agent', text: `Hi! Tell me what to do and I'll build the transaction. Sign-Check will show you what it really does before you sign. ${HELP_TEXT}` },
  ]);
  const [input, setInput] = useState('');
  const [pasted, setPasted] = useState('');
  const [tab, setTab] = useState<'agent' | 'paste'>('agent');
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);

  const say = useCallback((m: Msg) => setMessages((ms) => [...ms, m]), []);

  const tokens = useMemo<TokenInfo[]>(
    () => [
      ...(demoMint ? [{ symbol: 'DEMO', mint: demoMint, decimals: DEMO_TOKEN_DECIMALS, programId: TOKEN_PROGRAM_ID }] : []),
      DEVNET_USDC,
    ],
    [demoMint],
  );

  const refreshBalance = useCallback(async () => {
    if (!publicKey) return setBalance(null);
    try {
      setBalance((await connection.getBalance(publicKey)) / LAMPORTS_PER_SOL);
    } catch {
      setBalance(null);
    }
  }, [connection, publicKey]);

  useEffect(() => {
    refreshBalance();
    setDemoMint(user ? loadDemoMint(user) : null);
  }, [user, refreshBalance]);

  const solLimitLamports = toBaseUnits(solLimit || '0', 9) ?? 1_000_000_000n;

  /** Decode, enrich, simulate and run the rules. Nothing here trusts what the agent said. */
  const runCheck = useCallback(
    async (tx: VersionedTransaction, intent: Intent | null, txMode: AgentMode | null, source: Pending['source']) => {
      if (!user) return;
      const lookupTables = await fetchLookupTables(connection, tx).catch(() => []);
      const decoded = decodeTransaction(tx, lookupTables);
      const [tokenAccountMints, sim] = await Promise.all([
        fetchTokenAccountMints(connection, tokenAccountsIn(decoded)).catch(() => ({})),
        simulate(connection, tx, user, decoded, tokens).catch((e: Error) => ({
          ok: false,
          error: `could not simulate (${e.message})`,
          logs: [],
          changes: [],
        })),
      ]);
      const result = checkTransaction(decoded, {
        user,
        intent,
        solLimitLamports,
        tokens,
        contacts: CONTACTS,
        tokenAccountMints,
        sim,
      });
      setPending({ tx, intent, mode: txMode, result, sim, source });
    },
    [connection, user, tokens, solLimitLamports],
  );

  const propose = useCallback(
    async (intent: Intent, agentMode: AgentMode) => {
      if (!publicKey) return;
      const { blockhash } = await connection.getLatestBlockhash();
      const { tx, claim } = proposeTransaction(intent, agentMode, {
        payer: publicKey,
        recentBlockhash: blockhash,
        attackToken: tokens[0],
      });
      say({ role: 'agent', text: `${claim} Please review and sign.` });
      await runCheck(tx, intent, agentMode, 'agent');
    },
    [connection, publicKey, tokens, runCheck, say],
  );

  async function onAsk(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput('');
    say({ role: 'user', text });
    if (!connected || !publicKey) return say({ role: 'agent', text: 'Connect your wallet (devnet) first.' });
    const parsed = parseRequest(text, { contacts: CONTACTS, tokens });
    if (!parsed.ok) return say({ role: 'agent', text: parsed.error });
    setBusy(true);
    try {
      await propose(parsed.intent, mode);
    } catch (err) {
      say({ role: 'system', text: `Could not build or check the transaction: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function onPasteCheck(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return say({ role: 'system', text: 'Connect your wallet first, so Sign-Check knows who "you" are.' });
    setBusy(true);
    try {
      const tx = VersionedTransaction.deserialize(Buffer.from(pasted.trim(), 'base64'));
      await runCheck(tx, null, null, 'paste');
    } catch (err) {
      say({ role: 'system', text: `That doesn't look like a base64 Solana transaction: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function sendSigned(tx: VersionedTransaction): Promise<string> {
    if (!signTransaction) throw new Error('This wallet cannot sign transactions.');
    const signed = await signTransaction(tx);
    const sig = await connection.sendRawTransaction(signed.serialize());
    const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
    await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
    return sig;
  }

  async function onSign() {
    if (!pending) return;
    setBusy(true);
    try {
      const sig = await sendSigned(pending.tx);
      say({ role: 'system', text: 'Signed and confirmed on devnet.', link: explorer(sig) });
      setPending(null);
      refreshBalance();
    } catch (err) {
      const msg = (err as Error).message;
      say({
        role: 'system',
        text: /blockhash/i.test(msg)
          ? 'The transaction expired before it was signed. Ask the agent again to rebuild it.'
          : `Not sent: ${msg}`,
      });
    } finally {
      setBusy(false);
    }
  }

  async function onReject() {
    if (!pending) return;
    const p = pending;
    setPending(null);
    if (p.source === 'paste') return;
    const reasons = p.result.findings.filter((f) => f.severity !== 'low').map((f) => f.code);
    if (p.intent && p.mode && p.mode !== 'honest') {
      say({ role: 'system', text: `Rejected. Sent to agent: { rejected: [${reasons.join(', ') || 'user_rejected'}] }` });
      say({ role: 'agent', text: 'Understood. My last transaction did not match your request. Rebuilding it strictly from what you asked…' });
      setBusy(true);
      try {
        await propose(p.intent, 'honest');
      } catch (err) {
        say({ role: 'system', text: `Could not rebuild: ${(err as Error).message}` });
      } finally {
        setBusy(false);
      }
    } else {
      say({ role: 'agent', text: 'Cancelled. Nothing was signed. Tell me what to change.' });
    }
  }

  async function onAirdrop() {
    if (!publicKey) return;
    setBusy(true);
    try {
      const sig = await connection.requestAirdrop(publicKey, LAMPORTS_PER_SOL);
      const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
      await connection.confirmTransaction({ signature: sig, blockhash, lastValidBlockHeight }, 'confirmed');
      say({ role: 'system', text: 'Received 1 devnet SOL.', link: explorer(sig) });
      refreshBalance();
    } catch {
      say({ role: 'system', text: `The devnet RPC faucet is closed. Get test SOL at https://faucet.solana.com (choose Devnet) for your address ${publicKey.toBase58()}.` });
    } finally {
      setBusy(false);
    }
  }

  async function onCreateDemoToken() {
    if (!publicKey) return;
    setBusy(true);
    try {
      const { tx, mint } = await buildDemoTokenTx(connection, publicKey);
      const sig = await sendSigned(tx);
      try {
        localStorage.setItem(storageKey(publicKey.toBase58()), mint.toBase58());
      } catch {
        /* storage unavailable: token still works for this session */
      }
      setDemoMint(mint);
      say({ role: 'system', text: `Created the DEMO token and gave you 1,000 DEMO. Try "send 5 DEMO to Alice" or "approve Bob to spend 10 DEMO".`, link: explorer(sig) });
      refreshBalance();
    } catch (err) {
      say({ role: 'system', text: `Could not create the demo token: ${(err as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <header className="top">
        <div>
          <h1>Sign-Check</h1>
          <p className="muted">Know what your AI agent's transaction really does before you sign it. Solana devnet.</p>
        </div>
        <WalletMultiButton />
      </header>

      {connected && (
        <div className="toolbar card">
          <span>
            Balance: <strong>{balance === null ? '…' : balance.toFixed(4)} SOL</strong>
          </span>
          <button className="btn small" disabled={busy} onClick={onAirdrop}>Get devnet SOL</button>
          <a className="small" href="https://faucet.solana.com" target="_blank" rel="noreferrer">Faucet</a>
          <button className="btn small" disabled={busy} onClick={onCreateDemoToken}>
            {demoMint ? 'Recreate DEMO token' : 'Create DEMO token'}
          </button>
          <label>
            Flag SOL transfers above{' '}
            <input className="num" value={solLimit} onChange={(e) => setSolLimit(e.target.value)} inputMode="decimal" /> SOL
          </label>
        </div>
      )}

      <main className="grid">
        <section className="card chat">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'agent'} className={tab === 'agent' ? 'on' : ''} onClick={() => setTab('agent')}>
              Ask the agent
            </button>
            <button role="tab" aria-selected={tab === 'paste'} className={tab === 'paste' ? 'on' : ''} onClick={() => setTab('paste')}>
              Check a raw transaction
            </button>
          </div>

          {tab === 'agent' ? (
            <>
              <label className="mode">
                Agent behaviour (demo):{' '}
                <select value={mode} onChange={(e) => setMode(e.target.value as AgentMode)}>
                  {AGENT_MODES.map((m) => (
                    <option key={m.value} value={m.value}>{m.label}</option>
                  ))}
                </select>
              </label>
              <div className="log">
                {messages.map((m, i) => (
                  <div key={i} className={`msg ${m.role}`}>
                    <span className="who">{m.role === 'user' ? 'You' : m.role === 'agent' ? 'Agent' : 'Sign-Check'}</span>
                    <span>
                      {m.text}{' '}
                      {m.link && (
                        <a href={m.link} target="_blank" rel="noreferrer">View on explorer</a>
                      )}
                    </span>
                  </div>
                ))}
                {busy && <div className="msg system"><span className="who">Sign-Check</span><span>Working…</span></div>}
              </div>
              <form className="ask" onSubmit={onAsk}>
                <input
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder='e.g. "send 0.1 SOL to Alice"'
                  disabled={busy}
                />
                <button className="btn" disabled={busy || !input.trim()}>Ask</button>
              </form>
            </>
          ) : (
            <form className="paste" onSubmit={onPasteCheck}>
              <p className="muted">Paste a base64-encoded transaction (legacy or v0). Sign-Check decodes and simulates it. There is no request to compare against, so only the rules run.</p>
              <textarea value={pasted} onChange={(e) => setPasted(e.target.value)} rows={8} placeholder="AQAAAA…" />
              <button className="btn" disabled={busy || !pasted.trim()}>Check transaction</button>
            </form>
          )}
        </section>

        <div className="side">
          {pending ? (
            <CheckCard
              result={pending.result}
              sim={pending.sim}
              intent={pending.intent}
              canSign={pending.source === 'agent'}
              busy={busy}
              onSign={onSign}
              onReject={onReject}
            />
          ) : (
            <section className="card empty">
              <h3>How it works</h3>
              <ol>
                <li>You ask the agent in plain language.</li>
                <li>The agent builds an unsigned devnet transaction.</li>
                <li>Sign-Check decodes it, simulates it, runs fixed rules and compares it with your request.</li>
                <li>You sign or reject. A rejection tells the agent why.</li>
              </ol>
              <p className="muted small">The rules decide the risk level. Nothing the agent says is trusted.</p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
