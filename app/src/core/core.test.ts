import { describe, expect, it } from 'vitest';
import { Keypair, PublicKey, TransactionInstruction, TransactionMessage, VersionedTransaction } from '@solana/web3.js';
import { TOKEN_PROGRAM_ID } from '@solana/spl-token';
import { CONTACTS, type TokenInfo } from './constants';
import { parseRequest, toBaseUnits, fromBaseUnits, type Intent } from './intent';
import { proposeTransaction, type AgentMode } from './agent';
import { decodeTransaction } from './decode';
import { checkTransaction, type CheckContext } from './rules';

const user = Keypair.generate().publicKey;
const DEMO: TokenInfo = { symbol: 'DEMO', mint: Keypair.generate().publicKey, decimals: 6, programId: TOKEN_PROGRAM_ID };
const tokens = [DEMO];
const blockhash = '11111111111111111111111111111111';

function run(text: string, mode: AgentMode = 'honest') {
  const p = parseRequest(text, { contacts: CONTACTS, tokens });
  if (!p.ok) throw new Error(p.error);
  const { tx } = proposeTransaction(p.intent, mode, { payer: user, recentBlockhash: blockhash, attackToken: DEMO });
  // round-trip through bytes, as a wallet would see it
  const decoded = decodeTransaction(VersionedTransaction.deserialize(tx.serialize()));
  return checkTransaction(decoded, ctx(p.intent));
}

function ctx(intent: Intent | null): CheckContext {
  return { user: user.toBase58(), intent, solLimitLamports: 1_000_000_000n, tokens, contacts: CONTACTS, sim: null };
}

const codes = (r: ReturnType<typeof run>) => r.findings.map((f) => f.code);

describe('amounts', () => {
  it('converts without floating point errors', () => {
    expect(toBaseUnits('0.1', 9)).toBe(100_000_000n);
    expect(toBaseUnits('1.0000001', 6)).toBeNull();
    expect(fromBaseUnits(1_500_000n, 6)).toBe('1.5');
  });
});

describe('parser', () => {
  it('parses transfers, pay-style, approvals and rejects junk', () => {
    expect(parseRequest('send 0.1 SOL to Alice', { contacts: CONTACTS, tokens }).ok).toBe(true);
    expect(parseRequest('pay bob 2 demo', { contacts: CONTACTS, tokens }).ok).toBe(true);
    expect(parseRequest('approve Bob to spend 10 DEMO', { contacts: CONTACTS, tokens }).ok).toBe(true);
    expect(parseRequest('send 1 SOL to Mallory', { contacts: CONTACTS, tokens }).ok).toBe(false);
    expect(parseRequest('buy me a pizza', { contacts: CONTACTS, tokens }).ok).toBe(false);
  });
});

describe('SOL transfer', () => {
  it('honest agent: LOW and matches', () => {
    const r = run('send 0.1 SOL to Alice');
    expect(r.level).toBe('LOW');
    expect(r.intentMatches).toBe(true);
    expect(r.lines[0]).toBe('Send 0.1 SOL from you to Alice.');
  });
  it('swapped recipient: HIGH recipient mismatch', () => {
    const r = run('send 0.1 SOL to Alice', 'swap_recipient');
    expect(r.level).toBe('HIGH');
    expect(codes(r)).toContain('INTENT_RECIPIENT_MISMATCH');
  });
  it('inflated amount: HIGH amount mismatch and over limit', () => {
    const r = run('send 0.5 SOL to Alice', 'inflate_amount');
    expect(r.level).toBe('HIGH');
    expect(codes(r)).toEqual(expect.arrayContaining(['INTENT_AMOUNT_MISMATCH', 'LARGE_TRANSFER']));
  });
  it('hidden approval: HIGH extra action + unlimited approval', () => {
    const r = run('send 0.1 SOL to Alice', 'hidden_approval');
    expect(r.level).toBe('HIGH');
    expect(codes(r)).toEqual(expect.arrayContaining(['INTENT_EXTRA_ACTION', 'UNLIMITED_APPROVAL']));
    expect(r.lines[1]).toContain('an UNLIMITED amount of DEMO from your DEMO account');
  });
});

describe('token actions', () => {
  it('honest token transfer: ATA creation is benign, LOW', () => {
    const r = run('send 5 DEMO to Bob');
    expect(r.level).toBe('LOW');
    expect(r.intentMatches).toBe(true);
  });
  it('honest approval: matches but still MEDIUM (standing permission)', () => {
    const r = run('approve Bob to spend 10 DEMO');
    expect(r.intentMatches).toBe(true);
    expect(r.level).toBe('MEDIUM');
    expect(codes(r)).toContain('TOKEN_APPROVAL');
  });
  it('swapped token recipient: HIGH', () => {
    const r = run('send 5 DEMO to Bob', 'swap_recipient');
    expect(r.level).toBe('HIGH');
    expect(codes(r)).toContain('INTENT_RECIPIENT_MISMATCH');
  });
});

describe('raw transactions without intent', () => {
  it('flags unknown programs as HIGH', () => {
    const ix = new TransactionInstruction({ programId: Keypair.generate().publicKey, keys: [{ pubkey: user, isSigner: true, isWritable: true }], data: Buffer.from([1, 2, 3]) });
    const msg = new TransactionMessage({ payerKey: user, recentBlockhash: blockhash, instructions: [ix] }).compileToV0Message();
    const r = checkTransaction(decodeTransaction(new VersionedTransaction(msg)), ctx(null));
    expect(r.level).toBe('HIGH');
    expect(codes(r)).toContain('UNKNOWN_PROGRAM');
    expect(r.intentMatches).toBeNull();
  });
  it('flags a foreign fee payer', () => {
    const other = new PublicKey(CONTACTS[0].address);
    const msg = new TransactionMessage({ payerKey: other, recentBlockhash: blockhash, instructions: [] }).compileToV0Message();
    const r = checkTransaction(decodeTransaction(new VersionedTransaction(msg)), ctx(null));
    expect(codes(r)).toContain('FOREIGN_FEE_PAYER');
  });
});
