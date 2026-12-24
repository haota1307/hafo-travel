import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ClientGrpc } from '@nestjs/microservices';
import { isEmail } from 'class-validator';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { DepartureNoticeKind } from '@common/constants/departure-operation.constants';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { requestGrpcData, type GrpcCallContext } from '@common/utils/rpc.util';

import { BookingClock } from '@booking/common/booking-clock';
import {
  composeDepartureOutcomeNotice,
  composeDepartureMeetingNotice,
  departureNoticeFingerprint,
  departureNoticeUsesMeeting,
  type DepartureNoticeBooking,
  type DepartureNoticeDetails,
} from '@booking/departure-operations/domain/departure-notification';
import {
  composeMissingPassengerNotice,
  missingPassengerBookingUrl,
} from '@booking/departure-operations/domain/missing-passenger-notice';

@Injectable()
export class DepartureNotificationPolicy implements OnModuleInit {
  private identity: IdentityServiceClient;
  private readonly publicOrigin: string;

  constructor(
    private readonly clock: BookingClock,
    configuration: ConfigService,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {
    this.publicOrigin =
      configuration.get<string>('AUTH_PUBLIC_ORIGIN') ||
      (process.env['NODE_ENV'] === 'production' ? '' : 'http://localhost:3000');
  }

  onModuleInit() {
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  async prepare(
    kind: DepartureNoticeKind,
    departure: DepartureNoticeDetails,
    booking: DepartureNoticeBooking,
    note: string,
    context: GrpcCallContext,
  ) {
    if (kind === 'departure_cancelled' || kind === 'thank_you') {
      if (
        kind === 'departure_cancelled' &&
        (departure.operationStatus !== 'cancelled' || !booking.outcome)
      ) {
        return;
      }

      const contact = booking.contactEmail?.trim();
      const direct = contact && isEmail(contact) ? contact : undefined;
      const owner =
        booking.customerUserId && (!direct || booking.retainedVnd)
          ? await this.owner(booking.customerUserId, context)
          : undefined;
      const recipient = direct ?? owner?.address;
      const content = composeDepartureOutcomeNotice(
        kind,
        departure,
        booking,
        note,
        this.publicOrigin,
        Boolean(
          recipient &&
          recipient.toLowerCase() === owner?.address?.toLowerCase(),
        ),
      );

      const fingerprint = departureNoticeFingerprint(recipient, content);

      return {
        ...content,
        recipient,
        fingerprint,
        bookingId: booking.bookingId,
        bookingCode: booking.bookingCode,
        contactName: booking.contactName,
        contactPhone: booking.contactPhone ?? undefined,
        previewKey: fingerprint,
      };
    }

    const missing = booking.missingPassengers ?? 0;

    if (
      !['preparing', 'gathering'].includes(departure.operationStatus) ||
      (kind === 'missing_passengers' ? missing <= 0 : !departure.meeting)
    ) {
      return;
    }

    const contact = booking.contactEmail?.trim();
    const direct = contact && isEmail(contact) ? contact : undefined;
    const owner =
      booking.customerUserId && (!direct || kind === 'missing_passengers')
        ? await this.owner(booking.customerUserId, context)
        : undefined;
    const bookingUrl =
      kind === 'missing_passengers' && owner && !owner.locked
        ? missingPassengerBookingUrl(
            departure,
            booking,
            this.publicOrigin,
            this.clock.now(),
          )
        : undefined;
    const recipient = direct ?? owner?.address;
    const ownerId = direct
      ? bookingUrl
        ? owner?.id
        : null
      : recipient
        ? owner?.id
        : undefined;
    const content =
      kind === 'missing_passengers'
        ? composeMissingPassengerNotice(
            departure,
            booking,
            missing,
            bookingUrl,
            note,
          )
        : departure.meeting &&
          composeDepartureMeetingNotice(
            kind,
            { ...departure, meeting: departure.meeting },
            booking,
            note,
          );

    if (!content) {
      return;
    }

    const { subject, text } = content;
    const fingerprint = departureNoticeFingerprint(
      recipient,
      ownerId,
      subject,
      text,
    );

    return {
      bookingId: booking.bookingId,
      bookingCode: booking.bookingCode,
      contactName: booking.contactName,
      contactPhone: booking.contactPhone ?? undefined,
      recipient,
      fingerprint,
      previewKey: departureNoticeFingerprint(
        departure.id,
        booking.bookingId,
        kind,
        departureNoticeUsesMeeting(kind) ? departure.meetingRevision : null,
        fingerprint,
      ),
      subject,
      text,
    };
  }

  private async owner(id: string, context: GrpcCallContext) {
    const { user, locked } = await requestGrpcData(
      this.identity.getUserById,
      { userId: id, includePhoneNumber: false },
      context,
    );

    if (user?.userId === id) {
      const address = user.email?.trim();

      return {
        id,
        locked,
        address: address && isEmail(address) ? address : undefined,
      };
    }
  }
}
