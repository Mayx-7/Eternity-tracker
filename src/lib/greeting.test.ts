import { describe, expect, it } from 'vitest';
import { extractFirstName, getGreetingLines } from './greeting';

function atLocalTime(hour: number, minute: number): Date {
  return new Date(2027, 0, 2, hour, minute, 0, 0);
}

describe('extractFirstName', () => {
  it('returns null for missing or blank names', () => {
    expect(extractFirstName(undefined)).toBeNull();
    expect(extractFirstName(null)).toBeNull();
    expect(extractFirstName('')).toBeNull();
    expect(extractFirstName('   ')).toBeNull();
  });

  it('extracts the first word and trims surrounding whitespace', () => {
    expect(extractFirstName('  jordan rivera  ')).toBe('Jordan');
    expect(extractFirstName('ALEX')).toBe('Alex');
    expect(extractFirstName('sam')).toBe('Sam');
    expect(extractFirstName('m')).toBe('M');
  });

  it('preserves intentional internal casing like McKenzie', () => {
    expect(extractFirstName('McKenzie Brooks')).toBe('McKenzie');
    expect(extractFirstName('deShawn Lee')).toBe('DeShawn');
  });
});

describe('getGreetingLines', () => {
  it('handles Morning range (05:00 to 11:59)', () => {
    expect(getGreetingLines(atLocalTime(5, 0), 'alex')).toEqual({
      line1: 'Morning,',
      line2: 'Alex',
    });
    expect(getGreetingLines(atLocalTime(11, 59), 'alex')).toEqual({
      line1: 'Morning,',
      line2: 'Alex',
    });
    expect(getGreetingLines(atLocalTime(5, 0), null)).toEqual({
      line1: 'Good',
      line2: 'Morning',
    });
  });

  it('handles Afternoon range (12:00 to 16:59)', () => {
    expect(getGreetingLines(atLocalTime(12, 0), 'Maya Patel')).toEqual({
      line1: 'Afternoon,',
      line2: 'Maya',
    });
    expect(getGreetingLines(atLocalTime(16, 59), 'Maya Patel')).toEqual({
      line1: 'Afternoon,',
      line2: 'Maya',
    });
    expect(getGreetingLines(atLocalTime(12, 0), '')).toEqual({
      line1: 'Good',
      line2: 'Afternoon',
    });
  });

  it('handles Evening range (17:00 to 22:59)', () => {
    expect(getGreetingLines(atLocalTime(17, 0), 'NOAH')).toEqual({
      line1: 'Evening,',
      line2: 'Noah',
    });
    expect(getGreetingLines(atLocalTime(22, 59), 'NOAH')).toEqual({
      line1: 'Evening,',
      line2: 'Noah',
    });
    expect(getGreetingLines(atLocalTime(22, 59), '   ')).toEqual({
      line1: 'Good',
      line2: 'Evening',
    });
  });

  it('handles late-night range (23:00 to 04:59)', () => {
    expect(getGreetingLines(atLocalTime(23, 0), 'priya')).toEqual({
      line1: 'Still up,',
      line2: 'Priya',
    });
    expect(getGreetingLines(atLocalTime(0, 0), 'priya')).toEqual({
      line1: 'Still up,',
      line2: 'Priya',
    });
    expect(getGreetingLines(atLocalTime(4, 59), 'priya')).toEqual({
      line1: 'Still up,',
      line2: 'Priya',
    });
    expect(getGreetingLines(atLocalTime(23, 0), undefined)).toEqual({
      line1: 'Still',
      line2: 'Up',
    });
    expect(getGreetingLines(atLocalTime(4, 59), null)).toEqual({
      line1: 'Still',
      line2: 'Up',
    });
  });
});
