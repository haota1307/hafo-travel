import {
  BadRequestException,
  ConflictException,
  HttpException,
  Logger,
  Inject,
  Injectable,
  NotFoundException,
  type OnModuleInit,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { isIn, isUUID } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PAYMENT_TYPES } from '@common/constants/payment.constants';
import type {
  BookingBalance,
  BookingOverviewQuery,
  CreateBookingPaymentRequest,
  CreateCustomerBookingPaymentRequest,
  CustomerBookingIdRequest,
  CustomerBookingPaymentResponse,
  GetCustomerBookingPaymentRequest,
  PaymentBookingsQuery,
  ReissueBookingPaymentRequest,
  UpdateCustomerBookingPaymentRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  PAYMENT_SERVICE_NAME,
  type PaymentServiceClient,
  type RefundInput,
} from '@common/interfaces/grpc/payment/v1/payment';
import {
  requestGrpcReadData,
  requestGrpcData,
  type GrpcCallContext,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { BookingClock } from '@booking/common/booking-clock';
import {
  requireBookingId,
  requireTourLocale,
} from '@booking/common/booking.validation';
import { isBookingExpired } from '@booking/reservation/domain/booking-policy';
import {
  BookingPaymentRepository,
  type BookingPaymentIssue,
} from '@booking/reservation/repositories/booking-payment.repository';

type BookingPaymentIssueOptions = {
  existingCollectionId?: string;
  reissuePaymentId?: string;
  customerUserId?: string;
  switchDepositPaymentId?: string;
};

function customerDepositAmount(totalVnd: number) {
  return Number((BigInt(totalVnd) * 3n + 5n) / 10n);
}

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
    const {
      code,
      name,
      status,
      departureOperationStatus,
      holdExpiresAt,
      totalVnd,
      createdAt,
    } = await this.bookings.get(id);
    const {
      paidVnd,
      retainedVnd = paidVnd,
      pendingVnd,
      depositPaid,
    } = await requestGrpcReadData(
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
      remainingVnd:
        status === 'cancelled' || departureOperationStatus === 'cancelled'
          ? 0
          : Math.max(0, totalVnd - retainedVnd),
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
      context,
      {
        existingCollectionId: previous.collectionId,
        reissuePaymentId: paymentId,
      },
    );
  }

  createRefund(refund: RefundInput, context: GrpcCallContext) {
    const bookingId = requireBookingId(refund.bookingId);

    return this.bookings.createRefund(
      bookingId,
      ({ code, status, totalVnd }) =>
        requestGrpcData(
          this.payments.createRefund,
          {
            refund: { ...refund, bookingId },
            bookingCode: code,
            bookingStatus: status,
            totalVnd,
          },
          { ...context, retryOwned: true },
        ),
      context.processId,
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
        context,
        { existingCollectionId: previous.collectionId },
      );
    }

    return this.issue(request, context);
  }

  async createCustomer(
    request: CreateCustomerBookingPaymentRequest,
    context: GrpcCallContext,
  ): Promise<CustomerBookingPaymentResponse> {
    const bookingId = requireBookingId(request.bookingId);
    const locale = requireTourLocale(request.locale);
    const { customerUserId, idempotencyKey, choice } = request;

    if (
      !customerUserId?.trim() ||
      !isUUID(idempotencyKey, '4') ||
      (choice !== 'deposit' && choice !== 'full')
    ) {
      throw new BadRequestException('Invalid collection');
    }

    let amount: number | undefined;

    if (choice === 'deposit') {
      const { booking } = await this.bookings.getCustomer(
        bookingId,
        customerUserId,
        locale,
      );
      amount = customerDepositAmount(booking.totalVnd);

      if (amount <= 0 || amount >= booking.totalVnd) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }
    }

    const payment = await this.issue(
      {
        bookingId,
        amount,
        paymentType: choice,
        expiresInMinutes: 15,
        actorUserId: customerUserId,
        idempotencyKey,
      },
      context,
      { customerUserId },
    );

    return this.getCustomer(
      { bookingId, customerUserId, locale, paymentId: payment.paymentId },
      context,
    );
  }

  async currentCustomer(
    { id, customerUserId, locale }: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ): Promise<CustomerBookingPaymentResponse> {
    const bookingId = requireBookingId(id);
    const language = requireTourLocale(locale);

    if (!customerUserId?.trim()) {
      throw new BadRequestException('Invalid customer');
    }

    const { booking, pendingCustomerRequest } = await this.bookings.getCustomer(
      bookingId,
      customerUserId,
      language,
    );
    const {
      paidVnd,
      retainedVnd = paidVnd,
      current,
      transferNeedsReview,
    } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      {
        referenceId: bookingId,
        includeCurrent: true,
        includeTransferReview: true,
      },
      context,
    );

    const canPay =
      !pendingCustomerRequest &&
      booking.status !== 'cancelled' &&
      !isBookingExpired(booking, this.clock.now()) &&
      retainedVnd < booking.totalVnd &&
      booking.remainingVnd > 0;

    if (!canPay || !current) {
      return {
        booking,
        payment: undefined,
        canCreate: canPay && (paidVnd === 0 || booking.status === 'confirmed'),
        transferNeedsReview: transferNeedsReview || undefined,
      };
    }

    const result = await this.getCustomer(
      {
        bookingId,
        customerUserId,
        locale: language,
        paymentId: current.paymentId,
      },
      context,
      { transferNeedsReview, retainedVnd },
    );
    const canContinue =
      result.booking.status !== 'cancelled' &&
      result.canReissue !== false &&
      !isBookingExpired(result.booking, this.clock.now());

    return {
      ...result,
      canReissue:
        canContinue &&
        current.createdBy === customerUserId &&
        current.canReissue &&
        !result.payment?.transfer,
      canSwitchToFull:
        canContinue &&
        paidVnd === 0 &&
        result.booking.status === 'pending' &&
        current.createdBy === customerUserId &&
        current.paymentType === 'deposit' &&
        (result.payment?.status === 'PENDING' ||
          result.payment?.status === 'EXPIRED'),
    };
  }

  async updateCustomer(
    request: UpdateCustomerBookingPaymentRequest,
    context: GrpcCallContext,
  ): Promise<CustomerBookingPaymentResponse> {
    const bookingId = requireBookingId(request.bookingId);
    const locale = requireTourLocale(request.locale);
    const { customerUserId, paymentId, idempotencyKey, action } = request;

    if (
      !customerUserId?.trim() ||
      !isUUID(paymentId) ||
      !isUUID(idempotencyKey, '4') ||
      (action !== 'reissue' && action !== 'switch-to-full')
    ) {
      throw new BadRequestException('Invalid payment action');
    }

    const { booking } = await this.bookings.getCustomer(
      bookingId,
      customerUserId,
      locale,
    );
    const previous = await requestGrpcReadData(
      this.payments.getPayment,
      { paymentId, bookingId },
      context,
    );

    if (
      !previous.paymentType ||
      previous.method !== 'transfer' ||
      !previous.bookingCode
    ) {
      throw new NotFoundException('Payment not found');
    }

    const reissue = action === 'reissue';

    if (reissue && previous.createdBy !== customerUserId) {
      throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
    }

    const payment = await this.issue(
      {
        bookingId,
        amount: reissue ? previous.amount : booking.totalVnd,
        paymentType: reissue ? previous.paymentType : 'full',
        expiresInMinutes: 15,
        actorUserId: customerUserId,
        idempotencyKey: reissue
          ? `customer-reissue:${customerUserId}:${idempotencyKey}`
          : idempotencyKey,
      },
      context,
      {
        customerUserId,
        ...(reissue
          ? {
              existingCollectionId: previous.collectionId,
              reissuePaymentId: paymentId,
            }
          : { switchDepositPaymentId: paymentId }),
      },
    );

    return this.getCustomer(
      { bookingId, customerUserId, locale, paymentId: payment.paymentId },
      context,
    );
  }

  async getCustomer(
    request: GetCustomerBookingPaymentRequest,
    context: GrpcCallContext,
    knownBalance?: { transferNeedsReview?: boolean; retainedVnd: number },
  ) {
    const bookingId = requireBookingId(request.bookingId);
    const locale = requireTourLocale(request.locale);
    const { customerUserId, paymentId } = request;

    if (!customerUserId?.trim() || !isUUID(paymentId)) {
      throw new BadRequestException('Invalid payment request');
    }

    const customer = await this.bookings.getCustomer(
      bookingId,
      customerUserId,
      locale,
      paymentId,
    );
    const requestedPayment = await requestGrpcReadData(
      this.payments.getPayment,
      { paymentId, bookingId },
      context,
    );

    if (
      requestedPayment.referenceId !== bookingId ||
      requestedPayment.method !== 'transfer'
    ) {
      throw new NotFoundException('Payment not found');
    }

    const payment = requestedPayment.collectionSettlement ?? requestedPayment;
    const { booking, received, pendingCustomerRequest, cancelledDeparture } =
      requestedPayment.collectionSettlement
        ? await this.bookings.getCustomer(
            bookingId,
            customerUserId,
            locale,
            payment.paymentId,
          )
        : customer;
    let { status } = payment;

    if (
      booking.status === 'cancelled' ||
      ((pendingCustomerRequest || cancelledDeparture) && status === 'PENDING')
    ) {
      status = 'CANCELLED';
    } else if (
      status === 'SUCCEEDED' &&
      (!received || booking.status !== 'confirmed')
    ) {
      status = 'PROCESSING';
    } else if (
      status === 'PENDING' &&
      booking.status === 'pending' &&
      Date.parse(booking.holdExpiresAt) <= this.clock.now().getTime()
    ) {
      status = 'EXPIRED';
    }

    const balance =
      knownBalance ?? (await this.paymentBalance(bookingId, context));
    const transferNeedsReview = balance.transferNeedsReview || undefined;
    const transfer =
      status === 'PENDING' &&
      payment.amount <= booking.remainingVnd &&
      payment.amount <= booking.totalVnd - balance.retainedVnd
        ? payment.bankTransfer
        : undefined;

    return {
      booking,
      payment: {
        id: payment.paymentId,
        code: payment.paymentCode,
        status,
        amountVnd: payment.amount,
        expiresAt: payment.expiresAt,
        transfer: transfer && {
          bankCode: transfer.bankCode,
          accountNumber: transfer.accountNumber,
          accountName: transfer.accountName,
          content: transfer.transferContent,
        },
      },
      qrImageUrl: transfer?.qrCodeUrl,
      transferNeedsReview: transferNeedsReview || undefined,
      canReissue:
        pendingCustomerRequest || cancelledDeparture ? false : undefined,
    };
  }

  private async paymentBalance(
    bookingId: string,
    context: GrpcReadContext,
    timeoutMs?: number,
  ) {
    const {
      transferNeedsReview,
      paidVnd,
      retainedVnd = paidVnd,
    } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      { referenceId: bookingId, includeTransferReview: true },
      context,
      timeoutMs,
    );

    return { transferNeedsReview, retainedVnd };
  }

  async detailTransferNeedsReview(bookingId: string, context: GrpcCallContext) {
    if (!(await this.bookings.hasCollections(bookingId))) {
      return undefined;
    }

    try {
      const balance = await this.paymentBalance(
        bookingId,
        { ...context, maxRetries: 0 },
        750,
      );

      return balance.transferNeedsReview || undefined;
    } catch (error) {
      if (
        error instanceof HttpException &&
        [408, 502, 503, 504].includes(error.getStatus())
      ) {
        return undefined;
      }

      throw error;
    }
  }

  private async issue(
    request: BookingPaymentIssue,
    context: GrpcCallContext,
    {
      existingCollectionId,
      reissuePaymentId,
      customerUserId,
      switchDepositPaymentId,
    }: BookingPaymentIssueOptions = {},
  ) {
    const {
      bookingId,
      actorUserId,
      cash,
      expiresInMinutes,
      paymentType = 'full',
    } = request;

    const outcome = await this.bookings.locked(
      request,
      existingCollectionId,
      async (order, collectionId, amount) => {
        const {
          paidVnd,
          retainedVnd = paidVnd,
          pendingVnd,
          depositPaid,
          original,
          current,
        } = await requestGrpcReadData(
          this.payments.getBookingCollections,
          {
            referenceId: bookingId,
            collectionId,
            includeCurrent: customerUserId !== undefined,
          },
          context,
        );

        const replacing =
          reissuePaymentId || cash?.replacePaymentId || switchDepositPaymentId;

        if (original && !existingCollectionId) {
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

        const canSwitch =
          paidVnd === 0 &&
          order.status === 'pending' &&
          order.createdBy === customerUserId &&
          amount === order.totalVnd;
        const canCreate =
          current === undefined &&
          ((paymentType === 'full' &&
            (paidVnd === 0 || order.status === 'confirmed')) ||
            (paymentType === 'deposit' &&
              paidVnd === 0 &&
              order.status === 'pending' &&
              order.createdBy === customerUserId &&
              amount === customerDepositAmount(order.totalVnd)));

        if (
          order.status === 'cancelled' ||
          isBookingExpired(order, this.clock.now()) ||
          (customerUserId !== undefined &&
            ((switchDepositPaymentId !== undefined && !canSwitch) ||
              (!replacing && !canCreate))) ||
          (!replacing &&
            ((paymentType === 'full' &&
              amount !== order.totalVnd - retainedVnd) ||
              (paymentType === 'supplement' && !depositPaid) ||
              (paymentType === 'deposit' &&
                (depositPaid || pendingVnd > 0 || amount >= order.totalVnd)) ||
              retainedVnd + pendingVnd + amount > order.totalVnd))
        ) {
          throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
        }

        return requestGrpcData(
          this.payments.createPayment,
          {
            referenceId: order.id,
            idempotencyKey: existingCollectionId
              ? request.idempotencyKey
              : `booking:${collectionId}`,
            collectionId,
            amount,
            description: order.code,
            cash,
            expiresInMinutes: cash ? undefined : (expiresInMinutes ?? 15),
            booking: {
              reissuePaymentId,
              switchDepositPaymentId,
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
      customerUserId,
      switchDepositPaymentId,
    );

    if ('error' in outcome) {
      throw outcome.error;
    }

    return outcome;
  }
}
