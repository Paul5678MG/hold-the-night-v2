import { describe, expect, it } from 'vitest';
import { sanitizeName, suggestNickname, validateNickname } from './nickname';

describe('nickname validation', () => {
  it('accepts 2 to 12 letters, digits, spaces, dashes and underscores, trimmed', () => {
    expect(validateNickname('Ana')).toEqual({ ok: true, name: 'Ana' });
    expect(validateNickname('  Night_Owl-9  ')).toEqual({ ok: true, name: 'Night_Owl-9' });
    expect(validateNickname('AB')).toEqual({ ok: true, name: 'AB' });
    expect(validateNickname('twelve chars')).toEqual({ ok: true, name: 'twelve chars' });
  });

  it('rejects names that are too short or too long', () => {
    expect(validateNickname('A').ok).toBe(false);
    expect(validateNickname('   A   ').ok).toBe(false);
    expect(validateNickname('').ok).toBe(false);
    expect(validateNickname('thirteen char').ok).toBe(false);
  });

  it('rejects markup and other characters', () => {
    expect(validateNickname('<b>hi</b>').ok).toBe(false);
    expect(validateNickname('a.b').ok).toBe(false);
    expect(validateNickname('émile').ok).toBe(false);
    expect(validateNickname(42).ok).toBe(false);
    expect(validateNickname(null).ok).toBe(false);
  });

  it('rejects offensive words, also with separators or digits in between', () => {
    expect(validateNickname('shit').ok).toBe(false);
    expect(validateNickname('Big SHIT').ok).toBe(false);
    expect(validateNickname('f-u-c-k').ok).toBe(false);
    expect(validateNickname('sh1t').ok).toBe(false);
    expect(validateNickname('Night Owl').ok).toBe(true);
  });

  it('explains why a name was refused', () => {
    const result = validateNickname('A');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason.length).toBeGreaterThan(0);
  });
});

describe('suggested nickname', () => {
  it('is a ready-made GUEST name that passes validation', () => {
    expect(suggestNickname(42)).toBe('GUEST-042');
    expect(suggestNickname(1007)).toBe('GUEST-007');
    expect(suggestNickname(-5)).toBe('GUEST-005');
    expect(suggestNickname(Number.NaN)).toBe('GUEST-000');
    const names = Array.from({ length: 1000 }, (_, i) => suggestNickname(i));
    expect(new Set(names).size).toBe(1000);
    expect(names.every((name) => validateNickname(name).ok)).toBe(true);
  });
});

describe('sanitizeName', () => {
  it('keeps a valid name and falls back to the placeholder otherwise', () => {
    expect(sanitizeName(' Zed ')).toBe('Zed');
    expect(sanitizeName('<i>')).toBe('---');
    expect(sanitizeName(7)).toBe('---');
  });
});
