import { tripFields } from '@ai-agent/agent/domain/trip-state';
import { isDateString } from 'class-validator';

export class InvalidArguments extends Error {}

function define(
  name: string,
  description: string,
  properties: Record<string, object>,
) {
  return {
    type: 'function',
    name,
    description,
    strict: true,
    parameters: {
      type: 'object',
      properties: { ...properties, finalLookup: { type: 'boolean' } },
      required: [...Object.keys(properties), 'finalLookup'],
      additionalProperties: false,
    },
  };
}

const optionalText = { type: ['string', 'null'] };
const optionalNumber = { type: ['integer', 'null'] };

const passengers = {
  adultCount: optionalNumber,
  childCount: optionalNumber,
  infantCount: optionalNumber,
};

const activities = { type: 'array', items: { type: 'string' }, maxItems: 6 };

const criteria = {
  interests: activities,
  avoid: activities,
  newTrip: { type: 'boolean' },
  clear: { type: 'array', items: { type: 'string', enum: tripFields } },
  preference: optionalText,
  q: optionalText,
  durationDays: optionalNumber,
  sort: { type: ['string', 'null'], enum: ['soonest', 'price-asc', null] },
  departureFrom: optionalText,
  departureTo: optionalText,
  ...passengers,
};

export const tools = [
  define(
    'suggest_preference',
    'Account only. Propose a lasting travel interest explicitly stated by the customer. Copy a short exact phrase from the current user message. Never include dates, prices or party details.',
    { text: { type: 'string' } },
  ),
  define(
    'compare_tours',
    'Compare 2 or 3 specific numbered cards from the last list in requested order. The UI displays a table. Recommend one based on verified differences, no markdown table.',
    {
      positions: {
        type: 'array',
        items: { type: 'integer', minimum: 1, maximum: 3 },
        minItems: 2,
        maxItems: 3,
      },
      ...passengers,
    },
  ),
  define(
    'compare_group',
    'Compare live quotes within confirmed maxTotal VND for the entire party.',
    {
      ...criteria,
      maxTotal: optionalNumber,
    },
  ),
  define(
    'quote_departure',
    'Quote directly by destination q and ISO date without searching first. Use known slug, position or useSelection for an existing choice. Supply all three counts (zero for absent categories). When ages are specified, send adultCount plus ages of remaining travelers only, not counted adults. Otherwise ages=null.',
    {
      q: optionalText,
      position: optionalNumber,
      slug: optionalText,
      date: optionalText,
      departureId: optionalText,
      useSelection: { type: 'boolean' },
      ages: { type: ['array', 'null'], items: { type: 'integer' } },
      ...passengers,
    },
  ),
  define(
    'retrieve_knowledge',
    'Read published facts, pickup, duration and itinerary. Use q for the destination or exact card title, slug only when known. Leave q and slug null for general policies.',
    {
      query: { type: 'string' },
      q: optionalText,
      slug: optionalText,
      position: optionalNumber,
    },
  ),
  define(
    'search_tours',
    'Search by destination q, ISO dates and confirmed adult maxPrice (VND). Set clarifyOnly to update needs without searching.',
    {
      ...criteria,
      maxPrice: optionalNumber,
      clarifyOnly: { type: 'boolean' },
    },
  ),
];

export function parseArguments(name: string, value: string) {
  const definition = tools.find((tool) => tool.name === name);
  let args: unknown;

  try {
    args = JSON.parse(value);
  } catch {
    throw new InvalidArguments('Invalid JSON');
  }

  if (
    !definition ||
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    Object.keys(args).some(
      (key) => !Object.hasOwn(definition.parameters.properties, key),
    )
  ) {
    throw new InvalidArguments('Invalid tool request');
  }

  return args as Record<string, unknown>;
}

export function optionalInteger(value: unknown, min = 0, max = 0xffffffff) {
  if (value == null) {
    return undefined;
  }
  if (
    typeof value !== 'number' ||
    !Number.isSafeInteger(value) ||
    value < min ||
    value > max
  ) {
    throw new InvalidArguments('Invalid quantity');
  }

  return value;
}

export function optionalDate(value: unknown) {
  if (value == null) {
    return undefined;
  }
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !isDateString(value, { strict: true })
  ) {
    throw new InvalidArguments('Invalid date');
  }

  return value;
}

export function passengerCounts(
  args: Record<string, unknown>,
  selected?: {
    adultCount?: unknown;
    childCount?: unknown;
    infantCount?: unknown;
  },
) {
  const adultCount = optionalInteger(
    args.adultCount ?? selected?.adultCount,
    0,
    2147483647,
  );
  const childCount = optionalInteger(
    args.childCount ?? selected?.childCount,
    0,
    2147483647,
  );
  const infantCount = optionalInteger(
    args.infantCount ?? selected?.infantCount,
    0,
    2147483647,
  );

  if (adultCount == null || childCount == null || infantCount == null) {
    return undefined;
  }

  return { adultCount, childCount, infantCount };
}
