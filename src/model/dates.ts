const PARTIAL_DATE = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?$/;

export function isPartialDate(value: string): boolean {
  const m = PARTIAL_DATE.exec(value);
  if (!m) return false;
  const [, , month, day] = m;
  if (month === undefined) return true;
  const mo = Number(month);
  if (mo < 1 || mo > 12) return false;
  if (day === undefined) return true;
  const d = Number(day);
  const daysInMonth = new Date(Date.UTC(Number(m[1]), mo, 0)).getUTCDate();
  return d >= 1 && d <= daysInMonth;
}

export function comparePartialDates(a: string, b: string): number {
  const len = Math.min(a.length, b.length);
  const pa = a.slice(0, len);
  const pb = b.slice(0, len);
  return pa < pb ? -1 : pa > pb ? 1 : 0;
}

export function yearOf(value: string): string {
  return value.slice(0, 4);
}
