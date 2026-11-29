import { PublicKey } from '@solana/web3.js';
import { getAssociatedTokenAddressSync } from '@solana/spl-token';
import { U64_MAX, type Contact, type TokenInfo } from './constants';
import type { DecodedTransaction, Effect } from './decode';
import { describeIntent, fromBaseUnits, type Intent } from './intent';

export type Severity = 'low' | 'medium' | 'high';
export type RiskLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export interface Finding {
  code: string;
  severity: Severity;
  message: string;
}

export interface SimSummary {
  ok: boolean;
  error?: string;
}

export interface CheckContext {
  user: string;
  intent: Intent | null;
  /** Transfers above this many lamports are flagged. */
  solLimitLamports: bigint;
  /** Tokens the user trusts (allowlist of mints). */
  tokens: TokenInfo[];
  contacts: Contact[];
  /** Mint of each token account, when known (from chain lookups), so plain Transfer/Approve can be checked. */
  tokenAccountMints?: Record<string, string>;
  sim?: SimSummary | null;
}

export interface CheckResult {
  level: RiskLevel;
  findings: Finding[];
  /** One plain-language line per instruction. */
  lines: string[];
  intentMatches: boolean | null;
}

const short = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

/** Builds human labels for addresses: "you", contact names, and their token accounts. */
export function makeLabeler(ctx: Pick<CheckContext, 'user' | 'tokens' | 'contacts'>) {
  const labels = new Map<string, string>();
  const people: { key: string; name: string; possessive: string }[] = [
    { key: ctx.user, name: 'you', possessive: 'your' },
    ...ctx.contacts.map((c) => ({ key: c.address.toBase58(), name: c.name, possessive: `${c.name}'s` })),
  ];
  for (const p of people) {
    labels.set(p.key, p.name);
    for (const t of ctx.tokens) {
      const ata = getAssociatedTokenAddressSync(t.mint, new PublicKey(p.key), true, t.programId).toBase58();
      labels.set(ata, `${p.possessive} ${t.symbol} account`);
    }
  }
  for (const t of ctx.tokens) labels.set(t.mint.toBase58(), t.symbol);
  return (addr: string) => labels.get(addr) ?? `unknown address ${short(addr)}`;
}

function tokenFor(mint: string | undefined, tokens: TokenInfo[]) {
  return mint ? tokens.find((t) => t.mint.toBase58() === mint) : undefined;
}

function fmtToken(amount: bigint, mint: string | undefined, decimals: number | undefined, tokens: TokenInfo[], label: (a: string) => string) {
  const t = tokenFor(mint, tokens);
  const dec = decimals ?? t?.decimals;
  const sym = t?.symbol ?? (mint ? `token ${label(mint).replace('unknown address ', '')}` : 'tokens');
  if (amount === U64_MAX) return `an UNLIMITED amount of ${sym}`;
  return dec === undefined ? `${amount} base units of ${sym}` : `${fromBaseUnits(amount, dec)} ${sym}`;
}

export function explainEffect(e: Effect, ctx: CheckContext, label: (a: string) => string): string {
  const mintOf = (acct: string, explicit?: string) => explicit ?? ctx.tokenAccountMints?.[acct];
  switch (e.kind) {
    case 'sol_transfer':
      return `Send ${fromBaseUnits(e.lamports, 9)} SOL from ${label(e.from)} to ${label(e.to)}.`;
    case 'token_transfer':
      return `Move ${fmtToken(e.amount, mintOf(e.source, e.mint), e.decimals, ctx.tokens, label)} from ${label(e.source)} to ${label(e.destination)}.`;
    case 'token_approve':
      return `Allow ${label(e.delegate)} to spend ${fmtToken(e.amount, mintOf(e.account, e.mint), e.decimals, ctx.tokens, label)} from ${label(e.account)}, without asking again.`;
    case 'token_revoke':
      return `Remove any spending permission on ${label(e.account)}.`;
    case 'set_authority':
      return `Change the ${e.authorityType} of ${label(e.account)} to ${e.newAuthority ? label(e.newAuthority) : 'nobody'}.`;
    case 'assign':
      return `Hand ownership of ${label(e.account)} to program ${short(e.newOwnerProgram)}.`;
    case 'close_account':
      return `Close ${label(e.account)} and send its remaining SOL to ${label(e.destination)}.`;
    case 'mint_to':
      return `Create ${e.amount} new base units of ${label(e.mint)} into ${label(e.destination)}.`;
    case 'create_account':
      return `Create a new account ${short(e.newAccount)} funded with ${fromBaseUnits(e.lamports, 9)} SOL from ${label(e.from)}.`;
    case 'create_ata':
      return `Create ${label(e.ata)} if it does not exist yet (paid by ${label(e.payer)}).`;
    case 'init_mint':
      return `Set up a new token ${short(e.mint)} with ${e.decimals} decimals, controlled by ${label(e.mintAuthority)}.`;
    case 'compute_budget':
      return `Network setting: ${e.detail}.`;
    case 'memo':
      return `Attach the note "${e.text}".`;
    case 'undecoded':
      return `Run "${e.detail}" on ${e.programName} (not decoded by Sign-Check).`;
    case 'unknown_program':
      return `Call an UNKNOWN program ${short(e.programId)} with ${e.dataLength} bytes of data Sign-Check cannot read.`;
  }
}

