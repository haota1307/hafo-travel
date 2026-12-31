import { isDateString } from 'class-validator';

export const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
export const DATE_ONLY_NONZERO_YEAR_PATTERN = /^(?!0000)\d{4}-\d{2}-\d{2}$/;

export const TIME_HH_MM_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

export const TIMEZONE_SUFFIX_PATTERN = /(Z|[+-]\d{2}:\d{2})$/;

export function isDateTimeWithTimezone(value: string) {
  return (
    isDateString(value, { strict: true }) && TIMEZONE_SUFFIX_PATTERN.test(value)
  );
}

export function isDateOnly(value: string) {
  return DATE_ONLY_PATTERN.test(value) && isDateString(value, { strict: true });
}

export function isDateOnlyWithNonzeroYear(value: string) {
  return (
    DATE_ONLY_NONZERO_YEAR_PATTERN.test(value) &&
    isDateString(value, { strict: true })
  );
}
