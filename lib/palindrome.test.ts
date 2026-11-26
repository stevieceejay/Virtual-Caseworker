import { describe, expect, it } from 'vitest';
import { isPalindrome } from '@/lib/palindrome';

describe('palindrome warm-up', () => {
  it('accepts racecar', () => {
    expect(isPalindrome('racecar')).toBe(true);
  });

  it('ignores capital letters', () => {
    expect(isPalindrome('Racecar')).toBe(true);
  });

  it('ignores spaces', () => {
    expect(isPalindrome('never odd or even')).toBe(true);
  });

  it('ignores punctuation', () => {
    expect(isPalindrome('A man, a plan, a canal: Panama!')).toBe(true);
  });

  it('accepts one letter', () => {
    expect(isPalindrome('A')).toBe(true);
  });

  it('rejects an empty string', () => {
    expect(isPalindrome('')).toBe(false);
  });

  it('rejects punctuation without letters or digits', () => {
    expect(isPalindrome('., !')).toBe(false);
  });

  it('rejects an ordinary non-palindrome', () => {
    expect(isPalindrome('reentry')).toBe(false);
  });
});