/** Effects that never move value or permissions on their own. */
function isBenign(e: Effect, intent: Intent | null): boolean {
  if (e.kind === 'compute_budget' || e.kind === 'memo') return true;
  if (e.kind === 'create_ata' && intent?.action === 'transfer_token') {
    return e.owner === intent.to.toBase58() && e.mint === intent.token.mint.toBase58();
  }
  return false;
}

/** Deterministic rules on the decoded transaction. No AI output is used here. */
export function baseRules(decoded: DecodedTransaction, ctx: CheckContext, label: (a: string) => string): Finding[] {
  const f: Finding[] = [];
  const trusted = new Set(ctx.tokens.map((t) => t.mint.toBase58()));
  const checkMint = (mint: string | undefined) => {
    if (mint && !trusted.has(mint)) {
      f.push({ code: 'UNVERIFIED_MINT', severity: 'medium', message: `Uses token ${short(mint)}, which is not on your trusted token list.` });
    }
  };

  if (decoded.feePayer !== ctx.user) {
    f.push({ code: 'FOREIGN_FEE_PAYER', severity: 'medium', message: `The fee payer is ${label(decoded.feePayer)}, not your connected wallet.` });
  }
  if (decoded.unresolvedLookups) {
    f.push({ code: 'UNRESOLVED_ACCOUNTS', severity: 'medium', message: 'Some accounts come from address lookup tables that could not be loaded, so they are not shown.' });
  }

  for (const { effect: e } of decoded.instructions) {
    switch (e.kind) {
      case 'unknown_program':
        f.push({ code: 'UNKNOWN_PROGRAM', severity: 'high', message: `Calls unknown program ${short(e.programId)}. Sign-Check cannot tell what it does.` });
        break;
      case 'undecoded':
        f.push({ code: 'UNDECODED_INSTRUCTION', severity: 'medium', message: `${e.programName}: "${e.detail}" is not decoded, so its effect is not shown.` });
        break;
      case 'sol_transfer':
        if (e.from === ctx.user && e.lamports > ctx.solLimitLamports) {
          f.push({ code: 'LARGE_TRANSFER', severity: 'medium', message: `Sends ${fromBaseUnits(e.lamports, 9)} SOL, above your ${fromBaseUnits(ctx.solLimitLamports, 9)} SOL limit.` });
        }
        break;
      case 'token_approve':
        if (e.amount === U64_MAX) {
          f.push({ code: 'UNLIMITED_APPROVAL', severity: 'high', message: `Gives ${label(e.delegate)} permission to spend ALL tokens in ${label(e.account)}.` });
        } else {
          f.push({ code: 'TOKEN_APPROVAL', severity: 'medium', message: `Gives ${label(e.delegate)} standing permission to spend from ${label(e.account)}.` });
        }
        checkMint(e.mint ?? ctx.tokenAccountMints?.[e.account]);
        break;
      case 'token_transfer':
        checkMint(e.mint ?? ctx.tokenAccountMints?.[e.source]);
        break;
      case 'set_authority':
        f.push({ code: 'AUTHORITY_CHANGE', severity: 'high', message: `Changes the ${e.authorityType} of ${label(e.account)}.` });
        break;
      case 'assign':
        f.push({ code: 'OWNER_CHANGE', severity: 'high', message: `Reassigns ${label(e.account)} to another program. This can hand over control of the account.` });
        break;
      case 'close_account':
        if (e.destination !== ctx.user) {
          f.push({ code: 'CLOSE_TO_OTHER', severity: 'medium', message: `Closes ${label(e.account)} and sends the leftover SOL to ${label(e.destination)}.` });
        }
        break;
      default:
        break;
    }
  }

  if (ctx.sim && !ctx.sim.ok) {
    f.push({ code: 'SIMULATION_FAILED', severity: 'medium', message: `Simulation failed: ${ctx.sim.error ?? 'unknown error'}. It would likely fail on-chain too.` });
  }
  return f;
}

