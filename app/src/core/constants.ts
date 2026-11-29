import { PublicKey, SystemProgram, ComputeBudgetProgram } from '@solana/web3.js';
import {
  TOKEN_PROGRAM_ID,
  TOKEN_2022_PROGRAM_ID,
  ASSOCIATED_TOKEN_PROGRAM_ID,
} from '@solana/spl-token';

export const MEMO_PROGRAM_ID = new PublicKey('MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr');
export const MEMO_V1_PROGRAM_ID = new PublicKey('Memo1UhkJRfHyvLMcVucJwxXeuD728EqVDDwQDxFMNo');

/** Programs Sign-Check can fully decode. */
export const DECODED_PROGRAMS: Record<string, string> = {
  [SystemProgram.programId.toBase58()]: 'System Program',
  [TOKEN_PROGRAM_ID.toBase58()]: 'SPL Token',
  [TOKEN_2022_PROGRAM_ID.toBase58()]: 'Token-2022',
  [ASSOCIATED_TOKEN_PROGRAM_ID.toBase58()]: 'Associated Token Account',
  [ComputeBudgetProgram.programId.toBase58()]: 'Compute Budget',
  [MEMO_PROGRAM_ID.toBase58()]: 'Memo',
  [MEMO_V1_PROGRAM_ID.toBase58()]: 'Memo (v1)',
};

/** Well-known programs Sign-Check recognises by name but does not decode. */
export const KNOWN_UNDECODED_PROGRAMS: Record<string, string> = {
  Stake11111111111111111111111111111111111111: 'Stake Program',
  AddressLookupTab1e1111111111111111111111111: 'Address Lookup Table',
  JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4: 'Jupiter Aggregator v6',
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: 'Orca Whirlpools',
  '675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8': 'Raydium AMM v4',
};

export interface Contact {
  name: string;
  address: PublicKey;
}

/** Demo address book (devnet addresses with no private keys held by the app). */
export const CONTACTS: Contact[] = [
  { name: 'Alice', address: new PublicKey('AFnb9sVTeW4UjPUcQbe4suUBz9qvAfRtuQnRxL3kdDau') },
  { name: 'Bob', address: new PublicKey('5vZwoJCtHeRmNE8XGC5N3TgAxYTgtZwB2VbjwWwepa2e') },
];

/** Address the simulated "compromised agent" tries to slip in. Deliberately NOT in the address book. */
export const ATTACKER = new PublicKey('4NwULS72wi1JEYvw6dc3pUBQXNWTZQG9RFJoHdtrgTFf');

export interface TokenInfo {
  symbol: string;
  mint: PublicKey;
  decimals: number;
  programId: PublicKey;
}

/** Circle's devnet USDC mint. */
export const DEVNET_USDC: TokenInfo = {
  symbol: 'USDC',
  mint: new PublicKey('4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU'),
  decimals: 6,
  programId: TOKEN_PROGRAM_ID,
};

export const DEMO_TOKEN_DECIMALS = 6;

export const U64_MAX = 18446744073709551615n;
export const LAMPORTS_PER_SOL_BIG = 1_000_000_000n;
