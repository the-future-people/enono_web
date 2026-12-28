/**
 * Lets a locked till check a PIN by itself, so losing the internet never strands a sale.
 * Only opens the screen again: the server checks every real sign-in.
 */
export interface PinCheck {
  salt: string;
  hash: string;
}

/** Slow on purpose, since there are only 10,000 PINs to try. */
const ROUNDS = 200_000;

async function hash(pin: string, salt: string): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", text.encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: text.encode(salt), iterations: ROUNDS },
    key,
    256,
  );
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function makeCheck(pin: string): Promise<PinCheck> {
  const salt = crypto.randomUUID();
  return { salt, hash: await hash(pin, salt) };
}

export async function matches(pin: string, check: PinCheck): Promise<boolean> {
  return (await hash(pin, check.salt)) === check.hash;
}

/** The same rule as the server: no runs such as 1111, 1234 or 4321. */
export function isEasy(pin: string): boolean {
  const steps = [1, 2, 3].map((place) => Number(pin[place]) - Number(pin[place - 1]));
  return Math.abs(steps[0]!) <= 1 && steps.every((step) => step === steps[0]);
}
