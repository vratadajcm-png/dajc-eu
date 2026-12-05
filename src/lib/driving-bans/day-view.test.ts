import { describe, expect, it } from 'vitest';
import { adjacentCalendarDay, isCalendarDay, jurisdictionFlag, overlapsLocalDay } from './day-view.mjs';

describe('daily driving bans list', () => {
  it('rejects invalid dates and handles leap days', () => {
    expect(isCalendarDay(null)).toBe(false);
    expect(isCalendarDay('2027-02-29')).toBe(false);
    expect(isCalendarDay('2028-02-29')).toBe(true);
    expect(adjacentCalendarDay('2027-12-31', 1)).toBe('2028-01-01');
    expect(adjacentCalendarDay('2027-03-28', 1)).toBe('2027-03-29');
  });

  it('includes a cross-midnight rule on both local days, but not a midnight-only endpoint', () => {
    const nightBan = { date: '2027-03-27', end_date: '2027-03-28', end_time: '05:00' };
    expect(['2027-03-26', '2027-03-27', '2027-03-28', '2027-03-29'].map(day => overlapsLocalDay(nightBan, day)))
      .toEqual([false, true, true, false]);
    const midnightBan = { ...nightBan, end_time: '00:00' };
    expect(overlapsLocalDay(midnightBan, '2027-03-27')).toBe(true);
    expect(overlapsLocalDay(midnightBan, '2027-03-28')).toBe(false);
  });

  it('uses the UK display flag without changing the tracked jurisdiction code', () => {
    expect(jurisdictionFlag('UK')).toBe('🇬🇧');
    expect(jurisdictionFlag('AT')).toBe('🇦🇹');
    expect(jurisdictionFlag('')).toBe('');
  });
});
