export function isCalendarDay(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function adjacentCalendarDay(day, offset) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

// Each event is filed under the civil date(s) it occupies in its own timezone.
// The midnight end is exclusive; do not extend a ban into another day.
export function overlapsLocalDay(event, day) {
  return event.date <= day && (event.end_date > day
    || (event.end_date === day && event.end_time !== '00:00'));
}

export function jurisdictionFlag(code) {
  const flagCode = code === 'UK' ? 'GB' : code;
  return /^[A-Z]{2}$/.test(flagCode)
    ? String.fromCodePoint(...[...flagCode].map(letter => 0x1f1e6 + letter.charCodeAt(0) - 65))
    : '';
}
