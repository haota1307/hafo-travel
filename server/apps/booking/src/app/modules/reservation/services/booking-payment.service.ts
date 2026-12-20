import {
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
  Inject,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isIn } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PAYMENT_TYPES } from '@common/constants/payment.constants';
import type {
  BookingBalance,
  BookingOverviewQuery,
  CreateBookingPaymentRequest,
  PaymentBookingsQuery,
  ReissueBookingPaymentRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  requestGrpcReadData,
  requestGrpcData,
  type GrpcCallContext,
} from '@common/utils/rpc.util';

import { BookingClock } from '@booking/common/booking-clock';
import {
  requireBookingId,
  requireTourLocale,
} from '@booking/common/booking.validation';
import { isBookingExpired } from '@booking/reservation/domain/booking-policy';
import { BookingPaymentRepository } from '@booking/reservation/repositories/booking-payment.repository';

@Injectable()
export class BookingPaymentService implements OnModuleInit {
  private readonly logger = new Logger(BookingPaymentService.name);
  private payments: PaymentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.PAYMENT_SERVICE) private readonly client: ClientGrpc,
    private readonly bookings: BookingPaymentRepository,
    private readonly clock: BookingClock,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  async tourRevenue(query: BookingOverviewQuery, context: GrpcCallContext) {
    const locale = requireTourLocale(query.locale);
    const { totals } = await requestGrpcReadData(
      this.payments.getBookingReceiptTotals,
      { from: query.from, to: query.to },
      context,
    );

    return {
      tours: totals.length
        ? await this.bookings.tourRevenue(locale, totals)
        : [],
    };
  }

  options({ search }: PaymentBookingsQuery) {
    return this.bookings.options(search?.trim() ?? '', this.clock.now());
  }

  async balance(
    bookingId: string,
    context: GrpcCallContext,
  ): Promise<BookingBalance> {
    const id = requireBookingId(bookingId);
    const { code, name, status, holdExpiresAt, totalVnd, createdAt } =
      await this.bookings.get(id);
    const { paidVnd, pendingVnd, depositPaid } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      { referenceId: id },
      context,
    );

    return {
      id,
      code,
      name,
      status,
      holdExpiresAt,
      createdAt,
      totalVnd,
      paidVnd,
      pendingVnd,
      depositPaid,
      remainingVnd: Math.max(0, totalVnd - paidVnd),
    };
  }

  async checkCancellation(
    id: string,
    expectedPaidVnd: number | undefined,
    context: GrpcCallContext,
  ) {
    const { paidVnd } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      { referenceId: id },
      context,
    );

    if (paidVnd !== (expectedPaidVnd ?? 0)) {
      throw new ConflictException('BOOKING_BALANCE_CHANGED');
    }
  }

  async syncRevisions(context: GrpcCallContext, id?: string) {
    const pending = await this.bookings.pendingRevisions(id);

    for (const { bookingId } of pending) {
      if (
        context.signal?.aborted ||
        (context.deadline !== undefined &&
          Date.now() >= Number(context.deadline))
      ) {
        return;
      }

      try {
        await this.bookings.deliverRevisions(
          bookingId,
          async ({ request, processId }) => {
            await requestGrpcData(
              this.payments.reviseBookingCollections,
              request,
              { ...context, processId },
            );
          },
        );
      } catch {
        this.logger.warn(
          `Will retry payment revision for booking ${bookingId}`,
        );
      }
    }
  }

  async reissue(
    request: ReissueBookingPaymentRequest,
    context: GrpcCallContext,
  ) {
    const { paymentId, actorUserId, idempotencyKey, expiresInMinutes } =
      request;
    const previous = await requestGrpcReadData(
      this.payments.getPayment,
      { paymentId },
      context,
    );

    if (
      !actorUserId ||
      !idempotencyKey ||
      !previous.bookingCode ||
      !previous.paymentType ||
      previous.method !== 'transfer'
    ) {
      throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
    }

    return this.issue(
      {
        bookingId: previous.referenceId,
        amount: previous.amount,
        paymentType: previous.paymentType,
        expiresInMinutes,
        actorUserId,
        idempotencyKey: `reissue:${actorUserId}:${idempotencyKey}`,
      },
      previous.collectionId,
      context,
      paymentId,
    );
  }

  async create(input: CreateBookingPaymentRequest, context: GrpcCallContext) {
    const request = { ...input, bookingId: requireBookingId(input.bookingId) };
    const { actorUserId, amount, paymentType = 'full' } = request;

    if (
      !Number.isSafeInteger(amount) ||
      amount <= 0 ||
      !isIn(paymentType, PAYMENT_TYPES) ||
      !actorUserId ||
      !request.idempotencyKey
    ) {
      throw new BadRequestException('Invalid collection');
    }

    const replacePaymentId = request.cash?.replacePaymentId;

    if (replacePaymentId) {
      const previous = await requestGrpcReadData(
        this.payments.getPayment,
        { paymentId: replacePaymentId },
        context,
      );

      if (
        previous.referenceId !== request.bookingId ||
        previous.method !== 'transfer' ||
        previous.paymentType !== paymentType ||
        previous.amount !== amount ||
        !previous.bookingCode
      ) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      return this.issue(
        {
          ...request,
          idempotencyKey: `cash:${actorUserId}:${request.idempotencyKey}`,
        },
        previous.collectionId,
        context,
      );
    }

    return this.issue(request, undefined, context);
  }

  private async issue(
    request: CreateBookingPaymentRequest,
    existingId: string | undefined,
    context: GrpcCallContext,
    reissuePaymentId?: string,
  ) {
    const {
      bookingId,
      actorUserId,
      amount,
      cash,
      expiresInMinutes,
      paymentType = 'full',
    } = request;

    const outcome = await this.bookings.locked(
      request,
      existingId,
      async (order, collectionId) => {
        const { paidVnd, pendingVnd, depositPaid, original } =
          await requestGrpcReadData(
            this.payments.getBookingCollections,
            { referenceId: bookingId, collectionId },
            context,
          );

        const replacing = reissuePaymentId || cash?.replacePaymentId;

        if (original && !replacing) {
          return original;
        }

        if (cash) {
          const occurredAt = Date.parse(cash.occurredAt);

          if (
            !Number.isFinite(occurredAt) ||
            occurredAt < Date.parse(order.createdAt) ||
            occurredAt > this.clock.now().getTime()
          ) {
            throw new BadRequestException('Invalid receipt time');
          }
        }

        if (
          order.status === 'cancelled' ||
          isBookingExpired(order, this.clock.now()) ||
          (!replacing &&
            ((paymentType === 'full' && amount !== order.totalVnd - paidVnd) ||
              (paymentType === 'supplement' && !depositPaid) ||
              (paymentType === 'deposit' &&
                (depositPaid || pendingVnd > 0 || amount >= order.totalVnd)) ||
              paidVnd + pendingVnd + amount > order.totalVnd))
        ) {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }

        return requestGrpcData(
          this.payments.createPayment,
          {
            referenceId: order.id,
            idempotencyKey: existingId
              ? request.idempotencyKey
              : `booking:${collectionId}`,
            collectionId,
            amount,
            description: order.code,
            cash,
            expiresInMinutes: cash ? undefined : (expiresInMinutes ?? 15),
            booking: {
              reissuePaymentId,
              bookingCode: order.code,
              customerName: order.name,
              customerEmail: order.email,
              customerPhone: order.phoneNumber,
              totalVnd: order.totalVnd,
              createdBy: actorUserId,
              paymentType,
              holdExpiresAt:
                order.status === 'pending' ? order.holdExpiresAt : undefined,
            },
          },
          context,
        ).catch((error: unknown) => {
          if (
            error instanceof HttpException &&
            [400, 409].includes(error.getStatus())
          ) {
            throw error;
          }

          return { error };
        });
      },
    );

    if ('error' in outcome) {
      throw outcome.error;
    }

    return outcome;
  }
}
