// Example pool only. The real pool is generated per event with
// `node scripts/generateTokenList.cjs` and is not committed.
// See README "Voting tokens" for why this file exists at all.
export const TOKEN_POOL: Record<string, string[]> = {
  A: ['A-1001', 'A-1002', 'A-1003', 'A-1004', 'A-1005'],
  B: ['B-2001', 'B-2002', 'B-2003', 'B-2004', 'B-2005'],
};
