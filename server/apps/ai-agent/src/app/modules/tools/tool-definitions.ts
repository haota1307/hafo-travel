import { isDateString } from 'class-validator';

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
      properties,
      required: Object.keys(properties),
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

export const tools = [
  define(
    'suggest_preference',
    'Account only. Propose a lasting travel interest explicitly stated by the customer. Copy a short exact phrase from the current user message. Never include dates, prices or party details.',
    { text: { type: 'string' } },
  ),
  define(
    'compare_group',
    'Find trips within a confirmed total group budget in VND using all passenger groups. Use null for unknowns.',
    {
      q: optionalText,
      durationDays: optionalNumber,
      departureFrom: optionalText,
      departureTo: optionalText,
      maxTotal: optionalNumber,
      ...passengers,
    },
  ),
  define(
    'quote_departure',
    'Check live seats and exact price. useSelection=true for selected trip. Use null for unknowns. ages is entire group ages on departure, or null when using counts. Ask for missing groups and distinguish same-day departures by code.',
    {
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
    'Read current published tour and website facts. Set slug when a specific tour is selected.',
    { query: { type: 'string' }, slug: optionalText },
  ),
  define(
    'search_tours',
    'Find public tours. Use destination as q, ISO dates, null for unspecified filters. maxPrice is VND per adult only after clarification.',
    {
      q: optionalText,
      durationDays: optionalNumber,
      departureFrom: optionalText,
      departureTo: optionalText,
      maxPrice: optionalNumber,
    },
  ),
];

export function parseArguments(name: string, value: string) {
  const definition = tools.find((tool) => tool.name === name);
  const args: unknown = JSON.parse(value);

  if (
    !definition ||
    !args ||
    typeof args !== 'object' ||
    Array.isArray(args) ||
    Object.keys(args).some(
      (key) => !Object.hasOwn(definition.parameters.properties, key),
    )
  ) {
    throw new Error('Invalid tool request');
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
    throw new Error('Invalid quantity');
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
    throw new Error('Invalid date');
  }

  return value;
}

export function passengerCounts(
  args: Record<string, unknown>,
  selected?: { adultCount?: number; childCount?: number; infantCount?: number },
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
