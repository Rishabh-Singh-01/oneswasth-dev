import { randomInt } from "node:crypto";

// No look-alikes: 0 O o 1 l I are left out, so a password read aloud or copied by hand survives.
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz";
const DIGITS = "23456789";
const LENGTH = 12;

const pick = (alphabet: string): string => alphabet.charAt(randomInt(alphabet.length));

/**
 * 12 characters from an unambiguous alphabet, always with at least one letter and one digit
 * (so it satisfies the shared `NewPassword` rules). Never log it.
 */
export function generateTempPassword(): string {
  const chars = [pick(LETTERS), pick(DIGITS)];
  while (chars.length < LENGTH) {
    chars.push(pick(LETTERS + DIGITS));
  }
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j] as string, chars[i] as string];
  }
  return chars.join("");
}
