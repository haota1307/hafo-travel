import { isUUID } from 'class-validator';
import {
  TOUR_SLUG_PATTERN,
  TOUR_PAGE_LIMITS,
} from '@common/constants/tour.constants';
import type { AssistantReply } from '@common/interfaces/grpc/ai-agent/v1/ai-agent';
import { redact, safeJson } from '@ai-agent/agent/domain/contact-redaction';

export const tripFields = [
  'q',
  'durationDays',
  'departureFrom',
  'departureTo',
  'maxPrice',
  'maxTotal',
  'adultCount',
  'childCount',
  'infantCount',
  'sort',
  'preference',
] as const;

type Choice = { slug: string; departureId?: string };

export type TripState = {
  needs: Partial<Record<(typeof tripFields)[number], string | number>>;
  choices: Choice[];
  notes: string;
  recentTurns: number;
};

function validChoice(value: unknown): value is Choice {
  if (
    !value ||
    typeof value !== 'object' ||
    !('slug' in value) ||
    typeof value.slug !== 'string'
  ) {
    return false;
  }

  return (
    value.slug.length <= TOUR_PAGE_LIMITS.slug &&
    TOUR_SLUG_PATTERN.test(value.slug) &&
    (!('departureId' in value) || isUUID(value.departureId, '4'))
  );
}

export function tripState(summary = ''): TripState {
  const state: TripState = {
    needs: {},
    choices: [],
    notes: '',
    recentTurns: 4,
  };

  if (!summary.startsWith('{')) {
    state.notes = redact(summary).slice(0, 1000);

    return state;
  }

  try {
    const stored = JSON.parse(summary);

    if (stored?.version !== 1) {
      return state;
    }

    if (
      Array.isArray(stored.choices) &&
      stored.choices.length <= 3 &&
      stored.choices.every(validChoice)
    ) {
      state.choices = (stored.choices as Choice[]).map(
        ({ slug, departureId }) => ({ slug, departureId }),
      );
    }
    if (typeof stored.notes === 'string') {
      state.notes = redact(stored.notes).slice(0, 1000);
    }
    if (
      Number.isInteger(stored.recentTurns) &&
      stored.recentTurns >= 1 &&
      stored.recentTurns <= 4
    ) {
      state.recentTurns = stored.recentTurns;
    }

    if (stored.needs && typeof stored.needs === 'object') {
      for (const field of tripFields) {
        const value: unknown = stored.needs[field];

        if (
          ['q', 'preference', 'departureFrom', 'departureTo', 'sort'].includes(
            field,
          )
        ) {
          if (typeof value === 'string' && value.length <= 256) {
            state.needs[field] = redact(value);
          }
        } else if (
          typeof value === 'number' &&
          Number.isSafeInteger(value) &&
          value >= 0
        ) {
          state.needs[field] = value;
        }
      }
    }
  } catch {
    return state;
  }

  return state;
}

export function updateTrip(state: TripState, args: Record<string, unknown>) {
  if (args.newTrip === true) {
    state.needs = {};
    state.choices = [];
    state.notes = '';
    state.recentTurns = 0;
  }

  if (Array.isArray(args.clear)) {
    for (const field of tripFields) {
      if (args.clear.includes(field)) {
        delete state.needs[field];
      }
    }
  }

  if (args.q && args.q !== state.needs.q) {
    state.choices = [];
  }
  if (args.maxTotal != null) {
    delete state.needs.maxPrice;
  } else if (args.maxPrice != null) {
    delete state.needs.maxTotal;
  }

  for (const field of tripFields) {
    const value = args[field];

    if (
      (typeof value === 'string' && value.length <= 256) ||
      (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0)
    ) {
      state.needs[field] = typeof value === 'string' ? redact(value) : value;
    }
  }
}

export function summarize(
  state: TripState,
  message: string,
  reply: AssistantReply,
) {
  const cards = [...reply.tours, ...reply.quotes];

  const followUp =
    reply.quotes.length === 1 &&
    state.choices.length > 1 &&
    state.choices.some(
      (choice) =>
        choice.slug === reply.quotes[0].slug &&
        (!choice.departureId ||
          choice.departureId === reply.quotes[0].departureId),
    );

  if (cards.length && !followUp) {
    state.choices = cards
      .slice(0, 3)
      .map(({ slug, departureId }) => ({ slug, departureId }));
  }

  const notes = [
    ...new Set([
      ...state.notes.split('\n'),
      redact(message).replace(/\s+/gu, ' ').slice(0, 160),
    ]),
  ].filter(Boolean);
  state.notes =
    notes.join('\n').length <= 1000
      ? notes.join('\n')
      : notes[0].slice(0, 160) + '\n' + notes.slice(1).join('\n').slice(-839);
  state.recentTurns = Math.min(4, state.recentTurns + 1);
  const result = safeJson({ version: 1, ...state });

  if (result.length <= 4096) {
    return result;
  }

  const compact = safeJson({ version: 1, ...state, notes: '' });

  return compact.length <= 4096
    ? compact
    : safeJson({ version: 1, choices: state.choices });
}
