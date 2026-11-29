import { PublicKey } from '@solana/web3.js';
import type { Contact, TokenInfo } from './constants';

/** What the user asked for, in structured form. This is the reference the transaction is checked against. */
export type Intent =
  | { action: 'transfer_sol'; to: PublicKey; toLabel: string; amount: string; lamports: bigint }
  | {
      action: 'transfer_token';
      to: PublicKey;
      toLabel: string;
      amount: string;
      raw: bigint;
      token: TokenInfo;
    }
  | {
      action: 'approve';
      delegate: PublicKey;
      delegateLabel: string;
      amount: string;
      raw: bigint;
      token: TokenInfo;
    };

export interface ParseContext {
  contacts: Contact[];
  tokens: TokenInfo[];
}

export type ParseResult = { ok: true; intent: Intent } | { ok: false; error: string };

export const HELP_TEXT =
  'Try: "send 0.1 SOL to Alice", "pay Bob 0.05 sol", "send 5 DEMO to Alice", or "approve Bob to spend 10 DEMO". You can use a contact name or a full address.';

/** Convert a decimal string like "0.1" to base units with the given decimals, without floating point. */
export function toBaseUnits(amount: string, decimals: number): bigint | null {
  if (!/^\d+(\.\d+)?$/.test(amount)) return null;
  const [whole, frac = ''] = amount.split('.');
  if (frac.length > decimals) return null;
  return BigInt(whole) * 10n ** BigInt(decimals) + BigInt(frac.padEnd(decimals, '0') || '0');
}

/** Format base units as a decimal string, trimming trailing zeros. */
export function fromBaseUnits(raw: bigint, decimals: number): string {
  const neg = raw < 0n;
  const v = neg ? -raw : raw;
  const base = 10n ** BigInt(decimals);
  const whole = v / base;
  const frac = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return `${neg ? '-' : ''}${whole}${frac ? '.' + frac : ''}`;
}

function resolveAddress(word: string, ctx: ParseContext): { key: PublicKey; label: string } | string {
  const contact = ctx.contacts.find((c) => c.name.toLowerCase() === word.toLowerCase());
  if (contact) return { key: contact.address, label: contact.name };
  try {
    const key = new PublicKey(word);
    if (word.length >= 32) return { key, label: `${word.slice(0, 4)}…${word.slice(-4)}` };
  } catch {
    /* fall through */
  }
  return `I don't know who "${word}" is. Use a contact (${ctx.contacts.map((c) => c.name).join(', ')}) or a full address.`;
}

function resolveToken(symbol: string, ctx: ParseContext): TokenInfo | 'SOL' | string {
  if (symbol.toLowerCase() === 'sol') return 'SOL';
  const t = ctx.tokens.find((tk) => tk.symbol.toLowerCase() === symbol.toLowerCase());
  if (t) return t;
  const known = ['SOL', ...ctx.tokens.map((tk) => tk.symbol)].join(', ');
  return `I can't use "${symbol}" yet. Known assets: ${known}.${symbol.toLowerCase() === 'demo' ? ' Create the demo token first.' : ''}`;
}

/**
 * Built-in rule-based "agent brain": turns a plain-language request into a structured intent.
 * Deliberately small and predictable; an LLM can replace this later without touching the checker.
 */
export function parseRequest(text: string, ctx: ParseContext): ParseResult {
  const t = text.trim().replace(/[.!?]+$/, '').replace(/\s+/g, ' ');
  let m: RegExpMatchArray | null;

  let kind: 'transfer' | 'approve' | null = null;
  let amount = '';
  let symbol = '';
  let who = '';

  if ((m = t.match(/^(?:please )?(?:send|transfer|give) ([\d.]+) ?([a-z0-9]+) to (\S+)$/i))) {
    kind = 'transfer';
    [, amount, symbol, who] = m;
  } else if ((m = t.match(/^(?:please )?pay (\S+) ([\d.]+) ?([a-z0-9]+)$/i))) {
    kind = 'transfer';
    [, who, amount, symbol] = m;
  } else if (
    (m = t.match(/^(?:please )?(?:approve|allow|let) (\S+) (?:to )?spend ([\d.]+) ?([a-z0-9]+)(?: of mine)?$/i))
  ) {
    kind = 'approve';
    [, who, amount, symbol] = m;
  }

  if (!kind) return { ok: false, error: `Sorry, I didn't understand that. ${HELP_TEXT}` };

  const addr = resolveAddress(who, ctx);
  if (typeof addr === 'string') return { ok: false, error: addr };
  const token = resolveToken(symbol, ctx);
  if (typeof token === 'string' && token !== 'SOL') return { ok: false, error: token };

  if (token === 'SOL') {
    if (kind === 'approve') return { ok: false, error: 'SOL itself cannot be approved for spending; approvals apply to tokens.' };
    const lamports = toBaseUnits(amount, 9);
    if (lamports === null || lamports === 0n) return { ok: false, error: `"${amount}" is not a valid SOL amount.` };
    return { ok: true, intent: { action: 'transfer_sol', to: addr.key, toLabel: addr.label, amount, lamports } };
  }

  const raw = toBaseUnits(amount, token.decimals);
  if (raw === null || raw === 0n) return { ok: false, error: `"${amount}" is not a valid ${token.symbol} amount.` };
  if (kind === 'approve') {
    return { ok: true, intent: { action: 'approve', delegate: addr.key, delegateLabel: addr.label, amount, raw, token } };
  }
  return { ok: true, intent: { action: 'transfer_token', to: addr.key, toLabel: addr.label, amount, raw, token } };
}

export function describeIntent(i: Intent): string {
  switch (i.action) {
    case 'transfer_sol':
      return `send ${i.amount} SOL to ${i.toLabel}`;
    case 'transfer_token':
      return `send ${i.amount} ${i.token.symbol} to ${i.toLabel}`;
    case 'approve':
      return `let ${i.delegateLabel} spend up to ${i.amount} ${i.token.symbol} from your account`;
  }
}
