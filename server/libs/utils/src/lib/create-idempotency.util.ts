import { createHash } from 'node:crypto';

export const IDEMPOTENCY_IN_PROGRESS = 'IDEMPOTENCY_IN_PROGRESS';
export const IDEMPOTENCY_CONFLICT = 'IDEMPOTENCY_CONFLICT';

export function fingerprintCreateInput(input: object): string {
  const json = JSON.stringify(input, (_key, value: unknown) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return value;
    }

    const fields = value as Record<string, unknown>;

    return Object.fromEntries(
      Object.keys(fields)
        .sort()
        .map((key) => [key, fields[key]]),
    );
  });

  return createHash('sha256').update(json).digest('hex');
}
