import { BadRequestException } from '@nestjs/common';
import { maxLength } from 'class-validator';

import { LIST_SORT_ORDERS } from '@common/constants/identity-list-sort.constants';
import {
  CONTENT_KINDS,
  CONTENT_LOCALES,
  CONTENT_SORT_FIELDS,
  CONTENT_STATUSES,
  CONTENT_LIST_LIMITS,
} from '@common/constants/website-content.constants';
import type { WebsitePageListRequest } from '@common/interfaces/grpc/identity/v1/identity';
import type { ContentListParams } from '@common/interfaces/website-content/website-content';

function requireOption<T extends string>(
  options: readonly T[],
  value: string,
  message: string,
) {
  const option = options.find((item) => item === value);

  if (!option) {
    throw new BadRequestException(message);
  }

  return option;
}

export function requireContentLocale(value: string) {
  return requireOption(CONTENT_LOCALES, value, 'Invalid locale');
}

export function requireContentKind(value: string) {
  return requireOption(CONTENT_KINDS, value, 'Invalid page kind');
}

function requireStatuses(values: string[] = []) {
  if (values.length > CONTENT_STATUSES.length) {
    throw new BadRequestException('Invalid publication states');
  }

  return values.map((value) =>
    requireOption(CONTENT_STATUSES, value, 'Invalid publication state'),
  );
}

export function normalizeContentList(
  request: WebsitePageListRequest,
): ContentListParams {
  const { page, limit, ownerIds = [], search, sortBy, sortOrder } = request;

  if (
    !Number.isInteger(page) ||
    page < 1 ||
    page > CONTENT_LIST_LIMITS.page ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > CONTENT_LIST_LIMITS.limit ||
    (search !== undefined && !maxLength(search, CONTENT_LIST_LIMITS.search)) ||
    ownerIds.length > CONTENT_LIST_LIMITS.owners ||
    ownerIds.some((id) => !maxLength(id, CONTENT_LIST_LIMITS.ownerId))
  ) {
    throw new BadRequestException('Invalid website content filters');
  }

  return {
    ...request,
    locale: requireContentLocale(request.locale),
    viStatus: requireStatuses(request.viStatus),
    enStatus: requireStatuses(request.enStatus),
    sortBy: requireOption(
      CONTENT_SORT_FIELDS,
      sortBy ?? 'title',
      'Invalid content sort field',
    ),
    sortOrder: requireOption(
      LIST_SORT_ORDERS,
      sortOrder ?? 'asc',
      'Invalid content sort order',
    ),
  };
}
