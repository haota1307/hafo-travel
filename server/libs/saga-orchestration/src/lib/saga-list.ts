import type { SagaInstance } from '@common/schemas/saga.schema';

export const interventionStatuses = ['compensation_failed', 'reconciling'];

export type SagaListStatus =
  'processing' | 'waiting' | 'intervention' | 'completed';

export interface SagaListQuery {
  page: number;
  pageSize: number;
  search?: string;
  statuses?: readonly SagaListStatus[];
  names?: readonly string[];
  from?: number;
  to?: number;
}

export interface SagaRunPage {
  items: (Pick<
    SagaInstance,
    'id' | 'name' | 'references' | 'startedAt' | 'updatedAt' | 'steps'
  > & { category: SagaListStatus })[];
  counts: { category: SagaListStatus; count: number }[];
}

export function mapSagaPage({ items, counts }: SagaRunPage) {
  const statistics = {
    processing: 0,
    waiting: 0,
    intervention: 0,
    completed: 0,
  };
  let total = 0;

  for (const { category, count } of counts) {
    statistics[category] = count;
    total += count;
  }

  return {
    statistics,
    total,
    items: items.map(
      ({ id, name, references, startedAt, updatedAt, steps, category }) => {
        const compensation = steps.findLast(
          ({ compensation }) =>
            compensation && compensation.status !== 'succeeded',
        );
        const step =
          compensation ??
          steps.find(
            ({ status }) => status !== 'succeeded' && status !== 'skipped',
          ) ??
          steps.findLast(({ status }) => status !== 'skipped');

        return {
          id,
          name,
          references: references ?? [],
          startedAt,
          updatedAt,
          status: category,
          step: step?.name ?? '',
          attempts: (compensation?.compensation ?? step)?.attempts ?? 0,
        };
      },
    ),
  };
}
