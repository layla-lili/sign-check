import {
  Connection,
  Keypair,
  PublicKey,
  SystemProgram,
  TransactionMessage,
  VersionedTransaction,
  type AddressLookupTableAccount,
} from '@solana/web3.js';
import {
  AccountLayout,
  MINT_SIZE,
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  createAssociatedTokenAccountIdempotentInstruction,
  createInitializeMint2Instruction,
  createMintToInstruction,
  getAssociatedTokenAddressSync,
  getMinimumBalanceForRentExemptMint,
} from '@solana/spl-token';
import { DEMO_TOKEN_DECIMALS, type TokenInfo } from './constants';
import type { DecodedTransaction } from './decode';

export interface BalanceChange {
  address: string;
  asset: string;
  decimals: number;
  before: bigint;
  after: bigint;
}

export interface SimulationResult {
  ok: boolean;
  error?: string;
  logs: string[];
  unitsConsumed?: number;
  changes: BalanceChange[];
}

const isTokenProgram = (owner: PublicKey) => owner.equals(TOKEN_PROGRAM_ID) || owner.equals(TOKEN_2022_PROGRAM_ID);

/** Token accounts referenced by the transaction's effects. */
export function tokenAccountsIn(decoded: DecodedTransaction): string[] {
  const s = new Set<string>();
  for (const { effect: e } of decoded.instructions) {
    if (e.kind === 'token_transfer') s.add(e.source).add(e.destination);
    if (e.kind === 'token_approve' || e.kind === 'token_revoke' || e.kind === 'close_account' || e.kind === 'set_authority') s.add(e.account);
  }
  return [...s];
}

/** Look up the mint of each existing token account so plain Transfer/Approve instructions can be checked. */
export async function fetchTokenAccountMints(connection: Connection, accounts: string[]): Promise<Record<string, string>> {
  if (accounts.length === 0) return {};
  const infos = await connection.getMultipleAccountsInfo(accounts.map((a) => new PublicKey(a)));
  const out: Record<string, string> = {};
  infos.forEach((info, i) => {
    if (info && isTokenProgram(info.owner) && info.data.length >= AccountLayout.span) {
      out[accounts[i]] = new PublicKey(AccountLayout.decode(info.data.subarray(0, AccountLayout.span)).mint).toBase58();
    }
  });
  return out;
}

export async function fetchLookupTables(connection: Connection, tx: VersionedTransaction): Promise<AddressLookupTableAccount[]> {
  const out: AddressLookupTableAccount[] = [];
  for (const l of tx.message.addressTableLookups) {
    const r = await connection.getAddressLookupTable(l.accountKey);
    if (r.value) out.push(r.value);
  }
  return out;
}

function readBalance(lamports: number, data: Buffer, owner: PublicKey): { sol: bigint; token?: { mint: string; amount: bigint } } {
  const sol = BigInt(lamports);
  if (isTokenProgram(owner) && data.length >= AccountLayout.span) {
    const acc = AccountLayout.decode(data.subarray(0, AccountLayout.span));
    return { sol, token: { mint: new PublicKey(acc.mint).toBase58(), amount: BigInt(acc.amount) } };
  }
  return { sol };
}

/**
 * Simulate without signing and report balance changes for the user and every token account touched.
 * The network fee is not included in the SOL change.
 */
export async function simulate(
  connection: Connection,
  tx: VersionedTransaction,
  user: string,
  decoded: DecodedTransaction,
  tokens: TokenInfo[],
): Promise<SimulationResult> {
  const watch = [user, ...tokenAccountsIn(decoded).filter((a) => a !== user)].slice(0, 20);
  const keys = watch.map((a) => new PublicKey(a));
  const [pre, sim] = await Promise.all([
    connection.getMultipleAccountsInfo(keys),
    connection.simulateTransaction(tx, {
      sigVerify: false,
      replaceRecentBlockhash: true,
      accounts: { encoding: 'base64', addresses: watch },
    }),
  ]);
  const v = sim.value;
  const changes: BalanceChange[] = [];
  const symbolOf = (mint: string) => tokens.find((t) => t.mint.toBase58() === mint);

  watch.forEach((address, i) => {
    const before = pre[i] ? readBalance(pre[i]!.lamports, pre[i]!.data, pre[i]!.owner) : { sol: 0n };
    const post = v.accounts?.[i];
    const after = post
      ? readBalance(post.lamports, Buffer.from(post.data[0], 'base64'), new PublicKey(post.owner))
      : { sol: 0n };
    if (address === user && before.sol !== after.sol) {
      changes.push({ address, asset: 'SOL', decimals: 9, before: before.sol, after: after.sol });
    }
    const mint = after.token?.mint ?? before.token?.mint;
    if (mint) {
      const b = before.token?.amount ?? 0n;
      const a = after.token?.amount ?? 0n;
      if (a !== b) {
        const t = symbolOf(mint);
        changes.push({ address, asset: t?.symbol ?? `token ${mint.slice(0, 4)}…`, decimals: t?.decimals ?? 0, before: b, after: a });
      }
    }
  });

  return {
    ok: v.err === null,
    error: v.err ? JSON.stringify(v.err) : undefined,
    logs: v.logs ?? [],
    unitsConsumed: v.unitsConsumed,
    changes,
  };
}

/** One transaction that creates a demo SPL token, the user's account for it, and mints 1,000 to the user. */
export async function buildDemoTokenTx(connection: Connection, user: PublicKey) {
  const mint = Keypair.generate();
  const rent = await getMinimumBalanceForRentExemptMint(connection);
  const ata = getAssociatedTokenAddressSync(mint.publicKey, user);
  const { blockhash, lastValidBlockHeight } = await connection.getLatestBlockhash();
  const msg = new TransactionMessage({
    payerKey: user,
    recentBlockhash: blockhash,
    instructions: [
      SystemProgram.createAccount({ fromPubkey: user, newAccountPubkey: mint.publicKey, lamports: rent, space: MINT_SIZE, programId: TOKEN_PROGRAM_ID }),
      createInitializeMint2Instruction(mint.publicKey, DEMO_TOKEN_DECIMALS, user, null),
      createAssociatedTokenAccountIdempotentInstruction(user, ata, user, mint.publicKey),
      createMintToInstruction(mint.publicKey, ata, user, 1000n * 10n ** BigInt(DEMO_TOKEN_DECIMALS)),
    ],
  }).compileToV0Message();
  const tx = new VersionedTransaction(msg);
  tx.sign([mint]);
  return { tx, mint: mint.publicKey, blockhash, lastValidBlockHeight };
}
