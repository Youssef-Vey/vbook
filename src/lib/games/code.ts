/**
 * Room join codes: 6 characters from an unambiguous alphabet (no 0/O,
 * 1/I/L) — about 887M combinations, drawn from a CSPRNG so codes are
 * unguessable and never sequential.
 */

export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** A WAITING room older than this can no longer be joined or started. */
export const ROOM_EXPIRY_MS = 2 * 60 * 60 * 1000;

/**
 * Generate a room code. `randomIndex` is injectable for tests; by default
 * it draws from crypto.getRandomValues with rejection sampling so every
 * character is uniformly distributed.
 */
export function generateRoomCode(
  randomIndex: (maxExclusive: number) => number = secureRandomIndex
): string {
  let code = "";
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[randomIndex(ROOM_CODE_ALPHABET.length)];
  }
  return code;
}

function secureRandomIndex(maxExclusive: number): number {
  const limit = Math.floor(256 / maxExclusive) * maxExclusive;
  const buf = new Uint8Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    if (buf[0] < limit) return buf[0] % maxExclusive;
  }
}

/** Normalise user-typed codes: uppercase, strip spaces and dashes. */
export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}

export function isValidRoomCode(code: string): boolean {
  return (
    code.length === ROOM_CODE_LENGTH &&
    [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch))
  );
}

/** True when a WAITING room is too old to join/start. */
export function isRoomExpired(createdAt: Date, now: number): boolean {
  return now - createdAt.getTime() > ROOM_EXPIRY_MS;
}
