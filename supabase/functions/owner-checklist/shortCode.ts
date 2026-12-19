// Short share codes for David's private link. No look-alike characters (0/O, 1/l/I), so a code survives being read aloud or retyped.
export const SHORT_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
export const SHORT_CODE_LENGTH = 10;

/** A random code with about 58 bits of entropy: far beyond guessing, short enough for one line of a text message. */
export function shortCode(length = SHORT_CODE_LENGTH): string {
  const size = SHORT_CODE_ALPHABET.length;
  const limit = 256 - (256 % size); // reject the uneven tail so every character is equally likely
  let out = '';
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += SHORT_CODE_ALPHABET[byte % size];
    }
  }
  return out;
}
