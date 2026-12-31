import { isISO8601 } from 'class-validator';

export function isBankTime(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}/.test(value) &&
    isISO8601(value, { strict: true })
  );
}

export function parseBankTime(value: string) {
  const date = value.replace(' ', 'T');
  const hasOffset = /(Z|[+-]\d{2}:?\d{2})$/i.test(date);

  return new Date(hasOffset ? date : date + '+07:00');
}

export function bankTime(date: Date) {
  return new Date(date.getTime() + 7 * 3600_000)
    .toISOString()
    .slice(0, 19)
    .replace('T', ' ');
}
