import { describe, expect, it } from 'vitest';
import { wrapText } from '../wrap';

// 10px per character makes expected breaks easy to reason about.
const measure = (s: string) => s.length * 10;

describe('wrapText', () => {
  it('keeps short text on one line', () => {
    expect(wrapText('hello world', 200, measure)).toEqual({ lines: ['hello world'], brokeWord: false });
  });

  it('breaks greedily at spaces', () => {
    // "aaa bbb" is 70px, "aaa bbb ccc" is 110px.
    expect(wrapText('aaa bbb ccc ddd', 100, measure).lines).toEqual(['aaa bbb', 'ccc ddd']);
  });

  it('respects explicit newlines', () => {
    expect(wrapText('one\ntwo three', 500, measure).lines).toEqual(['one', 'two three']);
  });

  it('collapses repeated spaces', () => {
    expect(wrapText('a    b', 500, measure).lines).toEqual(['a b']);
  });

  it('splits a word that is wider than the line and flags it', () => {
    const res = wrapText('abcdefghij', 40, measure);
    expect(res.brokeWord).toBe(true);
    expect(res.lines).toEqual(['abcd', 'efgh', 'ij']);
  });

  it('never produces a line wider than maxWidth unless a single character is wider', () => {
    const text = 'The quick brown fox jumps over the lazy dog again and again';
    for (const width of [30, 55, 80, 120, 300]) {
      for (const line of wrapText(text, width, measure).lines) {
        expect(measure(line)).toBeLessThanOrEqual(Math.max(width, 10));
      }
    }
  });
});
