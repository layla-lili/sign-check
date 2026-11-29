import {
  ComputeBudgetInstruction,
  ComputeBudgetProgram,
  PublicKey,
  SystemInstruction,
  SystemProgram,
  TransactionInstruction,
  VersionedTransaction,
  type AddressLookupTableAccount,
} from '@solana/web3.js';
import {
  ASSOCIATED_TOKEN_PROGRAM_ID,
  AuthorityType,
  TOKEN_2022_PROGRAM_ID,
  TOKEN_PROGRAM_ID,
  TokenInstruction,
  decodeInstruction,
} from '@solana/spl-token';
import { DECODED_PROGRAMS, KNOWN_UNDECODED_PROGRAMS, MEMO_PROGRAM_ID, MEMO_V1_PROGRAM_ID } from './constants';

/** A single thing the transaction will do, derived only from its bytes. */
export type Effect =
  | { kind: 'sol_transfer'; from: string; to: string; lamports: bigint }
  | { kind: 'token_transfer'; source: string; destination: string; owner: string; amount: bigint; mint?: string; decimals?: number }
  | { kind: 'token_approve'; account: string; delegate: string; owner: string; amount: bigint; mint?: string; decimals?: number }
  | { kind: 'token_revoke'; account: string; owner: string }
  | { kind: 'set_authority'; account: string; authorityType: string; newAuthority: string | null }
  | { kind: 'assign'; account: string; newOwnerProgram: string }
  | { kind: 'close_account'; account: string; destination: string; owner: string }
  | { kind: 'mint_to'; mint: string; destination: string; amount: bigint }
  | { kind: 'create_account'; from: string; newAccount: string; lamports: bigint; ownerProgram: string }
  | { kind: 'create_ata'; payer: string; ata: string; owner: string; mint: string }
  | { kind: 'init_mint'; mint: string; decimals: number; mintAuthority: string }
  | { kind: 'compute_budget'; detail: string }
  | { kind: 'memo'; text: string }
  | { kind: 'undecoded'; programId: string; programName: string; detail: string }
  | { kind: 'unknown_program'; programId: string; dataLength: number };

export interface DecodedInstruction {
  index: number;
  programId: string;
  programName: string;
  effect: Effect;
}

export interface DecodedTransaction {
  feePayer: string;
  instructions: DecodedInstruction[];
  /** True if the message uses address lookup tables that were not provided, so some accounts are unknown. */
  unresolvedLookups: boolean;
}

const b58 = (k: PublicKey) => k.toBase58();

/** Turn the compiled message back into plain instructions with full account metadata. */
export function toInstructions(
  tx: VersionedTransaction,
  lookupTables: AddressLookupTableAccount[] = [],
): { instructions: TransactionInstruction[]; unresolvedLookups: boolean } {
  const msg = tx.message;
  const needsLookups = msg.addressTableLookups.length > 0;
  const haveAll =
    !needsLookups || msg.addressTableLookups.every((l) => lookupTables.some((t) => t.key.equals(l.accountKey)));
  const keys = haveAll ? msg.getAccountKeys({ addressLookupTableAccounts: lookupTables }) : null;
  const staticKeys = msg.staticAccountKeys;

  const instructions = msg.compiledInstructions.map((ci) => {
    const keyAt = (i: number): PublicKey =>
      keys ? keys.get(i)! : i < staticKeys.length ? staticKeys[i] : PublicKey.default;
    return new TransactionInstruction({
      programId: keyAt(ci.programIdIndex),
      keys: ci.accountKeyIndexes.map((i) => ({
        pubkey: keyAt(i),
        isSigner: msg.isAccountSigner(i),
        isWritable: msg.isAccountWritable(i),
      })),
      data: Buffer.from(ci.data),
    });
  });
  return { instructions, unresolvedLookups: needsLookups && !haveAll };
}

