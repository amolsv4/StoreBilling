/** Parses `yyyy-MM-dd` as a local calendar date (never via `new Date(string)`, which shifts by time zone). */
export function parseIsoDate(isoDate: string): Date {
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d);
}

function toIso(date: Date): string {
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Every calendar date from `from` to `to` inclusive, as `yyyy-MM-dd`. */
export function eachDate(from: string, to: string): string[] {
  const dates: string[] = [];
  const cursor = parseIsoDate(from);
  const end = parseIsoDate(to);
  while (cursor <= end && dates.length < 800) {
    dates.push(toIso(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}
