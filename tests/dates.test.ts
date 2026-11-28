import { describe, expect, it } from 'vitest';
import { comparePartialDates, isPartialDate } from '../src/model/dates';

describe('partial dates', () => {
  it.each(['1940', '1940-05', '1940-05-31', '2024-02-29'])('accepts %s', (d) => {
    expect(isPartialDate(d)).toBe(true);
  });

  it.each(['', '40', '1940-5', '1940-13', '1940-00', '2023-02-29', '1940-04-31', '31/12/1940', '1940-05-01T00'])(
    'rejects %s',
    (d) => {
      expect(isPartialDate(d)).toBe(false);
    },
  );

  it('compares at shared precision', () => {
    expect(comparePartialDates('1940', '1941')).toBeLessThan(0);
    expect(comparePartialDates('1940-05', '1940-03-12')).toBeGreaterThan(0);
    expect(comparePartialDates('1940', '1940-12-31')).toBe(0);
  });
});
