import { Controller } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';

import {
  CART_SERVICE_METHODS,
  CART_SERVICE_NAME,
  type CartOwner,
  type MergeCartRequest,
  type SaveCartItemRequest,
  type RemoveCartItemRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import { CartService } from '@booking/catalog/services/cart.service';

@Controller()
export class CartController {
  constructor(private readonly cart: CartService) {}

  @GrpcMethod(CART_SERVICE_NAME, CART_SERVICE_METHODS.MERGE_CART)
  mergeCart(request: MergeCartRequest) {
    return this.cart.merge(request);
  }

  @GrpcMethod(CART_SERVICE_NAME, CART_SERVICE_METHODS.GET_CART)
  getCart(request: CartOwner) {
    return this.cart.get(request.customerUserId);
  }

  @GrpcMethod(CART_SERVICE_NAME, CART_SERVICE_METHODS.SAVE_CART_ITEM)
  saveCartItem(request: SaveCartItemRequest) {
    return this.cart.save(request);
  }

  @GrpcMethod(CART_SERVICE_NAME, CART_SERVICE_METHODS.REMOVE_CART_ITEM)
  removeCartItem(request: RemoveCartItemRequest) {
    return this.cart.remove(request);
  }
}
