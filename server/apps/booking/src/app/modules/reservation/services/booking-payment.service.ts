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
import {
  SagaOrchestrationRepository,
  SagaTransientError,
} from '@common/saga-orchestration';
import type {
  Booking,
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
import type { PaymentSucceededDto } from '@common/interfaces/kafka/payment-events.dto';
import {
  requestGrpcReadData,
  requestGrpcData,
  type GrpcCallContext,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

import { BookingClock } from '@booking/common/booking-clock';
import { BookingSagaConfiguration } from '@booking/config/saga.configuration';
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
  checkout?: boolean;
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
    private readonly sagas: SagaOrchestrationRepository,
    private readonly sagaConfiguration: BookingSagaConfiguration,
  ) {}

  onModuleInit() {
    this.payments =
      this.client.getService<PaymentServiceClient>(PAYMENT_SERVICE_NAME);
  }

  async verifyTransfer(event: PaymentSucceededDto, processId: string) {
    const { paymentId, transactionId, referenceId, collectionId, amount } =
      event;
    const context = { processId, retryOwned: true };
    const { grpcTimeoutMs } = this.sagaConfiguration;

    try {
      const [payment, transfer] = await Promise.all([
        requestGrpcReadData(
          this.payments.getPayment,
          { paymentId, bookingId: referenceId },
          context,
          grpcTimeoutMs,
        ),
        requestGrpcReadData(
          this.payments.getTransaction,
          { transactionId },
          context,
          grpcTimeoutMs,
        ),
      ]);

      if (
        payment.method !== 'transfer' ||
        payment.paymentId !== paymentId ||
        payment.referenceId !== referenceId ||
        payment.collectionId !== collectionId ||
        payment.amount !== amount ||
        transfer.transactionId !== transactionId ||
        transfer.amount !== amount
      ) {
        return 'conflict';
      }
      if (
        payment.status === 'CANCELLED' &&
        transfer.candidatePaymentId === paymentId &&
        transfer.reason === 'CANCELLED' &&
        (transfer.status === 'RECONCILIATION_REQUIRED' ||
          transfer.status === 'RECONCILED')
      ) {
        return 'rejected';
      }
      if (
        payment.status !== 'SUCCEEDED' ||
        transfer.paymentId !== paymentId ||
        transfer.referenceId !== referenceId ||
        !(Date.parse(transfer.occurredAt) <= Date.parse(payment.expiresAt))
      ) {
        return 'conflict';
      }

      if (transfer.reconciliation?.action === 'CONFIRMED') {
        return 'confirmed';
      }

      return transfer.status === 'MATCHED' ? 'matched' : 'conflict';
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404) {
        return 'conflict';
      }

      throw error;
    }
  }

  async rejectTransfer(
    event: PaymentSucceededDto,
    processId: string,
    duringCustomerRequest: boolean,
  ) {
    const { paymentId, transactionId, referenceId } = event;
    const state = await this.verifyTransfer(event, processId).catch(() => {
      throw new SagaTransientError();
    });

    if (state === 'rejected') {
      return;
    }
    if (state !== 'matched') {
      throw new ConflictException('BOOKING_TRANSFER_CHANGED');
    }

    try {
      await requestGrpcData(
        this.payments.reviseBookingCollections,
        {
          referenceId,
          rejectedTransfer: { paymentId, transactionId, duringCustomerRequest },
        },
        { processId, retryOwned: true },
        this.sagaConfiguration.grpcTimeoutMs,
      );
    } catch (error) {
      const outcome = await this.verifyTransfer(event, processId);

      if (outcome === 'rejected') {
        return;
      }
      if (outcome === 'matched') {
        throw new SagaTransientError();
      }

      throw error;
    }

    if ((await this.verifyTransfer(event, processId)) !== 'rejected') {
      throw new ConflictException('BOOKING_TRANSFER_CHANGED');
    }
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
      updatingFare,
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
      updatingFare: updatingFare || undefined,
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

  async getRefund(refundId: string, processId: string) {
    try {
      return await requestGrpcReadData(
        this.payments.getRefund,
        { refundId },
        { processId, retryOwned: true },
        this.sagaConfiguration.grpcTimeoutMs,
      );
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404) {
        return;
      }

      throw error;
    }
  }

  async createRefund(refund: RefundInput, context: GrpcCallContext) {
    const bookingId = requireBookingId(refund.bookingId);
    const { code, status, totalVnd } = await this.bookings.get(bookingId);
    const request = {
      refund: { ...refund, bookingId },
      bookingCode: code,
      bookingStatus: status,
      totalVnd,
    };
    const call = { ...context, retryOwned: true };

    try {
      return await requestGrpcData(
        this.payments.createRefund,
        request,
        call,
        this.sagaConfiguration.grpcTimeoutMs,
      );
    } catch (error) {
      if (
        error instanceof HttpException &&
        error.getStatus() < 500 &&
        error.getStatus() !== 408
      ) {
        throw error;
      }

      const saved = await requestGrpcReadData(
        this.payments.findRefundByOperation,
        request,
        call,
        this.sagaConfiguration.grpcTimeoutMs,
      );

      if (!saved.refund) {
        throw error;
      }

      return saved;
    }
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
      (choice !== 'deposit' && choice !== 'full' && choice !== 'retry')
    ) {
      throw new BadRequestException('Invalid collection');
    }

    const {
      booking,
      checkoutPaymentChoice,
      checkoutRunId,
      paymentBlocked,
      cancelledDeparture,
    } = await this.bookings.getCustomer(bookingId, customerUserId, locale);
    const now = this.clock.now();

    if (
      choice === 'retry' ||
      (checkoutPaymentChoice && booking.status === 'pending')
    ) {
      if (
        !checkoutPaymentChoice ||
        !checkoutRunId ||
        (choice !== 'retry' && choice !== checkoutPaymentChoice) ||
        booking.status !== 'pending' ||
        paymentBlocked ||
        cancelledDeparture ||
        isBookingExpired(booking, now)
      ) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      const run = await this.sagas.find(checkoutRunId);
      const step = run?.steps[0];

      if (!run || run.status === 'reconciling' || run.status === 'failed') {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
      }

      if (
        run.status === 'running' &&
        step?.name === 'createPayment' &&
        step.status === 'pending' &&
        run.dueAt !== null &&
        run.dueAt > now.getTime()
      ) {
        await this.sagas.save({ ...run, dueAt: now.getTime() });
      }

      return this.currentCustomer(
        { id: bookingId, customerUserId, locale },
        context,
      );
    }

    let amount: number | undefined;

    if (choice === 'deposit') {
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

    const {
      booking,
      paymentBlocked,
      unverifiedTransfer,
      departureChangeRunId,
      checkoutRunId,
      checkoutPaymentChoice,
      cancelledDeparture,
    } = await this.bookings.getCustomer(bookingId, customerUserId, language);
    const awaitingCheckout =
      !!checkoutPaymentChoice &&
      booking.status === 'pending' &&
      !paymentBlocked &&
      !cancelledDeparture &&
      !isBookingExpired(booking, this.clock.now());

    if (unverifiedTransfer) {
      return {
        booking,
        payment: undefined,
        canCreate: false,
        transferNeedsReview: true,
      };
    }

    if (
      departureChangeRunId &&
      !cancelledDeparture &&
      booking.status !== 'cancelled'
    ) {
      const run = await this.sagas.find(departureChangeRunId);

      return {
        booking,
        payment: undefined,
        canCreate: false,
        paymentNotice:
          run?.status === 'reconciling' ? 'contactSupport' : 'updatingFare',
      };
    }

    if (awaitingCheckout && checkoutRunId) {
      const run = await this.sagas.find(checkoutRunId);

      if (run?.status === 'reconciling' || run?.status === 'failed') {
        return {
          booking,
          payment: undefined,
          canCreate: false,
          paymentNotice: 'contactSupport',
        };
      }
    }

    const collections = await requestGrpcReadData(
      this.payments.getBookingCollections,
      {
        referenceId: bookingId,
        includeCurrent: true,
        includeTransferReview: true,
      },
      awaitingCheckout ? { ...context, maxRetries: 0 } : context,
      awaitingCheckout ? 750 : undefined,
    ).catch((error: unknown) => {
      if (
        awaitingCheckout &&
        error instanceof HttpException &&
        [408, 502, 503, 504].includes(error.getStatus())
      ) {
        return;
      }

      throw error;
    });

    if (!collections) {
      return {
        booking,
        payment: undefined,
        canCreate: false,
        paymentCreating: !isBookingExpired(booking, this.clock.now()),
      };
    }

    const {
      paidVnd,
      retainedVnd = paidVnd,
      current,
      transferNeedsReview,
    } = collections;
    const canPay =
      !cancelledDeparture &&
      !paymentBlocked &&
      booking.status !== 'cancelled' &&
      !isBookingExpired(booking, this.clock.now()) &&
      retainedVnd < booking.totalVnd &&
      booking.remainingVnd > 0;

    if (!canPay || !current) {
      const paymentCreating =
        canPay && booking.status === 'pending' && !!checkoutPaymentChoice;

      return {
        paymentCreating: paymentCreating || undefined,
        booking,
        payment: undefined,
        canCreate:
          canPay &&
          !paymentCreating &&
          (paidVnd === 0 || booking.status === 'confirmed'),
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
    const { booking, received, paymentBlocked, cancelledDeparture } =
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
      ((paymentBlocked || cancelledDeparture) && status === 'PENDING')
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
    const transferNeedsReview =
      customer.unverifiedTransfer || balance.transferNeedsReview || undefined;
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
      canReissue: paymentBlocked || cancelledDeparture ? false : undefined,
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

  async closeCheckout(referenceId: string, processId?: string) {
    return requestGrpcData(
      this.payments.reviseBookingCollections,
      { referenceId, cancelled: true },
      { processId, retryOwned: true },
      this.sagaConfiguration.grpcTimeoutMs,
    );
  }

  async syncDepartureChange(
    runId: string,
    referenceId: string,
    collectionIds: string[],
    processId?: string,
  ) {
    const limits = await this.bookings.departureChangeLimits(
      referenceId,
      runId,
    );

    if (limits) {
      const context = { processId, retryOwned: true };
      const { grpcTimeoutMs } = this.sagaConfiguration;
      const { departureChangeApplied } = await requestGrpcReadData(
        this.payments.getBookingCollections,
        { referenceId, departureChangeId: runId },
        context,
        grpcTimeoutMs,
      );

      if (!departureChangeApplied) {
        await requestGrpcData(
          this.payments.reviseBookingCollections,
          {
            referenceId,
            totalVnd: limits.totalVnd,
            holdExpiresAt: limits.holdExpiresAt?.toISOString(),
            departureChange: { id: runId, collectionIds },
          },
          context,
          grpcTimeoutMs,
        );
      }
    }

    await this.bookings.finishDepartureChange(referenceId, runId);
  }

  async closeDepartureCollections(
    {
      bookingId,
      departureId,
      processId,
    }: { bookingId: string; departureId: string; processId: string },
    collectionIds: string[],
  ) {
    const request = {
      referenceId: bookingId,
      cancelledDepartureId: departureId,
    };
    const context = { processId, retryOwned: true };
    const { grpcTimeoutMs } = this.sagaConfiguration;
    const { departureCancellationApplied } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      request,
      context,
      grpcTimeoutMs,
    );

    if (departureCancellationApplied) {
      return;
    }

    await requestGrpcData(
      this.payments.reviseBookingCollections,
      { ...request, cancelled: true, cancelledCollections: { collectionIds } },
      context,
      grpcTimeoutMs,
    );
  }

  async verifyCheckout(bookingId: string, context: GrpcCallContext) {
    const collectionId = await this.bookings.checkoutCollection(bookingId);

    if (!collectionId) {
      return;
    }

    const { original } = await requestGrpcReadData(
      this.payments.getBookingCollections,
      { referenceId: bookingId, collectionId },
      context,
      this.sagaConfiguration.grpcTimeoutMs,
    );

    if (
      original?.referenceId === bookingId &&
      original.collectionId === collectionId
    ) {
      return original.paymentCode;
    }

    return;
  }

  async issueCheckout(
    bookingId: string,
    choice: string,
    context: GrpcCallContext,
  ) {
    const order = await this.bookings.get(bookingId);

    if (
      order.status !== 'pending' ||
      isBookingExpired(order, this.clock.now())
    ) {
      return;
    }

    const payment = await this.issue(
      {
        bookingId,
        actorUserId: order.createdBy,
        amount:
          choice === 'deposit'
            ? customerDepositAmount(order.totalVnd)
            : order.totalVnd,
        paymentType: choice,
        idempotencyKey: bookingId,
        expiresInMinutes: 15,
      },
      context,
      { customerUserId: order.createdBy, checkout: true },
    );

    return payment.paymentCode;
  }

  private async issue(
    request: BookingPaymentIssue,
    context: GrpcCallContext,
    {
      checkout,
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

    const timeoutMs = checkout
      ? this.sagaConfiguration.grpcTimeoutMs
      : undefined;
    const collect = async (
      preparedOrder: Booking,
      collectionId: string,
      amount: number,
    ) => {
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
        timeoutMs,
      ).catch((error: unknown) => {
        if (
          checkout &&
          error instanceof HttpException &&
          [408, 502, 503, 504].includes(error.getStatus())
        ) {
          throw new SagaTransientError();
        }

        throw error;
      });

      const replacing =
        reissuePaymentId || cash?.replacePaymentId || switchDepositPaymentId;

      if (original && !existingCollectionId) {
        return original;
      }

      const order = cash ? preparedOrder : await this.bookings.get(bookingId);

      if (
        (checkout && order.status !== 'pending') ||
        order.status !== preparedOrder.status ||
        order.departureId !== preparedOrder.departureId ||
        order.departureOperationStatus === 'cancelled' ||
        (customerUserId && order.customerRequest?.status === 'pending') ||
        order.totalVnd !== preparedOrder.totalVnd ||
        order.holdExpiresAt !== preparedOrder.holdExpiresAt
      ) {
        throw new ConflictException('BOOKING_PAYMENT_UNAVAILABLE');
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
        timeoutMs,
      ).catch((error: unknown) => {
        if (
          error instanceof HttpException &&
          [400, 409].includes(error.getStatus())
        ) {
          throw error;
        }

        return { error };
      });
    };

    const outcome = cash
      ? await this.bookings.locked(request, existingCollectionId, collect)
      : await this.bookings
          .prepareQr(
            request,
            existingCollectionId,
            customerUserId,
            switchDepositPaymentId,
          )
          .then(({ order, collectionId, amount }) =>
            collect(order, collectionId, amount),
          );

    if ('error' in outcome) {
      throw outcome.error;
    }

    return outcome;
  }
}
