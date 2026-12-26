import {
  Controller,
  Get,
  Inject,
  type OnModuleInit,
  Param,
  ParseUUIDPipe,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { CatalogLocaleQueryDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import type { RequestContext } from '@common/interfaces/gateway/request-context.interface';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { CustomerPaymentEventsService } from '@bff/booking/services/customer-payment-events.service';

const maxStreamLifetimeMs = 120_000;

@ApiTags('Customer bookings')
@Authorization({ secured: true })
@Controller('account/bookings/:bookingId/payments/:paymentId/events')
export class CustomerPaymentEventsController implements OnModuleInit {
  private bookings: BookingServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE) private readonly client: ClientGrpc,
    private readonly events: CustomerPaymentEventsService,
  ) {}

  onModuleInit() {
    this.bookings =
      this.client.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
  }

  @Get()
  async stream(
    @Param('bookingId', ParseUUIDPipe) bookingId: string,
    @Param('paymentId', ParseUUIDPipe) paymentId: string,
    @Query() { locale }: CatalogLocaleQueryDto,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() context: GrpcReadContext,
    @Req() request: RequestContext,
    @Res() response: Response,
  ) {
    await requestGrpcReadData(
      this.bookings.getCustomerBookingPayment,
      { bookingId, paymentId, locale, customerUserId: actor.userId },
      context,
    );

    const lifetimeMs = Math.min(
      maxStreamLifetimeMs,
      (request.authExpiresAt ?? Infinity) - Date.now(),
    );

    if (lifetimeMs <= 0) {
      throw new UnauthorizedException('Authentication is required');
    }
    if (response.destroyed) {
      return;
    }

    response.set({
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Accel-Buffering': 'no',
    });
    response.flushHeaders();

    const subscription = this.events
      .watch(bookingId.toLowerCase(), lifetimeMs)
      .subscribe({
        next: (event) => {
          if (!response.write(event)) {
            response.end();
          }
        },
        complete: () => response.end(),
      });

    response.once('close', () => subscription.unsubscribe());
  }
}
