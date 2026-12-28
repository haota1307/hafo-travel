import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';

import {
  MANUAL_DEPARTURE_NOTICE_KINDS,
  type ManualDepartureNoticeKind,
} from '@common/constants/departure-operation.constants';
import type {
  PreviewDepartureNotificationsRequest,
  QueueDepartureNotificationsRequest,
  RetryDepartureNotificationRequest,
} from '@common/interfaces/grpc/booking/v1/booking';
import type { GrpcCallContext } from '@common/utils/rpc.util';
import { getProcessId } from '@common/utils/string.util';

import { requireBookingId } from '@booking/common/booking.validation';
import {
  departureNoticeFingerprint,
  departureNoticeUsesMeeting,
} from '@booking/departure-operations/domain/departure-notification';
import { DepartureNotificationsRepository } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';

function validateKind(value = 'manual_reminder') {
  const kind = MANUAL_DEPARTURE_NOTICE_KINDS.find((kind) => kind === value);

  if (!kind) {
    throw new BadRequestException('INVALID_DEPARTURE_NOTIFICATION_KIND');
  }

  return kind;
}

function validateNote(value = '') {
  if (value.length > 1000 || value.includes('\0')) {
    throw new BadRequestException('Invalid departure notification note');
  }

  return value.trim();
}

function validateEmailEdit(subject?: string, text?: string) {
  if (
    subject !== undefined &&
    (!subject.trim() || subject.length > 250 || /[\r\n\0]/.test(subject))
  ) {
    throw new BadRequestException('Invalid departure notification subject');
  }

  if (
    text !== undefined &&
    (!text.trim() || text.length > 12000 || text.includes('\0'))
  ) {
    throw new BadRequestException('Invalid departure notification content');
  }

  return { subject: subject?.trim(), text: text?.trim() };
}

@Injectable()
export class DepartureNotificationsService {
  constructor(
    private readonly database: DataSource,
    private readonly repository: DepartureNotificationsRepository,
    private readonly policy: DepartureNotificationPolicy,
  ) {}

  async preview(
    request: PreviewDepartureNotificationsRequest,
    context: GrpcCallContext,
  ) {
    const kind = validateKind(request.kind);
    const note = validateNote(request.note);
    const { items } = await this.prepare(
      this.database.manager,
      requireBookingId(request.id),
      kind,
      note,
      context,
    );

    return { items };
  }

  list(id: string) {
    return this.repository.list(requireBookingId(id));
  }

  queue(request: QueueDepartureNotificationsRequest, context: GrpcCallContext) {
    const id = requireBookingId(request.id);
    const requestId = requireBookingId(request.requestId);
    const actorUserId = request.actorUserId?.trim();
    const kind = validateKind(request.kind);
    const note = validateNote(request.note);
    const selections = (request.selections ?? [])
      .map(({ bookingId, previewKey, subject, text }) => ({
        bookingId: requireBookingId(bookingId),
        previewKey,
        ...validateEmailEdit(subject, text),
      }))
      .sort((left, right) => left.bookingId.localeCompare(right.bookingId));
    const bookingIds = selections.map(({ bookingId }) => bookingId);

    if (
      !actorUserId ||
      selections.length < 1 ||
      selections.length > 1000 ||
      new Set(bookingIds).size !== bookingIds.length ||
      selections.some(({ previewKey }) => !/^[a-f0-9]{64}$/.test(previewKey))
    ) {
      throw new BadRequestException(
        'Invalid selection for departure notifications',
      );
    }

    const selected = new Map(selections.map((item) => [item.bookingId, item]));

    return this.repository.command(
      id,
      actorUserId,
      requestId,
      departureNoticeFingerprint(kind, note, selections),
      async (manager) => {
        const { departure, items } = await this.prepare(
          manager,
          id,
          kind,
          note,
          context,
          bookingIds,
          selected,
        );

        if (
          items.length !== selections.length ||
          items.some(
            (item) =>
              item.previewKey !== selected.get(item.bookingId)?.previewKey,
          )
        ) {
          throw new ConflictException('DEPARTURE_NOTIFICATION_PREVIEW_CHANGED');
        }

        let queued = 0;

        for (const item of items) {
          if (!item.recipient || item.state !== 'ready') {
            continue;
          }

          await this.repository.enqueue(manager, {
            ...item,
            recipient: item.recipient,
            departureId: id,
            departureCode: departure.code,
            kind,
            meetingRevision: departure.meetingRevision,
            note,
            actorUserId,
            processId: context.processId ?? getProcessId(),
          });
          queued += 1;
        }

        return queued;
      },
    );
  }

