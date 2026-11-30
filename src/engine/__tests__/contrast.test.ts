import { describe, expect, it } from 'vitest';
import { contrastRatio, worstContrast } from '../contrast';

describe('contrastRatio (WCAG)', () => {
  it('black on white is 21:1', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
  });

  it('is symmetric', () => {
    expect(contrastRatio('#123456', '#ABCDEF')).toBeCloseTo(contrastRatio('#ABCDEF', '#123456'), 10);
  });

  it('matches the known #777777-on-white value (just below 4.5)', () => {
    expect(contrastRatio('#777777', '#FFFFFF')).toBeCloseTo(4.48, 2);
  });

  it('accepts 3-digit hex', () => {
    expect(contrastRatio('#fff', '#000')).toBeCloseTo(21, 5);
  });

  it('worstContrast uses the weakest background sample', () => {
    expect(worstContrast('#FFFFFF', ['#000000', '#777777'])).toBeCloseTo(4.48, 2);
  });
});