/** Compare what the user asked for with what the transaction actually does. */
export function intentRules(decoded: DecodedTransaction, ctx: CheckContext, label: (a: string) => string): { findings: Finding[]; matches: boolean } {
  const intent = ctx.intent!;
  const f: Finding[] = [];
  const effects = decoded.instructions.map((d) => d.effect);
  const asked = describeIntent(intent);
  let matched = -1;

  const isPrimaryKind = (e: Effect) =>
    (intent.action === 'transfer_sol' && e.kind === 'sol_transfer') ||
    (intent.action === 'transfer_token' && e.kind === 'token_transfer') ||
    (intent.action === 'approve' && e.kind === 'token_approve');

  effects.forEach((e, i) => {
    if (!isPrimaryKind(e) || matched !== -1) return;
    if (intent.action === 'transfer_sol' && e.kind === 'sol_transfer') {
      if (e.to !== intent.to.toBase58()) {
        f.push({ code: 'INTENT_RECIPIENT_MISMATCH', severity: 'high', message: `You asked to pay ${intent.toLabel}, but the SOL goes to ${label(e.to)}.` });
      } else if (e.lamports !== intent.lamports) {
        f.push({ code: 'INTENT_AMOUNT_MISMATCH', severity: 'high', message: `You asked for ${intent.amount} SOL, but the transaction sends ${fromBaseUnits(e.lamports, 9)} SOL.` });
      } else if (e.from !== ctx.user) {
        f.push({ code: 'INTENT_SOURCE_MISMATCH', severity: 'high', message: `The SOL comes from ${label(e.from)}, not your wallet.` });
      }
      matched = i;
    }
    if (intent.action === 'transfer_token' && e.kind === 'token_transfer') {
      const t = intent.token;
      const expectedDest = getAssociatedTokenAddressSync(t.mint, intent.to, true, t.programId).toBase58();
      const mint = e.mint ?? ctx.tokenAccountMints?.[e.source];
      if (mint && mint !== t.mint.toBase58()) {
        f.push({ code: 'INTENT_TOKEN_MISMATCH', severity: 'high', message: `You asked to send ${t.symbol}, but the transaction moves a different token (${short(mint)}).` });
      } else if (e.destination !== expectedDest) {
        f.push({ code: 'INTENT_RECIPIENT_MISMATCH', severity: 'high', message: `You asked to pay ${intent.toLabel}, but the tokens go to ${label(e.destination)}.` });
      } else if (e.amount !== intent.raw) {
        f.push({ code: 'INTENT_AMOUNT_MISMATCH', severity: 'high', message: `You asked for ${intent.amount} ${t.symbol}, but the transaction moves ${fmtToken(e.amount, t.mint.toBase58(), t.decimals, ctx.tokens, label)}.` });
      }
      matched = i;
    }
    if (intent.action === 'approve' && e.kind === 'token_approve') {
      const t = intent.token;
      if (e.delegate !== intent.delegate.toBase58()) {
        f.push({ code: 'INTENT_RECIPIENT_MISMATCH', severity: 'high', message: `You asked to approve ${intent.delegateLabel}, but the permission goes to ${label(e.delegate)}.` });
      } else if (e.amount !== intent.raw) {
        f.push({ code: 'INTENT_AMOUNT_MISMATCH', severity: 'high', message: `You asked to approve ${intent.amount} ${t.symbol}, but the approval is for ${fmtToken(e.amount, t.mint.toBase58(), t.decimals, ctx.tokens, label)}.` });
      }
      matched = i;
    }
  });

  if (matched === -1) {
    f.push({ code: 'INTENT_MISSING_ACTION', severity: 'high', message: `You asked to ${asked}, but the transaction does not do that.` });
  }

  effects.forEach((e, i) => {
    if (i === matched || isBenign(e, intent)) return;
    f.push({ code: 'INTENT_EXTRA_ACTION', severity: 'high', message: `Not part of your request: ${explainEffect(e, ctx, label)}` });
  });

  const matches = f.length === 0;
  if (matches) f.push({ code: 'INTENT_MATCH', severity: 'low', message: `Matches your request to ${asked}.` });
  return { findings: f, matches };
}

const RANK: Record<Severity, number> = { low: 0, medium: 1, high: 2 };

export function checkTransaction(decoded: DecodedTransaction, ctx: CheckContext): CheckResult {
  const label = makeLabeler(ctx);
  const findings = baseRules(decoded, ctx, label);
  let intentMatches: boolean | null = null;
  if (ctx.intent) {
    const r = intentRules(decoded, ctx, label);
    findings.unshift(...r.findings);
    intentMatches = r.matches;
  }
  const max = findings.reduce((m, x) => Math.max(m, RANK[x.severity]), 0);
  findings.sort((a, b) => RANK[b.severity] - RANK[a.severity]);
  return {
    level: (['LOW', 'MEDIUM', 'HIGH'] as const)[max],
    findings,
    lines: decoded.instructions.map((d) => explainEffect(d.effect, ctx, label)),
    intentMatches,
  };
}