  retry(request: RetryDepartureNotificationRequest, context: GrpcCallContext) {
    const id = requireBookingId(request.id);
    const requestId = requireBookingId(request.requestId);

    const actorUserId = request.actorUserId?.trim();

    if (!actorUserId) {
      throw new BadRequestException('Missing departure notification actor');
    }

    if (request.retryCancellations) {
      return this.repository.command(
        id,
        actorUserId,
        requestId,
        departureNoticeFingerprint('retry_cancellations'),
        (manager) =>
          this.repository.retryCancellations(
            manager,
            id,
            actorUserId,
            context.processId ?? getProcessId(),
          ),
      );
    }

    const notificationId = requireBookingId(request.notificationId);

    return this.repository.command(
      id,
      actorUserId,
      requestId,
      departureNoticeFingerprint('retry', notificationId),
      async (manager) => {
        const notice = await this.repository.getFailed(
          manager,
          id,
          notificationId,
        );

        if (
          !notice ||
          notice.kind === 'departure_cancelled' ||
          notice.kind === 'thank_you'
        ) {
          throw new ConflictException('DEPARTURE_NOTIFICATION_CANNOT_RETRY');
        }

        if (notice.kind === 'automatic_reminder') {
          const departure = await this.repository.getDeparture(manager, id);
          const [booking] = await this.repository.bookings(manager, id, [
            notice.bookingId,
          ]);

          if (
            !departure ||
            !booking ||
            departure.meetingRevision !== notice.meetingRevision
          ) {
            throw new ConflictException(
              'DEPARTURE_NOTIFICATION_PREVIEW_CHANGED',
            );
          }

          const prepared = await this.policy.prepare(
            notice.kind,
            departure,
            booking,
            notice.note,
            context,
          );
          const state = await this.repository.automaticReminderState(
            manager,
            id,
            notice.bookingId,
            notice.id,
          );

          if (
            !prepared?.recipient ||
            prepared.fingerprint !== notice.fingerprint ||
            state !== 'ready'
          ) {
            throw new ConflictException(
              'DEPARTURE_NOTIFICATION_PREVIEW_CHANGED',
            );
          }

          await this.repository.retryFailed(
            manager,
            notice,
            actorUserId,
            context.processId ?? getProcessId(),
          );

          return 1;
        }

        const {
          departure,
          items: [item],
        } = await this.prepare(
          manager,
          id,
          notice.kind,
          notice.note,
          context,
          [notice.bookingId],
          new Map([
            [notice.bookingId, { subject: notice.subject, text: notice.text }],
          ]),
        );

        if (
          item?.state !== 'ready' ||
          item.fingerprint !== notice.fingerprint ||
          (departureNoticeUsesMeeting(notice.kind) &&
            departure.meetingRevision !== notice.meetingRevision)
        ) {
          throw new ConflictException('DEPARTURE_NOTIFICATION_PREVIEW_CHANGED');
        }

        await this.repository.retryFailed(
          manager,
          notice,
          actorUserId,
          context.processId ?? getProcessId(),
        );

        return 1;
      },
    );
  }

  private async prepare(
    manager: EntityManager,
    id: string,
    kind: ManualDepartureNoticeKind,
    note: string,
    context: GrpcCallContext,
    bookingIds?: string[],
    edits?: ReadonlyMap<string, { subject?: string; text?: string }>,
  ) {
    const departure = await this.repository.getDeparture(manager, id);

    if (!departure) {
      throw new NotFoundException('Departure not found');
    }

    if (
      (departureNoticeUsesMeeting(kind) && !departure.meeting) ||
      !['preparing', 'gathering'].includes(departure.operationStatus)
    ) {
      throw new ConflictException('DEPARTURE_NOTIFICATION_UNAVAILABLE');
    }

    const bookings = await this.repository.bookings(
      manager,
      id,
      bookingIds,
      kind === 'missing_passengers',
    );
    const duplicates = await this.repository.duplicates(
      manager,
      id,
      kind,
      bookings.map(({ bookingId }) => bookingId),
    );
    const active = new Set(
      duplicates
        .filter(
          (entry) =>
            entry.status === 'sent' ||
            !departureNoticeUsesMeeting(kind) ||
            entry.meetingRevision === departure.meetingRevision,
        )
        .map(({ bookingId, fingerprint, subject, text }) =>
          JSON.stringify([bookingId, fingerprint, subject, text]),
        ),
    );
    const items = [];

    for (let index = 0; index < bookings.length; index += 10) {
      const prepared = await Promise.all(
        bookings
          .slice(index, index + 10)
          .map((booking) =>
            this.policy.prepare(kind, departure, booking, note, context),
          ),
      );

      for (const item of prepared) {
        if (!item) {
          continue;
        }

        const edit = edits?.get(item.bookingId);
        const subject = edit?.subject ?? item.subject;
        const text = edit?.text ?? item.text;
        const duplicate = active.has(
          JSON.stringify([item.bookingId, item.fingerprint, subject, text]),
        );
        items.push({
          ...item,
          subject,
          text,
          state: !item.recipient
            ? 'missing_email'
            : duplicate
              ? 'duplicate'
              : 'ready',
        });
      }
    }

    return { departure, items };
  }
}
