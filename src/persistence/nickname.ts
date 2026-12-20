import { UI } from '../config';

export type NicknameCheck =
  { readonly ok: true; readonly name: string } | { readonly ok: false; readonly reason: string };

const { minLength, maxLength, placeholder, guestPrefix, guestDigits, blockedWords } = UI.nickname;
const ALLOWED = /^[A-Za-z0-9 _-]+$/;
const LOOK_ALIKES: Readonly<Record<string, string>> = {
  '0': 'o',
  '1': 'i',
  '3': 'e',
  '4': 'a',
  '5': 's',
  '7': 't',
};

function offensive(name: string): boolean {
  const flat = name
    .toLowerCase()
    .replace(/[0-9]/g, (digit) => LOOK_ALIKES[digit] ?? digit)
    .replace(/[^a-z]/g, '');
  return blockedWords.some((word) => flat.includes(word));
}

/** 2 to 12 letters, digits, spaces, "-" or "_", trimmed, and not on the built-in list. */
export function validateNickname(value: unknown): NicknameCheck {
  if (typeof value !== 'string') return { ok: false, reason: 'Type a nickname' };
  const name = value.trim();
  if (name.length < minLength) {
    return { ok: false, reason: `Use at least ${minLength} characters` };
  }
  if (name.length > maxLength) {
    return { ok: false, reason: `Use at most ${maxLength} characters` };
  }
  if (!ALLOWED.test(name)) {
    return { ok: false, reason: 'Use letters, digits, spaces, - or _' };
  }
  if (offensive(name)) return { ok: false, reason: 'Please pick another nickname' };
  return { ok: true, name };
}

/** A valid nickname, or the placeholder. */
export function sanitizeName(value: unknown): string {
  const check = validateNickname(value);
  return check.ok ? check.name : placeholder;
}

/** A ready-made name such as GUEST-042, so anyone saves with one click. */
export function suggestNickname(seed: number): string {
  const size = 10 ** guestDigits;
  const number = Number.isFinite(seed) ? Math.abs(Math.trunc(seed)) % size : 0;
  return `${guestPrefix}${String(number).padStart(guestDigits, '0')}`;
}
