export function generateTokens(count: number): string[] {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const tokens = new Set<string>();
  while (tokens.size < count) {
    const letter = letters.charAt(Math.floor(Math.random() * letters.length));
    const digitsCount = Math.floor(Math.random() * 2) + 3;
    let digits = '';
    for (let i = 0; i < digitsCount; i++) {
      digits += Math.floor(Math.random() * 10).toString();
    }
    tokens.add(`${letter}-${digits}`);
  }
  return Array.from(tokens);
}

export function generateShortId(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let result = '';
  for (let i = 0; i < 5; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * Generates a shuffled pool of tokens for a given section letter.
 * Uses Fisher-Yates shuffle on a set of unique 4-digit random numbers.
 * The pool is non-sequential and non-predictable.
 *
 * @param section - e.g. 'A', 'B', 'C'
 * @param count - how many tokens to generate (default 300)
 * @returns array of shuffled token strings e.g. ['B-4823', 'B-7291', ...]
 */
export function generateSectionPool(section: string, count: number = 300): string[] {
  // Generate `count` unique 4-digit numbers between 1000–9999
  const used = new Set<number>();
  while (used.size < count) {
    used.add(Math.floor(Math.random() * 9000) + 1000);
  }
  const arr = Array.from(used).map(n => `${section}-${n}`);

  // Fisher-Yates shuffle for unpredictable ordering
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
