import { describe, expect, it } from 'vitest';
import { clampBlessAmount, isValidEmail, validateSupportNote } from './support';

describe('support helpers', () => {
  it('clamps blessings to the Paystack NGN bounds and rounds to naira steps', () => {
    expect(clampBlessAmount(5)).toBe(100);
    expect(clampBlessAmount(600)).toBe(600);
    expect(clampBlessAmount(149)).toBe(100);
    expect(clampBlessAmount(999999)).toBe(100000);
    expect(clampBlessAmount('abc')).toBeNull();
  });

  it('checks emails and note validation', () => {
    expect(isValidEmail('oasiscreationshub@gmail.com')).toBe(true);
    expect(isValidEmail('nope')).toBe(false);
    expect(validateSupportNote({ category: 'talk', message: 'hello there' })).toBeNull();
    expect(validateSupportNote({ category: 'talk', message: 'hi' })).toContain('Write a little more');
    expect(validateSupportNote({ category: 'talk', message: 'hello there', email: 'bad' })).toContain('email');
  });
});