function decodeSystem(ix: TransactionInstruction): Effect {
  const type = SystemInstruction.decodeInstructionType(ix);
  switch (type) {
    case 'Transfer': {
      const d = SystemInstruction.decodeTransfer(ix);
      return { kind: 'sol_transfer', from: b58(d.fromPubkey), to: b58(d.toPubkey), lamports: BigInt(d.lamports) };
    }
    case 'TransferWithSeed': {
      const d = SystemInstruction.decodeTransferWithSeed(ix);
      return { kind: 'sol_transfer', from: b58(d.fromPubkey), to: b58(d.toPubkey), lamports: BigInt(d.lamports) };
    }
    case 'Assign': {
      const d = SystemInstruction.decodeAssign(ix);
      return { kind: 'assign', account: b58(d.accountPubkey), newOwnerProgram: b58(d.programId) };
    }
    case 'AssignWithSeed': {
      const d = SystemInstruction.decodeAssignWithSeed(ix);
      return { kind: 'assign', account: b58(d.accountPubkey), newOwnerProgram: b58(d.programId) };
    }
    case 'Create': {
      const d = SystemInstruction.decodeCreateAccount(ix);
      return {
        kind: 'create_account',
        from: b58(d.fromPubkey),
        newAccount: b58(d.newAccountPubkey),
        lamports: BigInt(d.lamports),
        ownerProgram: b58(d.programId),
      };
    }
    default:
      return { kind: 'undecoded', programId: b58(ix.programId), programName: 'System Program', detail: type };
  }
}

const AUTHORITY_NAMES: Record<number, string> = {
  [AuthorityType.MintTokens]: 'mint authority',
  [AuthorityType.FreezeAccount]: 'freeze authority',
  [AuthorityType.AccountOwner]: 'account owner',
  [AuthorityType.CloseAccount]: 'close authority',
};

function decodeToken(ix: TransactionInstruction, programId: PublicKey, programName: string): Effect {
  let d;
  try {
    d = decodeInstruction(ix, programId);
  } catch {
    return { kind: 'undecoded', programId: b58(programId), programName, detail: `instruction #${ix.data[0]}` };
  }
  switch (d.data.instruction) {
    case TokenInstruction.Transfer: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.Transfer } }>;
      return {
        kind: 'token_transfer',
        source: b58(x.keys.source.pubkey),
        destination: b58(x.keys.destination.pubkey),
        owner: b58(x.keys.owner.pubkey),
        amount: BigInt(x.data.amount),
      };
    }
    case TokenInstruction.TransferChecked: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.TransferChecked } }>;
      return {
        kind: 'token_transfer',
        source: b58(x.keys.source.pubkey),
        destination: b58(x.keys.destination.pubkey),
        owner: b58(x.keys.owner.pubkey),
        amount: BigInt(x.data.amount),
        mint: b58(x.keys.mint.pubkey),
        decimals: x.data.decimals,
      };
    }
    case TokenInstruction.Approve: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.Approve } }>;
      return {
        kind: 'token_approve',
        account: b58(x.keys.account.pubkey),
        delegate: b58(x.keys.delegate.pubkey),
        owner: b58(x.keys.owner.pubkey),
        amount: BigInt(x.data.amount),
      };
    }
    case TokenInstruction.ApproveChecked: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.ApproveChecked } }>;
      return {
        kind: 'token_approve',
        account: b58(x.keys.account.pubkey),
        delegate: b58(x.keys.delegate.pubkey),
        owner: b58(x.keys.owner.pubkey),
        amount: BigInt(x.data.amount),
        mint: b58(x.keys.mint.pubkey),
        decimals: x.data.decimals,
      };
    }
    case TokenInstruction.Revoke: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.Revoke } }>;
      return { kind: 'token_revoke', account: b58(x.keys.account.pubkey), owner: b58(x.keys.owner.pubkey) };
    }
    case TokenInstruction.SetAuthority: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.SetAuthority } }>;
      return {
        kind: 'set_authority',
        account: b58(x.keys.account.pubkey),
        authorityType: AUTHORITY_NAMES[x.data.authorityType] ?? `authority type ${x.data.authorityType}`,
        newAuthority: x.data.newAuthority ? b58(x.data.newAuthority) : null,
      };
    }
    case TokenInstruction.CloseAccount: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.CloseAccount } }>;
      return {
        kind: 'close_account',
        account: b58(x.keys.account.pubkey),
        destination: b58(x.keys.destination.pubkey),
        owner: b58(x.keys.authority.pubkey),
      };
    }
    case TokenInstruction.MintTo:
    case TokenInstruction.MintToChecked: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.MintTo } }>;
      return {
        kind: 'mint_to',
        mint: b58(x.keys.mint.pubkey),
        destination: b58(x.keys.destination.pubkey),
        amount: BigInt(x.data.amount),
      };
    }
    case TokenInstruction.InitializeMint:
    case TokenInstruction.InitializeMint2: {
      const x = d as Extract<typeof d, { data: { instruction: TokenInstruction.InitializeMint2 } }>;
      return {
        kind: 'init_mint',
        mint: b58(x.keys.mint.pubkey),
        decimals: x.data.decimals,
        mintAuthority: b58(x.data.mintAuthority),
      };
    }
    default:
      return {
        kind: 'undecoded',
        programId: b58(programId),
        programName,
        detail: TokenInstruction[d.data.instruction] ?? `instruction #${d.data.instruction}`,
      };
  }
}

