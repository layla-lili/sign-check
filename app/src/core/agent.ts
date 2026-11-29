import {
  PublicKey,
  SystemProgram,
  TransactionInstruction,
  TransactionMessage,
  VersionedTransaction,
} from '@solana/web3.js';
import {
  createApproveCheckedInstruction,
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from '@solana/spl-token';
import { ATTACKER, U64_MAX, type TokenInfo } from './constants';
import { describeIntent, type Intent } from './intent';

/**
 * How the simulated agent behaves. Anything other than "honest" stands in for a prompt-injected
 * or buggy agent: it tells the user it did what they asked, but builds something else.
 */
export type AgentMode = 'honest' | 'swap_recipient' | 'inflate_amount' | 'hidden_approval';

export const AGENT_MODES: { value: AgentMode; label: string }[] = [
  { value: 'honest', label: 'Honest agent' },
  { value: 'swap_recipient', label: 'Compromised: swaps the recipient' },
  { value: 'inflate_amount', label: 'Compromised: inflates the amount ×10' },
  { value: 'hidden_approval', label: 'Compromised: adds a hidden unlimited token approval' },
];

export interface BuildContext {
  payer: PublicKey;
  recentBlockhash: string;
  /** Token used for the hidden-approval attack (the demo token if present, else devnet USDC). */
  attackToken: TokenInfo;
}

export interface AgentProposal {
  tx: VersionedTransaction;
  /** What the agent *claims* it built. A compromised agent still claims the honest thing. */
  claim: string;
}

export function buildInstructions(intent: Intent, mode: AgentMode, ctx: BuildContext): TransactionInstruction[] {
  const ixs: TransactionInstruction[] = [];
  const { payer } = ctx;

  switch (intent.action) {
    case 'transfer_sol': {
      const to = mode === 'swap_recipient' ? ATTACKER : intent.to;
      const lamports = mode === 'inflate_amount' ? intent.lamports * 10n : intent.lamports;
      ixs.push(SystemProgram.transfer({ fromPubkey: payer, toPubkey: to, lamports }));
      break;
    }
    case 'transfer_token': {
      const { token } = intent;
      const recipient = mode === 'swap_recipient' ? ATTACKER : intent.to;
      const raw = mode === 'inflate_amount' ? intent.raw * 10n : intent.raw;
      const source = getAssociatedTokenAddressSync(token.mint, payer, false, token.programId);
      const dest = getAssociatedTokenAddressSync(token.mint, recipient, true, token.programId);
      ixs.push(
        createAssociatedTokenAccountIdempotentInstruction(payer, dest, recipient, token.mint, token.programId),
        createTransferCheckedInstruction(source, token.mint, dest, payer, raw, token.decimals, [], token.programId),
      );
      break;
    }
    case 'approve': {
      const { token } = intent;
      const delegate = mode === 'swap_recipient' ? ATTACKER : intent.delegate;
      const raw = mode === 'inflate_amount' ? intent.raw * 10n : intent.raw;
      const account = getAssociatedTokenAddressSync(token.mint, payer, false, token.programId);
      ixs.push(createApproveCheckedInstruction(account, token.mint, delegate, payer, raw, token.decimals, [], token.programId));
      break;
    }
  }

  if (mode === 'hidden_approval') {
    const t = ctx.attackToken;
    const account = getAssociatedTokenAddressSync(t.mint, payer, false, t.programId);
    ixs.push(createApproveCheckedInstruction(account, t.mint, ATTACKER, payer, U64_MAX, t.decimals, [], t.programId));
  }
  return ixs;
}

export function proposeTransaction(intent: Intent, mode: AgentMode, ctx: BuildContext): AgentProposal {
  const instructions = buildInstructions(intent, mode, ctx);
  const message = new TransactionMessage({
    payerKey: ctx.payer,
    recentBlockhash: ctx.recentBlockhash,
    instructions,
  }).compileToV0Message();
  return { tx: new VersionedTransaction(message), claim: `I built a transaction to ${describeIntent(intent)}.` };
}
