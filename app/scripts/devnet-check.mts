import { Connection, Keypair, LAMPORTS_PER_SOL, clusterApiUrl } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { CONTACTS, DEVNET_USDC } from '../src/core/constants';
import { parseRequest } from '../src/core/intent';
import { proposeTransaction } from '../src/core/agent';
import { decodeTransaction } from '../src/core/decode';
import { checkTransaction } from '../src/core/rules';
import { simulate, buildDemoTokenTx } from '../src/core/chain';

const c = new Connection(clusterApiUrl('devnet'), 'confirmed');
const kp = Keypair.generate();
try {
  const sig = await c.requestAirdrop(kp.publicKey, LAMPORTS_PER_SOL);
  const bh = await c.getLatestBlockhash();
  await c.confirmTransaction({ signature: sig, ...bh });
  console.log('airdrop ok', await c.getBalance(kp.publicKey));
} catch (e) { console.log('airdrop failed:', (e as Error).message.slice(0, 120)); }

// demo token (signed locally here, by the wallet in the app)
let tokens = [DEVNET_USDC];
try {
  const { tx, mint } = await buildDemoTokenTx(c, kp.publicKey);
  tx.sign([kp]);
  const s = await c.sendRawTransaction(tx.serialize());
  const bh = await c.getLatestBlockhash(); await c.confirmTransaction({ signature: s, ...bh });
  tokens = [{ symbol: 'DEMO', mint, decimals: 6, programId: TOKEN_PROGRAM_ID }, DEVNET_USDC];
  console.log('demo token ok', mint.toBase58());
} catch (e) { console.log('demo token failed:', (e as Error).message.slice(0, 160)); }

for (const [text, mode] of [['send 0.1 SOL to Alice','honest'],['send 0.1 SOL to Alice','hidden_approval'],['send 5 DEMO to Bob','honest'],['send 5 DEMO to Bob','swap_recipient']] as const) {
  const p = parseRequest(text, { contacts: CONTACTS, tokens });
  if (!p.ok) { console.log(text, '->', p.error); continue; }
  const { blockhash } = await c.getLatestBlockhash();
  const { tx } = proposeTransaction(p.intent, mode, { payer: kp.publicKey, recentBlockhash: blockhash, attackToken: tokens[0] });
  const d = decodeTransaction(tx);
  const sim = await simulate(c, tx, kp.publicKey.toBase58(), d, tokens);
  const r = checkTransaction(d, { user: kp.publicKey.toBase58(), intent: p.intent, solLimitLamports: 1_000_000_000n, tokens, contacts: CONTACTS, sim });
  console.log(`\n${text} [${mode}] => ${r.level} sim.ok=${sim.ok} ${sim.error ?? ''}`);
  r.lines.forEach((l) => console.log('  •', l));
  r.findings.forEach((f) => console.log('  ', f.severity, f.code));
  sim.changes.forEach((ch) => console.log('   Δ', ch.asset, ch.after - ch.before));
}
