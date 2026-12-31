import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import type {
  MergeCartRequest,
  SaveCartItemRequest,
  RemoveCartItemRequest,
  CartConfirmation,
} from '@common/interfaces/grpc/booking/v1/booking';
import { CartRepository } from '@booking/catalog/repositories/cart.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';

@Injectable()
export class CartService {
  constructor(
    private readonly carts: CartRepository,
    private readonly catalog: CatalogService,
  ) {}

  async get(customerUserId: string) {
    return { items: await this.carts.list(customerUserId) };
  }

  async merge({ customerUserId, items }: MergeCartRequest) {
    const results: CartConfirmation[] = [];
    const account = await this.carts.list(customerUserId);

    for (const item of items) {
      const existing = account.find(
        (row) => row.departureId === item.departureId,
      );

      if (existing) {
        results.push({ status: 'duplicate', quote: existing });
        continue;
      }

      try {
        results.push(await this.save({ customerUserId, item }, true));
      } catch (error) {
        if (!(error instanceof NotFoundException)) {
          throw error;
        }

        results.push({ status: 'unavailable' });
      }
    }

    return { results };
  }

  async save(
    { customerUserId, item }: SaveCartItemRequest,
    merge = false,
  ): Promise<CartConfirmation> {
    if (!item || !customerUserId) {
      throw new BadRequestException();
    }

    const quote = await this.catalog.quotePublicDeparture(item);

    if (quote.issue || quote.totalVnd === undefined) {
      return { status: 'unavailable', quote };
    }
    if (
      quote.departureDate !== item.departureDate ||
      quote.priceVnd !== item.priceVnd ||
      (quote.childCount > 0 && quote.childPriceVnd !== item.childPriceVnd) ||
      (quote.infantCount > 0 && quote.infantPriceVnd !== item.infantPriceVnd) ||
      quote.totalVnd !== item.totalVnd
    ) {
      return { status: 'changed', quote };
    }

    const saved = await this.carts.save(customerUserId, quote, merge);

    if (!saved) {
      const existing = (await this.carts.list(customerUserId)).find(
        (row) => row.departureId === item.departureId,
      );

      return {
        status: existing ? 'duplicate' : 'unavailable',
        quote: existing,
      };
    }

    return { status: 'saved', quote };
  }

  async remove({ customerUserId, departureId }: RemoveCartItemRequest) {
    if (!(await this.carts.remove(customerUserId, departureId))) {
      throw new NotFoundException('Cart item not found');
    }

    return this.get(customerUserId);
  }
}
