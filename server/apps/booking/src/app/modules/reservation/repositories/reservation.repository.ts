import { BookingCheckoutSaga } from '@booking/reservation/sagas/booking-checkout.saga';
import { BookingDepartureChangeSaga } from '@booking/reservation/sagas/booking-departure-change.saga';
import { syncRefundWork } from '@booking/reservation/repositories/booking-notification';
import { enqueueNotification } from '@common/notification-delivery/postgres';
import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { notifyBookingOwner } from '@booking/reservation/repositories/booking-notification';
import { SagaOrchestrationService } from '@common/saga-orchestration';
import type { GrpcCallContext } from '@common/utils/rpc.util';

import type { DepartureOperationStatus } from '@common/constants/departure-operation.constants';
import type {
  Booking,
  BookingPassenger,
  UpdateBookingContactRequest,
  AdjustBookingPriceRequest,
  CreateBookingRequest,
  CreateCustomerBookingRequest,
  CustomerBookingCreation,
  CustomerBookingIdRequest,
  CustomerTourReview,
  TourReviewReply,
  DeleteTourReviewResponse,
  SubmitTourReviewRequest,
  ConfirmBookingRequest,
  CancelBookingRequest,
  CancelCustomerBookingRequest,
  ExtendBookingHoldRequest,
  UpdateBookingPassengersRequest,
  UpdateBookingCountsRequest,
  ChangeBookingDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import {
  recordBookingAudit,
  staffBookingAudit,
  type BookingAuditContext,
} from '@booking/common/booking-audit';
import { BookingClock } from '@booking/common/booking-clock';
import {
  invalidateDepartureAttendance,
  readBookingAttendance,
} from '@booking/departure-operations/repositories/departure-attendance-state';
import { buildDepartureManifestRows } from '@booking/departure-operations/repositories/departure-manifest.repository';
import {
  prepareDeparturePassengerMutation,
  recordDeparturePassengerMutation,
} from '@booking/departure-operations/repositories/departure-passenger-mutation';
import { getProcessId } from '@common/utils/string.util';
import { runIdempotentCreate } from '@booking/idempotency/create-idempotency';
import { createBookingData } from '@booking/reservation/domain/booking-creation';
import {
  bookingHoldEmail,
  freeBookingEmail,
} from '@booking/reservation/domain/booking-email';
import { validateBookingPassengers } from '@booking/reservation/domain/booking-passengers';
import {
  bookingHoldCutoff,
  bookingDate,
  bookingTotal,
  canCustomerEditDetails,
  canCustomerEditPassengers,
  defaultBookingHold,
  requireBookingHold,
  isBookingEditable,
  isBookingExpired,
} from '@booking/reservation/domain/booking-policy';
import {
  cancelBooking,
  cancelCustomerBooking,
} from '@booking/reservation/repositories/booking-cancellation';
import { changeBookingDeparture } from '@booking/reservation/repositories/booking-change-departure';
import { confirmBooking } from '@booking/reservation/repositories/booking-confirmation';
import { updateBookingCounts } from '@booking/reservation/repositories/booking-counts';
import { enqueueBookingEmail } from '@booking/reservation/repositories/booking-email-outbox.repository';
import { BookingExpiryRepository } from '@booking/reservation/repositories/booking-expiry.repository';
import { enqueuePaymentRevision } from '@booking/reservation/repositories/booking-payment.repository';
import {
  recordHistory,
  recordEdit,
} from '@booking/reservation/repositories/booking-history.repository';
import {
  departureSelect,
  getBooking,
  getBookingWithDepartureOperation,
  mapDeparture,
  type DepartureRow,
} from '@booking/reservation/repositories/booking-query';

type StoredBookingPassenger = BookingPassenger & {
  customerNote?: string;
};

type TourReviewInput = Omit<SubmitTourReviewRequest, 'mediaIds'> &
  Pick<CustomerTourReview, 'images'>;

@Injectable()
export class ReservationRepository {
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: BookingClock,
    private readonly expiry: BookingExpiryRepository,
    readonly sagas: SagaOrchestrationService,
    private readonly checkout: BookingCheckoutSaga,
    private readonly departureChange: BookingDepartureChangeSaga,
  ) {}

  async updateContact(
    request: Omit<UpdateBookingContactRequest, 'note'> & {
      note?: string;
      customerUserId?: string;
    },
    context: GrpcCallContext,
  ) {
    const customer = !!request.customerUserId;

    return this.withLockedBooking(
      request,
      context,
      'BOOKING_CONTACT_UNAVAILABLE',
      async (manager, current, now) => {
        if (
          !(customer
            ? canCustomerEditDetails(current, now)
            : isBookingEditable(current, now))
        ) {
          return undefined;
        }

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [
            request.id,
            JSON.stringify({
              name: request.name,
              email: request.email ?? null,
              phoneNumber: request.phoneNumber ?? null,
              note: request.note,
            }),
          ],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          customer ? 'customer_contact_updated' : 'contact_updated',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordEdit(
          manager,
          'booking.contact',
          request.actorUserId,
          now,
          current,
          updated,
          context.processId,
          customer,
        );

        return updated;
      },
    );
  }

  create(request: CreateBookingRequest, processId?: string) {
    return this.dataSource.transaction((manager) =>
      runIdempotentCreate(
        manager,
        {
          operation: 'booking.create',
          actorId: request.actorUserId,
          key: request.idempotencyKey,
        },
        request,
        (transaction) => this.write(transaction, request, processId),
      ),
    );
  }

  async createCustomerBooking(
    request: CreateCustomerBookingRequest,
    processId = getProcessId(),
  ) {
    let replayed = false;
    const result = await this.dataSource.transaction((manager) =>
      runIdempotentCreate<CustomerBookingCreation>(
        manager,
        {
          operation: 'booking.createCustomer',
          actorId: request.customerUserId,
          key: request.idempotencyKey,
        },
        request,
        async (transaction) => {
          const { departureId, locale, customerUserId } = request;
          const { departure, now } = await this.lockDeparture(
            transaction,
            departureId,
            locale,
            true,
          );
          const [existing] = await transaction.query<
            { id: string; status: string }[]
          >(
            `SELECT id, status FROM bookings
             WHERE departure_id = $1 AND data->>'customerUserId' = $2
               AND ((status = 'pending' AND hold_expires_at > $3) OR (status = 'confirmed' AND NOT $4))
             ORDER BY (status = 'pending') DESC, created_at DESC, id LIMIT 1`,
            [
              departureId,
              customerUserId,
              now,
              request.allowAdditionalBooking ?? false,
            ],
          );

          if (existing) {
            const booking = await getBooking(transaction, existing.id, locale);

            return {
              outcome:
                existing.status === 'pending'
                  ? 'reopened'
                  : 'already_confirmed',
              booking: this.customerBookingSummary(booking),
            };
          }

          if (
            !departure ||
            departure.tourDeleted ||
            departure.status !== 'open' ||
            departure.departureDate <= bookingDate(now)
          ) {
            throw new BadRequestException('BOOKING_DEPARTURE_UNAVAILABLE');
          }

          const { adultCount, childCount, infantCount } = request;
          const {
            priceVnd: adultPriceVnd,
            childPriceVnd,
            infantPriceVnd,
          } = departure;
          const pricesAvailable =
            (childCount === 0 || childPriceVnd !== undefined) &&
            (infantCount === 0 || infantPriceVnd !== undefined);
          const quote = {
            adultPriceVnd,
            childPriceVnd,
            infantPriceVnd,
            remainingSeats: Math.max(0, departure.remainingSeats),
            totalVnd: pricesAvailable
              ? bookingTotal({
                  adultCount,
                  childCount,
                  infantCount,
                  adultPriceVnd,
                  childPriceVnd,
                  infantPriceVnd,
                  discountVnd: 0,
                  surchargeVnd: 0,
                })
              : undefined,
          };

          if (adultCount + childCount + infantCount > quote.remainingSeats) {
            return { outcome: 'capacity_exceeded', quote };
          }
          if (
            !pricesAvailable ||
            adultPriceVnd !== request.expectedAdultPriceVnd ||
            (childCount > 0 &&
              childPriceVnd !== request.expectedChildPriceVnd) ||
            (infantCount > 0 &&
              infantPriceVnd !== request.expectedInfantPriceVnd)
          ) {
            return { outcome: 'price_changed', quote };
          }

          const holdExpiresAt = defaultBookingHold(
            now,
            bookingHoldCutoff(departure.departureDate),
            'checkout',
          ).toISOString();
          const context = {
            actor: { type: 'customer', userId: customerUserId },
            occurredAt: now,
            processId,
          } as const;
          const held = await this.insertBooking(
            transaction,
            {
              ...request,
              actorUserId: customerUserId,
              passengers: [],
              holdExpiresAt,
            },
            departure,
            now,
            context,
          );
          const saved = await this.completeBookingCreation(
            transaction,
            held,
            context,
            locale,
            request.paymentChoice,
          );

          await transaction.query(
            `DELETE FROM customer_cart_items
             WHERE customer_user_id=$1 AND departure_id=$2 AND quote @> $3::jsonb`,
            [
              customerUserId,
              departureId,
              { adultCount, childCount, infantCount },
            ],
          );

          return {
            outcome: 'created',
            booking: this.customerBookingSummary(saved),
          };
        },
        {
          onReplay: () => {
            replayed = true;
          },
        },
      ),
    );

    if (replayed && result.booking) {
      await this.expiry.expire(result.booking.id, { processId });
      const booking = await getBooking(
        this.dataSource.manager,
        result.booking.id,
        request.locale,
      );

      return { ...result, booking: this.customerBookingSummary(booking) };
    }

    return result;
  }

  private customerBookingSummary({
    id,
    code,
    status,
    totalVnd,
    holdExpiresAt,
  }: Booking) {
    return { id, code, status, totalVnd, holdExpiresAt };
  }

  changeDeparture(
    request: ChangeBookingDepartureRequest,
    context: GrpcCallContext,
  ) {
    return changeBookingDeparture(this, request, context);
  }

  async applyBookingLimits(
    manager: EntityManager,
    current: Booking,
    updated: Booking,
    context: GrpcCallContext,
    actorUserId: string,
  ) {
    const shorterHold =
      Date.parse(updated.holdExpiresAt) < Date.parse(current.holdExpiresAt);
    const totalChanged = updated.totalVnd !== current.totalVnd;

    if (totalChanged) {
      await manager.query(
        "SELECT pg_advisory_xact_lock(hashtextextended('booking-price:' || $1::uuid::text, 0))",
        [current.id],
      );

      await syncRefundWork(
        manager,
        updated,
        this.clock.now(),
        context.processId,
        actorUserId,
      );
    }

    if (current.departureId !== updated.departureId) {
      const collections = await manager.query<{ id: string }[]>(
        'SELECT id FROM booking_collections WHERE booking_id = $1 AND cancelled_departure_id IS NULL ORDER BY id',
        [current.id],
      );
      const departureChangeRunId = await this.sagas.start(
        this.departureChange,
        {
          bookingId: current.id,
          sourceDepartureId: current.departureId,
          departureId: updated.departureId,
          collectionIds: collections.map(({ id }) => id),
          processId: context.processId,
        },
        {
          transaction: manager,
          references: [
            current.code,
            current.departureCode,
            updated.departureCode,
          ],
        },
      );

      await manager.query(
        'UPDATE bookings SET departure_change_run_id = $2 WHERE id = $1',
        [current.id, collections.length ? departureChangeRunId : null],
      );

      return { ...updated, departureChangeRunId };
    }

    if (shorterHold || totalChanged) {
      await enqueuePaymentRevision(
        manager,
        {
          referenceId: current.id,
          holdExpiresAt: shorterHold ? updated.holdExpiresAt : undefined,
          totalVnd: totalChanged ? updated.totalVnd : undefined,
        },
        context.processId,
      );
    }

    return updated;
  }

  updateCounts(request: UpdateBookingCountsRequest, context: GrpcCallContext) {
    return updateBookingCounts(this, request, context);
  }

  async adjustPrice(
    request: AdjustBookingPriceRequest,
    context: GrpcCallContext,
  ) {
    return this.withLockedBooking(
      request,
      context,
      'BOOKING_ADJUSTMENT_UNAVAILABLE',
      async (manager, current, now, departureOperationStatus) => {
        const hasDeparted =
          departureOperationStatus === 'departed' ||
          departureOperationStatus === 'completed';

        if (
          hasDeparted
            ? current.status !== 'confirmed'
            : !isBookingEditable(current, now)
        ) {
          return undefined;
        }

        const totalVnd = bookingTotal({ ...current, ...request });

        if (
          ((current.discountVnd ?? 0) !== (request.discountVnd ?? 0) &&
            !request.discountReason) ||
          ((current.surchargeVnd ?? 0) !== (request.surchargeVnd ?? 0) &&
            !request.surchargeReason)
        ) {
          throw new BadRequestException('BOOKING_ADJUSTMENT_INVALID');
        }

        const data = {
          discountVnd: request.discountVnd ?? 0,
          surchargeVnd: request.surchargeVnd ?? 0,
          discountReason: request.discountReason ?? '',
          surchargeReason: request.surchargeReason ?? '',
          totalVnd,
        };

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [request.id, JSON.stringify(data)],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'price_adjusted',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordEdit(
          manager,
          'booking.price',
          request.actorUserId,
          now,
          current,
          updated,
          context.processId,
        );

        return this.applyBookingLimits(
          manager,
          current,
          updated,
          context,
          request.actorUserId,
        );
      },
    );
  }

  cancelCustomer(
    request: CancelCustomerBookingRequest,
    context: GrpcCallContext,
    checkBalance: () => Promise<void>,
  ) {
    return cancelCustomerBooking(this, request, context, checkBalance);
  }

  cancel(
    request: CancelBookingRequest,
    context: GrpcCallContext,
    checkBalance: () => Promise<void>,
  ) {
    return cancelBooking(this, request, context, checkBalance);
  }

  async confirm(request: ConfirmBookingRequest, context: GrpcCallContext) {
    return this.withLockedBooking(
      request,
      context,
      'BOOKING_CONFIRM_UNAVAILABLE',
      async (manager, current, now, departureOperationStatus) => {
        if (
          departureOperationStatus === 'completed' ||
          departureOperationStatus === 'departed' ||
          current.status !== 'pending' ||
          !isBookingEditable(current, now)
        ) {
          return undefined;
        }

        return confirmBooking(
          manager,
          this.sagas,
          current,
          staffBookingAudit(request.actorUserId, now, context.processId),
          request.locale,
          request.note,
        );
      },
    );
  }

  async extendHold(
    request: ExtendBookingHoldRequest,
    context: GrpcCallContext,
  ) {
    return this.withLockedBooking(
      request,
      context,
      'BOOKING_HOLD_UNAVAILABLE',
      async (manager, current, now, departureOperationStatus) => {
        if (
          departureOperationStatus === 'completed' ||
          departureOperationStatus === 'departed' ||
          current.status !== 'pending'
        ) {
          return undefined;
        }

        const hold = new Date(request.holdExpiresAt);
        const cutoff = bookingHoldCutoff(current.departureDate);

        requireBookingHold(hold, new Date(current.holdExpiresAt), cutoff);

        await manager.query(
          'UPDATE bookings SET hold_expires_at = $2 WHERE id = $1',
          [request.id, hold.toISOString()],
        );

        const updated = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          'hold_extended',
          request.actorUserId,
          now,
          current,
          updated,
        );

        await recordBookingAudit(
          manager,
          staffBookingAudit(request.actorUserId, now, context.processId),
          'booking.extendHold',
          { id: updated.id, code: updated.code },
          [
            {
              name: 'holdExpiresAt',
              before: current.holdExpiresAt,
              after: updated.holdExpiresAt,
            },
          ],
        );

        return updated;
      },
    );
  }

  async replyToTourReview(id: string, reply: string) {
    const [[saved]] = await this.dataSource.query<[TourReviewReply[], number]>(
      `UPDATE tour_reviews SET reply = $2
       WHERE id = $1 AND deleted_at IS NULL AND reply IS NULL
       RETURNING reply`,
      [id, reply],
    );

    if (!saved) {
      throw new ConflictException('TOUR_REVIEW_UNAVAILABLE');
    }

    return saved;
  }

  async moderateTourReview(id: string, action: string, reason: string) {
    const [, affected] = await this.dataSource.query<[unknown[], number]>(
      `UPDATE tour_reviews
       SET moderation_status = CASE WHEN $2 = 'hide' THEN 'hidden' END,
           moderation_history = moderation_history || jsonb_build_object(
             'action', $2::text, 'reason', $3::text, 'createdAt', now()
           )
       WHERE id = $1 AND deleted_at IS NULL
         AND (($2 = 'hide' AND moderation_status IS DISTINCT FROM 'hidden')
           OR ($2 = 'restore' AND moderation_status IS NOT NULL))`,
      [id, action, reason],
    );

    if (!affected) {
      throw new ConflictException('TOUR_REVIEW_UNAVAILABLE');
    }

    return { action, reason };
  }

  submitTourReview(request: TourReviewInput, context: GrpcCallContext) {
    return this.withLockedBooking<CustomerTourReview>(
      request,
      context,
      'TOUR_REVIEW_UNAVAILABLE',
      async (manager, booking, now) => {
        const [review] = await manager.query<CustomerTourReview[]>(
          `INSERT INTO tour_reviews
            (id, booking_id, departure_id, tour_id, customer_user_id, rating, comment, created_at, images)
           SELECT $1, booking_id, departure_id, tour_id, customer_user_id, $4, $5, $6, $7
           FROM review_eligible_bookings
           WHERE booking_id = $2 AND customer_user_id = $3
           ON CONFLICT (departure_id, customer_user_id) DO NOTHING
           RETURNING id, rating, comment, images, 'public' AS status,
             to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`,
          [
            randomUUID(),
            booking.id,
            request.customerUserId,
            request.rating,
            request.comment,
            now,
            JSON.stringify(request.images),
          ],
        );

        return review;
      },
    );
  }

  updateTourReview(request: TourReviewInput, context: GrpcCallContext) {
    return this.withLockedBooking<CustomerTourReview>(
      request,
      context,
      'TOUR_REVIEW_UNAVAILABLE',
      async (manager, booking) => {
        const [[review]] = await manager.query<[CustomerTourReview[], number]>(
          `UPDATE tour_reviews SET rating = $3, comment = $4, images = $5,
             moderation_status = CASE WHEN moderation_status IS NOT NULL THEN 'pending_review' END
           WHERE booking_id = $1 AND customer_user_id = $2 AND deleted_at IS NULL
             AND EXISTS (SELECT 1 FROM review_eligible_bookings WHERE booking_id = $1 AND customer_user_id = $2)
           RETURNING id, rating, comment, images, COALESCE(moderation_status, 'public') AS status,
             CASE WHEN moderation_status IS NOT NULL THEN moderation_history->-1->>'reason' END AS "moderationReason",
             to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS "createdAt"`,
          [
            booking.id,
            request.customerUserId,
            request.rating,
            request.comment,
            JSON.stringify(request.images),
          ],
        );

        return review;
      },
    );
  }

  deleteTourReview(
    request: CustomerBookingIdRequest,
    context: GrpcCallContext,
  ) {
    return this.withLockedBooking<DeleteTourReviewResponse>(
      request,
      context,
      'TOUR_REVIEW_UNAVAILABLE',
      async (manager, booking, now) => {
        const [, affected] = await manager.query<[unknown[], number]>(
          `UPDATE tour_reviews SET deleted_at = $3, rating = NULL, comment = '', images = '[]', reply = NULL
           WHERE booking_id = $1 AND customer_user_id = $2 AND deleted_at IS NULL`,
          [booking.id, request.customerUserId, now],
        );

        return affected ? {} : undefined;
      },
    );
  }

  async withLockedBooking<T = Booking>(
    request: {
      id: string;
      locale: string;
      customerUserId?: string;
      manifestDepartureId?: string;
    },
    context: GrpcCallContext,
    unavailable: string,
    write: (
      manager: EntityManager,
      current: Booking,
      now: Date,
      departureOperationStatus: DepartureOperationStatus,
    ) => Promise<T | undefined>,
    departureIds: string[] | ((before: Booking) => string[]) = [],
  ) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const { id, locale, customerUserId, manifestDepartureId } = request;
      const before = await getBooking(manager, id, locale, customerUserId);
      const targets =
        typeof departureIds === 'function'
          ? departureIds(before)
          : departureIds;

      await manager.query(
        'SELECT id FROM departures WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
        [[before.departureId, ...targets]],
      );
      await manager.query('SELECT id FROM bookings WHERE id = $1 FOR UPDATE', [
        id,
      ]);

      const { item: current, departureOperationStatus } =
        await getBookingWithDepartureOperation(
          manager,
          id,
          locale,
          customerUserId,
        );
      const now = this.clock.now();

      if (current.departureId !== before.departureId) {
        throw new ConflictException(unavailable);
      }
      if (
        manifestDepartureId !== undefined &&
        (current.departureId !== manifestDepartureId ||
          current.status !== 'confirmed')
      ) {
        throw new ConflictException(unavailable);
      }
      if (isBookingExpired(current, now)) {
        await this.expiry.expireBooking(manager, current, now, context);

        return undefined;
      }

      return write(manager, current, now, departureOperationStatus);
    });

    if (!saved) {
      throw new ConflictException(unavailable);
    }

    return saved;
  }

  async updatePassengers(
    request: UpdateBookingPassengersRequest & {
      customerUserId?: string;
    },
    context: GrpcCallContext,
  ) {
    const customer = !!request.customerUserId;
    const mutation = request.departureMutation;

    return this.withLockedBooking(
      { ...request, manifestDepartureId: mutation?.departureId },
      context,
      'BOOKING_UPDATE_UNAVAILABLE',
      async (manager, current, now, departureOperationStatus) => {
        if (
          departureOperationStatus === 'completed' ||
          departureOperationStatus === 'departed' ||
          !(customer
            ? canCustomerEditPassengers(
                { ...current, departureOperationStatus },
                now,
              )
            : isBookingEditable(current, now))
        ) {
          throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
        }

        if (mutation) {
          const [departure] = await manager.query<{ id: string }[]>(
            'SELECT id FROM departures WHERE id = $1 AND deleted_at IS NULL',
            [current.departureId],
          );

          if (!departure) {
            throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
          }
        }

        const prepared =
          mutation && prepareDeparturePassengerMutation(mutation, current);
        const validated = validateBookingPassengers(
          prepared?.passengers ?? request.passengers,
          current,
        );
        const previous = new Map(
          (current.passengers as StoredBookingPassenger[]).map((passenger) => [
            passenger.id,
            passenger,
          ]),
        );
        const passengers = validated.map(
          ({ id, note, name, ageGroup, dateOfBirth, gender, phoneNumber }) => {
            const existing = id === undefined ? undefined : previous.get(id);

            if (id !== undefined && !previous.delete(id)) {
              throw new ConflictException('BOOKING_UPDATE_UNAVAILABLE');
            }

            return {
              id: id ?? randomUUID(),
              name,
              ageGroup,
              dateOfBirth,
              gender,
              phoneNumber,
              note: customer ? existing?.note : note,
              customerNote: customer ? note : existing?.customerNote,
            };
          },
        );

        if (current.status === 'confirmed') {
          const attendance = await readBookingAttendance(
            manager,
            current.departureId,
            current.id,
          );
          const acknowledged = new Set(
            request.removalConfirmation?.passengerIds,
          );

          if (
            attendance.some(
              ({ rowKey, status }) =>
                status === 'present' &&
                previous.has(rowKey) &&
                !acknowledged.has(rowKey),
            )
          ) {
            throw new ConflictException(
              'BOOKING_PRESENT_PASSENGER_REMOVAL_REQUIRED',
            );
          }

          const retained = buildDepartureManifestRows({
            ...current,
            passengers,
          });
          await invalidateDepartureAttendance(
            manager,
            current.departureId,
            current.id,
            now,
            retained.map(({ key }) => key),
          );
        }

        await manager.query(
          'UPDATE bookings SET data = data || $2::jsonb WHERE id = $1',
          [request.id, JSON.stringify({ passengers })],
        );

        const saved = await getBooking(manager, request.id, request.locale);

        await recordHistory(
          manager,
          customer ? 'customer_passengers_updated' : 'passengers_updated',
          request.actorUserId,
          now,
          current,
          saved,
        );

        await recordEdit(
          manager,
          'booking.passengers',
          request.actorUserId,
          now,
          current,
          saved,
          context.processId,
          customer,
        );

        if (mutation && prepared) {
          await recordDeparturePassengerMutation(
            manager,
            mutation.action,
            prepared.position,
            request.actorUserId,
            now,
            current,
            saved,
          );
        }

        return saved;
      },
    );
  }

  private async write(
    manager: EntityManager,
    request: CreateBookingRequest,
    processId?: string,
  ) {
    let inquiryStatus: string | undefined;

    if (request.inquiryId) {
      const [inquiry] = await manager.query<{ status: string }[]>(
        'SELECT status FROM inquiries WHERE id = $1 AND deleted_at IS NULL FOR UPDATE',
        [request.inquiryId],
      );

      if (!inquiry) {
        throw new NotFoundException('BOOKING_INQUIRY_UNAVAILABLE');
      }

      inquiryStatus = inquiry.status;
    }

    const { departure, now } = await this.lockDeparture(
      manager,
      request.departureId,
      request.locale,
    );
    const context = staffBookingAudit(request.actorUserId, now, processId);
    const saved = await this.insertBooking(
      manager,
      request,
      departure,
      now,
      context,
    );

    if (request.inquiryId && inquiryStatus && inquiryStatus !== 'closed') {
      await manager.query(
        "UPDATE inquiries SET status = 'closed' WHERE id = $1",
        [request.inquiryId],
      );
      await recordBookingAudit(
        manager,
        context,
        'inquiry.update',
        { id: request.inquiryId },
        [{ name: 'status', before: inquiryStatus, after: 'closed' }],
      );
    }

    return this.completeBookingCreation(
      manager,
      saved,
      context,
      request.locale,
    );
  }

  private async lockDeparture(
    manager: EntityManager,
    departureId: string,
    locale: string,
    publishedOnly = false,
  ) {
    await manager.query('SELECT id FROM departures WHERE id = $1 FOR UPDATE', [
      departureId,
    ]);

    const now = this.clock.now();
    const [row] = await manager.query<DepartureRow[]>(
      `${departureSelect()} WHERE departure.id = $3 AND departure.deleted_at IS NULL
       AND departure.operation_status <> 'departed'
       ${publishedOnly ? 'AND localized.published_page IS NOT NULL' : ''} FOR SHARE OF tour`,
      [locale, now.toISOString(), departureId],
    );

    return {
      now,
      departure: row
        ? {
            ...mapDeparture(row),
            status: row.status,
            tourDeleted: row.tourDeleted,
          }
        : undefined,
    };
  }

  private async insertBooking(
    manager: EntityManager,
    request: CreateBookingRequest,
    departure: Parameters<typeof createBookingData>[0],
    now: Date,
    context: BookingAuditContext & { occurredAt: Date },
  ) {
    const { data, holdExpiresAt, status } = createBookingData(
      departure,
      request,
      now,
    );
    const { adultCount, childCount, infantCount } = request;
    const id = randomUUID();

    await manager.query(
      `INSERT INTO bookings (id, departure_id, adult_count, child_count, infant_count, status, hold_expires_at, data, created_at, created_by)
       VALUES ($1, $2, $3, $4, $5, $10, $6, $7::jsonb, $8, $9)`,
      [
        id,
        request.departureId,
        adultCount,
        childCount,
        infantCount,
        holdExpiresAt,
        JSON.stringify(data),
        now.toISOString(),
        request.actorUserId,
        status,
      ],
    );
    const saved = await getBooking(manager, id, request.locale);

    await recordHistory(
      manager,
      'created',
      request.actorUserId,
      now,
      null,
      saved,
    );

    await recordBookingAudit(
      manager,
      context,
      'booking.create',
      { id, code: saved.code },
      [{ name: 'status', after: status }],
    );

    return saved;
  }

  private async completeBookingCreation(
    manager: EntityManager,
    saved: Booking,
    {
      occurredAt,
      processId,
      actor,
    }: BookingAuditContext & { occurredAt: Date },
    locale: string,
    paymentChoice?: string,
  ) {
    await enqueueNotification(
      manager,
      {
        type: 'BOOKING_CREATED',
        priority: 'NORMAL',
        occurredAt: occurredAt.toISOString(),
        actorUserId: 'userId' in actor ? actor.userId : undefined,
        occurrenceId: saved.id,
        target: { kind: 'BOOKING', id: saved.id },
        data: { bookingCode: saved.code },
      },
      processId,
    );

    if (saved.totalVnd === 0) {
      const confirmed = await confirmBooking(
        manager,
        this.sagas,
        saved,
        {
          actor: { type: 'system' },
          occurredAt,
          processId,
        },
        locale,
      );

      await enqueueBookingEmail(
        manager,
        saved,
        'created',
        (locale) => freeBookingEmail(saved.code, locale),
        processId,
      );

      return confirmed;
    }

    if (saved.status === 'pending') {
      const runId = await this.sagas.start(
        this.checkout,
        {
          bookingId: saved.id,
          paymentChoice,
          holdExpiresAt: saved.holdExpiresAt,
          processId,
        },
        {
          transaction: manager,
          references: [saved.code, saved.departureCode],
          idempotency: { subject: saved.createdBy, key: saved.id },
        },
      );

      await manager.query(
        'UPDATE bookings SET checkout_run_id = $2, checkout_payment_choice = $3 WHERE id = $1',
        [saved.id, runId, paymentChoice],
      );

      await notifyBookingOwner(manager, saved, {
        type: 'BOOKING_HELD',
        occurredAt,
        actorUserId: saved.createdBy,
        data: { holdExpiresAt: saved.holdExpiresAt },
        processId,
      });

      await enqueueBookingEmail(
        manager,
        saved,
        'created',
        (locale) => bookingHoldEmail(saved, locale),
        processId,
      );
    }

    return saved;
  }
}
