import { BadRequestException } from '@nestjs/common';
import { isISO8601 } from 'class-validator';

import {
  AUDIT_ACTIONS,
  type AuditAction,
} from '@common/constants/audit.constants';
import type { AuditField } from '@common/interfaces/grpc/audit/v1/audit';

export function isAuditIdentifier(value: unknown): value is string {
  return typeof value === 'string' && /^[a-zA-Z0-9_:/.-]{1,160}$/.test(value);
}

export function auditFields(action: AuditAction, fields: AuditField[]) {
  const rules = AUDIT_ACTIONS[action].fields;
  const names = new Set<string>();

  if (!rules || !Array.isArray(fields)) {
    throw new BadRequestException('Invalid audit details');
  }

  for (const [name, rule] of Object.entries(rules)) {
    if (
      typeof rule === 'object' &&
      'after' in rule &&
      !fields.some((field) => field?.name === name)
    ) {
      throw new BadRequestException('Missing audit transition');
    }
  }

  return fields.map((field) => {
    if (
      !field ||
      typeof field.name !== 'string' ||
      !Object.hasOwn(rules, field.name) ||
      names.has(field.name)
    ) {
      throw new BadRequestException('Invalid audit field');
    }

    const { name, before, after } = field;
    const rule = rules[name];
    names.add(name);

    if (rule === 'changed' && before === undefined && after === undefined) {
      return { name };
    }

    if (before === after || rule === 'changed') {
      throw new BadRequestException('Invalid audit change');
    }

    if (typeof rule === 'object' && 'after' in rule) {
      if (
        (rule.before
          ? typeof before !== 'string' || !rule.before.includes(before)
          : before !== undefined) ||
        typeof after !== 'string' ||
        !rule.after.includes(after)
      ) {
        throw new BadRequestException('Invalid audit transition');
      }

      return { name, ...(before !== undefined && { before }), after };
    }

    for (const value of [before, after]) {
      if (value === undefined) {
        continue;
      }

      if (
        typeof value !== 'string' ||
        !(rule === 'catalogText'
          ? Array.from(value).length <= 2000
          : rule === 'sagaReason'
            ? value.trim().length > 0 && value.length <= 500
            : rule === 'id'
              ? isAuditIdentifier(value)
              : rule === 'integer'
                ? /^-?\d+$/.test(value)
                : rule === 'timestamp'
                  ? isISO8601(value, { strict: true, strictSeparator: true }) &&
                    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)
                  : rule.includes(value))
      ) {
        throw new BadRequestException('Invalid audit field value');
      }
    }

    return {
      name,
      ...(before !== undefined && { before }),
      ...(after !== undefined && { after }),
    };
  });
}
