import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * Sign-up needs a secret code, kept in a file on the server so it never sits in the image, the database or git.
 * The file is SIGNUP_CODE_FILE, or data/secrets/signup-code.txt from where the app runs (/app in Docker, where
 * ./data/secrets is mounted read-only). It is read on each use, so changing the code needs no restart.
 *
 * With no file, or an empty one, sign-up is closed to everyone: a missing code never means "anyone can join".
 */
function signupCode(): string | null {
  try {
    // Two plain reads rather than one with a computed path: a computed path makes the build trace the whole project.
    const text = process.env.SIGNUP_CODE_FILE
      ? readFileSync(process.env.SIGNUP_CODE_FILE, "utf8")
      : readFileSync("data/secrets/signup-code.txt", "utf8");
    return text.trim() || null;
  } catch {
    return null;
  }
}

export function signupOpen(): boolean {
  return signupCode() !== null;
}

const digest = (s: string) => createHash("sha256").update(s).digest();

/** Whether `given` is the code. Compared as hashes in constant time, so the answer's timing gives nothing away. */
export function signupCodeMatches(given: string): boolean {
  const code = signupCode();
  if (!code) return false;
  return timingSafeEqual(digest(given.trim()), digest(code));
}
