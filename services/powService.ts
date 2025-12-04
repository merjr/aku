// services/powService.ts

export const POW_DIFFICULTY = 4; // Number of leading zeros required in the hash

/**
 * A simple proof-of-work implementation.
 * The goal is to find a nonce such that the SHA-256 hash of the challenge + nonce
 * has a certain number of leading zeros.
 */

/**
 * Hashes a string using the SHA-256 algorithm.
 * @param str The string to hash.
 * @returns A promise that resolves to the hex-encoded hash.
 */
async function sha256(str: string): Promise<string> {
  const buffer = new TextEncoder().encode(str);
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Solves a proof-of-work challenge.
 * @param challenge A string to be included in the hashed value.
 * @param difficulty The number of leading zeros required in the hash.
 * @returns A promise that resolves to the nonce that solves the challenge.
 */
export async function solvePoW(challenge: string, difficulty: number): Promise<number> {
  let nonce = 0;
  const prefix = '0'.repeat(difficulty);

  while (true) {
    const data = `${challenge}:${nonce}`;
    const hash = await sha256(data);
    if (hash.startsWith(prefix)) {
      return nonce;
    }
    nonce++;
  }
}

/**
 * Verifies a proof-of-work solution.
 * @param challenge The original challenge string.
 * @param nonce The nonce that is claimed to solve the challenge.
 * @param difficulty The number of leading zeros required in the hash.
 * @returns A promise that resolves to true if the solution is valid, false otherwise.
 */
export async function verifyPoW(challenge: string, nonce: number, difficulty: number): Promise<boolean> {
  const data = `${challenge}:${nonce}`;
  const hash = await sha256(data);
  const prefix = '0'.repeat(difficulty);
  return hash.startsWith(prefix);
}
