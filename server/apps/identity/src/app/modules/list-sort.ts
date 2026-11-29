import { BadRequestException } from '@nestjs/common';

import {
  LIST_SORT_LOCALES,
  LIST_SORT_ORDERS,
  type ListSortLocale,
} from '@common/constants/identity-list-sort.constants';
import type { ListSortOptions } from '@common/interfaces/grpc/identity/v1/identity';

export type ListOrder<Field extends string> = {
  field: Field;
  locale: ListSortLocale;
  direction: 1 | -1;
};

export function normalizeListSort<Field extends string>(
  input: ListSortOptions | undefined,
  fields: readonly Field[],
): ListOrder<Field> | undefined {
  if (!input) {
    return undefined;
  }

  const field = fields.find((value) => value === input.sortBy);
  const order = LIST_SORT_ORDERS.find(
    (value) => value === (input.sortOrder ?? 'asc'),
  );
  const locale = LIST_SORT_LOCALES.find(
    (value) => value === (input.locale ?? 'vi'),
  );

  if (!field || !order || !locale) {
    throw new BadRequestException('Invalid list sort options');
  }

  return { field, locale, direction: order === 'desc' ? -1 : 1 };
}
