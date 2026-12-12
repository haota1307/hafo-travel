import type { DepartureRow } from '@booking/departure/repositories/departure.repository';

type DeparturePrices = Pick<
  DepartureRow,
  'priceVnd' | 'childPriceVnd' | 'infantPriceVnd'
>;

export function mapDeparture<T extends DeparturePrices>({
  priceVnd,
  childPriceVnd,
  infantPriceVnd,
  ...departure
}: T) {
  return {
    ...departure,
    priceVnd: Number(priceVnd),
    childPriceVnd: childPriceVnd === null ? undefined : Number(childPriceVnd),
    infantPriceVnd:
      infantPriceVnd === null ? undefined : Number(infantPriceVnd),
  };
}
