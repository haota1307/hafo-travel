import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Put,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import {
  CartChoiceDto,
  CatalogIdDto,
  MergeCartDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CART_SERVICE_NAME,
  type CartServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

@ApiTags('Customer cart')
@Authorization({ secured: true })
@Controller('account/cart')
@UsePipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true }))
export class CartController implements OnModuleInit {
  private cart: CartServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly client: ClientGrpc,
  ) {}

  onModuleInit() {
    this.cart = this.client.getService<CartServiceClient>(CART_SERVICE_NAME);
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  get(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.cart.getCart,
      { customerUserId: actor.userId },
      context,
    );
  }

  @Put('merge')
  merge(
    @UserData() actor: AuthenticatedActor,
    @Body() { items }: MergeCartDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.cart.mergeCart,
      { customerUserId: actor.userId, items },
      { processId },
    );
  }

  @Put()
  save(
    @UserData() actor: AuthenticatedActor,
    @Body() item: CartChoiceDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.cart.saveCartItem,
      { customerUserId: actor.userId, item },
      { processId },
    );
  }

  @Delete(':id')
  remove(
    @UserData() actor: AuthenticatedActor,
    @Param() { id }: CatalogIdDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.cart.removeCartItem,
      { customerUserId: actor.userId, departureId: id },
      { processId },
    );
  }
}
