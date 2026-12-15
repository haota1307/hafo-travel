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