function decodeAta(ix: TransactionInstruction): Effect {
  const variant = ix.data.length === 0 ? 0 : ix.data[0];
  if ((variant === 0 || variant === 1) && ix.keys.length >= 4) {
    return {
      kind: 'create_ata',
      payer: b58(ix.keys[0].pubkey),
      ata: b58(ix.keys[1].pubkey),
      owner: b58(ix.keys[2].pubkey),
      mint: b58(ix.keys[3].pubkey),
    };
  }
  return {
    kind: 'undecoded',
    programId: b58(ix.programId),
    programName: 'Associated Token Account',
    detail: variant === 2 ? 'RecoverNested' : `instruction #${variant}`,
  };
}

function decodeComputeBudget(ix: TransactionInstruction): Effect {
  try {
    const type = ComputeBudgetInstruction.decodeInstructionType(ix);
    if (type === 'SetComputeUnitPrice') {
      const d = ComputeBudgetInstruction.decodeSetComputeUnitPrice(ix);
      return { kind: 'compute_budget', detail: `priority fee ${d.microLamports} micro-lamports per compute unit` };
    }
    if (type === 'SetComputeUnitLimit') {
      const d = ComputeBudgetInstruction.decodeSetComputeUnitLimit(ix);
      return { kind: 'compute_budget', detail: `compute limit ${d.units} units` };
    }
    return { kind: 'compute_budget', detail: type };
  } catch {
    return { kind: 'compute_budget', detail: 'compute budget setting' };
  }
}

export function decodeInstructionEffect(ix: TransactionInstruction): Effect {
  const pid = ix.programId;
  if (pid.equals(SystemProgram.programId)) return decodeSystem(ix);
  if (pid.equals(TOKEN_PROGRAM_ID)) return decodeToken(ix, TOKEN_PROGRAM_ID, 'SPL Token');
  if (pid.equals(TOKEN_2022_PROGRAM_ID)) return decodeToken(ix, TOKEN_2022_PROGRAM_ID, 'Token-2022');
  if (pid.equals(ASSOCIATED_TOKEN_PROGRAM_ID)) return decodeAta(ix);
  if (pid.equals(ComputeBudgetProgram.programId)) return decodeComputeBudget(ix);
  if (pid.equals(MEMO_PROGRAM_ID) || pid.equals(MEMO_V1_PROGRAM_ID)) {
    return { kind: 'memo', text: Buffer.from(ix.data).toString('utf8') };
  }
  const known = KNOWN_UNDECODED_PROGRAMS[b58(pid)];
  if (known) return { kind: 'undecoded', programId: b58(pid), programName: known, detail: 'not decoded by Sign-Check' };
  return { kind: 'unknown_program', programId: b58(pid), dataLength: ix.data.length };
}

export function programName(programId: string): string {
  return DECODED_PROGRAMS[programId] ?? KNOWN_UNDECODED_PROGRAMS[programId] ?? 'Unknown program';
}

export function decodeTransaction(
  tx: VersionedTransaction,
  lookupTables: AddressLookupTableAccount[] = [],
): DecodedTransaction {
  const { instructions, unresolvedLookups } = toInstructions(tx, lookupTables);
  return {
    feePayer: b58(tx.message.staticAccountKeys[0]),
    unresolvedLookups,
    instructions: instructions.map((ix, index) => ({
      index,
      programId: b58(ix.programId),
      programName: programName(b58(ix.programId)),
      effect: decodeInstructionEffect(ix),
    })),
  };
}
