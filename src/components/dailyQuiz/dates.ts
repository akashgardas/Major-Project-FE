// Calendar date strings are local to the challenge. UTC here only provides date arithmetic.
const dayMilliseconds = 86_400_000;

export function addDays(value: string, days: number) {
  return new Date(Date.parse(value) + days * dayMilliseconds).toISOString().slice(0, 10);
}

export function daysBetween(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / dayMilliseconds;
}

export function todayInZone(timeZone: string) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, calendar: 'iso8601', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts();
  const part = (name: string) => parts.find(item => item.type === name)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

export function displayDate(value: string, options: Intl.DateTimeFormatOptions = { dateStyle: 'medium' }) {
  return new Intl.DateTimeFormat(undefined, { ...options, timeZone: 'UTC' }).format(new Date(value));
}
