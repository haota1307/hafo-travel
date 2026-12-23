import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  Booking,
  DepartureNotificationHistory,
  DepartureNotificationHistoryItem,
  DepartureNotificationPreview,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureNotificationsController } from '@bff/booking/controllers/departure-notifications.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';

import { DepartureNotificationsRpcController } from '@booking/departure-operations/controllers/departure-notifications.controller';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureNotificationsRepository } from '@booking/departure-operations/repositories/departure-notifications.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureNotificationPolicy } from '@booking/departure-operations/services/departure-notification-policy';
import { DepartureNotificationsPublisher } from '@booking/departure-operations/services/departure-notifications.publisher';
import { DepartureNotificationsService } from '@booking/departure-operations/services/departure-notifications.service';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';
import { NotificationService } from '@notification/services/notification.service';

describePostgres(
  'manual departure reminders over HTTP and the Notification transport',
  () => {
    const fixture = bookingFixture();
    const delivery = bookingEmailFixture(true);
    const note = 'Please bring your ticket';
    const phone = '0901234567';
    const meeting = {
      date: '2029-12-07',
      time: '22:00',
      locationName: 'Central Station',
      address: '1 Station Square',
    };
    const outages = new Map<string, () => Error>();
    let base: string;

    beforeAll(async () => {
      const sendEmail = NotificationService.prototype.sendEmail;
      jest
        .spyOn(NotificationService.prototype, 'sendEmail')
        .mockImplementation(function (
          this: NotificationService,
          request,
          context,
        ) {
          if (request.idempotencyKey.startsWith('departure-notification/')) {
            const bookingCode = request.subject.split(' ').at(-1) ?? '';
            const outage = outages.get(bookingCode);

            if (outage) {
              return Promise.reject(outage());
            }
          }

          return sendEmail.call(this, request, context);
        });

      delivery.start();
      await fixture.initialize();
      base = await fixture.start({
        now: () => new Date('2029-12-01T17:30:00Z'),
        rpc: {
          controllers: [
            DepartureNotificationsRpcController,
            DepartureOperationsRpcController,
          ],
          providers: [
            ...delivery.providers,
            DepartureNotificationsRepository,
            DepartureNotificationPolicy,
            DepartureNotificationsPublisher,
            DepartureNotificationsService,
            DepartureOperationsRepository,
            DepartureOperatorRepository,
            DepartureOperationsService,
          ],
        },
        http: {
          controllers: [
            CustomerBookingsController,
            DepartureNotificationsController,
            DepartureOperationsController,
          ],
          providers: [
            {
              provide: GRPC_SERVICES.IDENTITY_SERVICE,
              useValue: { getService: () => ({}) },
            },
          ],
        },
        permissions: (request) => [
          'UI:dashboard/bookings',
          'booking.create',
          'booking.get_all',
          'booking.confirm',
          'booking.update',
          'UI:dashboard/departure-operations',
          'departure_operation.get_all',
          'departure_operation.get_detail',
          ...(request.get('x-view-only') ? [] : ['departure_operation.update']),
          ...(request.get('x-view-only') || request.get('x-edit-only')
            ? []
            : ['departure_operation.notify']),
        ],
      });
    }, 20_000);

    afterAll(async () => {
      await fixture.close();
      delivery.close();
      jest.mocked(NotificationService.prototype.sendEmail).mockRestore();
    }, 20_000);

    function post(
      path: string,
      body: object,
      headers?: Record<string, string>,
    ) {
      return fetch(base + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify(body),
      });
    }

    function departuresPath(id: string) {
      return '/departure-operations/' + id;
    }

    async function updateMeeting(
      id: string,
      details: typeof meeting & { notes?: string } = meeting,
    ) {
      const response = await fetch(base + departuresPath(id) + '/meeting', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-edit-only': '1' },
        body: JSON.stringify(details),
      });
      expect(response.status).toBe(200);

      return response.json();
    }

    async function confirmed(input: Record<string, unknown>) {
      const response = await fixture.create({ ...fixture.body, ...input });
      expect(response.status).toBe(201);
      const booking = (await response.json()) as Booking;
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);

      return booking;
    }

    async function preview(
      path: string,
      kind?: 'meeting_change' | 'missing_passengers',
    ) {
      const response = await post(path + '/preview', { note, kind });
      expect(response.status).toBe(200);

      return ((await response.json()) as DepartureNotificationPreview).items;
    }

    async function historyUntil(
      path: string,
      complete: (items: DepartureNotificationHistoryItem[]) => boolean,
    ) {
      const timeout = Date.now() + 8_000;
      let items: DepartureNotificationHistoryItem[] = [];

      while (Date.now() < timeout) {
        const response = await fetch(base + path);
        expect(response.status).toBe(200);
        ({ items } = (await response.json()) as DepartureNotificationHistory);

        if (complete(items)) {
          break;
        }

        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      expect(complete(items)).toBe(true);

      return items;
    }

    function reminderEmails() {
      return [...delivery.emails.values()].filter(({ idempotencyKey }) =>
        idempotencyKey.startsWith('departure-notification/'),
      );
    }

    it('sends missing passenger details for each selected booking without meeting details', async () => {
      const departureId = await fixture.departure(24, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId) + '/notifications';
      const kind = 'missing_passengers';
      const linked = await confirmed({
        departureId,
        adultCount: 3,
        childCount: 1,
        infantCount: 1,
        customerUserId: 'customer-a',
        passengers: [
          { name: 'First adult', ageGroup: 'adult' },
          { name: 'Second adult', ageGroup: 'adult' },
          { name: 'First child', ageGroup: 'child' },
        ],
      });
      const unlinked = await confirmed({ departureId });
      await confirmed({
        departureId,
        adultCount: 1,
        childCount: 0,
        infantCount: 0,
        passengers: [{ name: 'Complete guest', ageGroup: 'adult' }],
      });

      expect(
        (await post(path + '/preview', { note, kind }, { 'x-edit-only': '1' }))
          .status,
      ).toBe(403);
      const items = await preview(path, kind);
      expect(items.map(({ bookingId }) => bookingId)).toEqual([
        linked.id,
        unlinked.id,
      ]);
      const command = {
        requestId: randomUUID(),
        kind,
        note,
        selections: items.map(({ bookingId, previewKey }) => ({
          bookingId,
          previewKey,
        })),
      };
      expect((await post(path, command, { 'x-edit-only': '1' })).status).toBe(
        403,
      );
      expect(await (await post(path, command)).json()).toEqual({ queued: 2 });
      const history = await historyUntil(
        path,
        (rows) => rows.filter(({ status }) => status === 'sent').length === 2,
      );
      expect(history).toEqual(
        expect.arrayContaining(
          [linked, unlinked].map(({ code }) =>
            expect.objectContaining({
              bookingCode: code,
              kind,
              status: 'sent',
              recipient: fixture.body.email,
              actorUserId: 'booking-staff',
            }),
          ),
        ),
      );

      const linkedText = reminderEmails().find(({ subject }) =>
        subject.endsWith(linked.code),
      )?.text;
      expect(linkedText).toContain('còn thiếu thông tin của 2 hành khách');
      expect(linkedText).toContain(
        `${delivery.origin}/vi/account/bookings/${linked.id}`,
      );
      const unlinkedText = reminderEmails().find(({ subject }) =>
        subject.endsWith(unlinked.code),
      )?.text;
      expect(unlinkedText).toContain('liên hệ nhân viên');
      expect(unlinkedText).not.toContain('/account/bookings/');
      const account = base + '/account/bookings/';
      const options = { headers: { 'x-test-actor': 'customer-a' } };
      expect((await fetch(account + linked.id, options)).status).toBe(200);
      expect((await fetch(account + unlinked.id, options)).status).toBe(404);

      const previous = await preview(path, kind);
      const stale = previous.find(({ bookingId }) => bookingId === linked.id);

      if (!stale) {
        throw new Error('Expected the previously incomplete booking');
      }

      const updated = await fetch(
        base + '/bookings/' + linked.id + '/passengers',
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            passengers: [
              { name: 'First adult', ageGroup: 'adult' },
              { name: 'Second adult', ageGroup: 'adult' },
              { name: 'Third adult', ageGroup: 'adult' },
              { name: 'First child', ageGroup: 'child' },
              { name: 'First infant', ageGroup: 'infant' },
            ],
          }),
        },
      );
      expect(updated.status).toBe(200);
      expect(
        (
          await post(path, {
            ...command,
            requestId: randomUUID(),
            selections: [
              { bookingId: linked.id, previewKey: stale.previewKey },
            ],
          })
        ).status,
      ).toBe(409);
      expect(
        (await preview(path, kind)).map(({ bookingId }) => bookingId),
      ).toEqual([unlinked.id]);
    }, 15_000);

    it('saves meeting edits independently and sends the latest change to the selected bookings', async () => {
      const departureId = await fixture.departure(16, '2029-12-08', 1000, 0);
      const departurePath = departuresPath(departureId);
      const path = departurePath + '/notifications';
      const kind = 'meeting_change';
      expect(await updateMeeting(departureId)).toMatchObject({
        meetingScheduleChanged: false,
      });

      const selected = await confirmed({ departureId });
      const unselected = await confirmed({ departureId });
      const initialChange = { ...meeting, time: '21:30' };
      expect(await updateMeeting(departureId, initialChange)).toMatchObject({
        meetingScheduleChanged: true,
        meeting: initialChange,
      });
      const historyResponse = await fetch(base + path);
      expect(await historyResponse.json()).toEqual({ items: [] });
      expect(
        (await post(path + '/preview', { kind, note }, { 'x-edit-only': '1' }))
          .status,
      ).toBe(403);

      const [stale] = await preview(path, kind);

      if (!stale) {
        throw new Error('Expected a meeting change preview');
      }

      const latest = { ...initialChange, address: '42 Station Square' };
      await updateMeeting(departureId, latest);
      expect(
        (
          await post(path, {
            kind,
            note,
            requestId: randomUUID(),
            selections: [
              { bookingId: stale.bookingId, previewKey: stale.previewKey },
            ],
          })
        ).status,
      ).toBe(409);

      const choices = await preview(path, kind);
      expect(choices.map(({ bookingId }) => bookingId)).toEqual([
        selected.id,
        unselected.id,
      ]);
      const [current] = choices;

      if (!current) {
        throw new Error('Expected the latest meeting change preview');
      }

      expect(current.subject).toMatch(/thay đổi/i);
      expect(current.text).toContain(latest.address);
      expect(current.text).toContain(latest.time);
      expect(current.text).toContain(note);
      const command = {
        kind,
        note,
        requestId: randomUUID(),
        selections: [
          { bookingId: current.bookingId, previewKey: current.previewKey },
        ],
      };
      expect((await post(path, command, { 'x-edit-only': '1' })).status).toBe(
        403,
      );
      const response = await post(path, command);
      expect(response.status).toBe(201);
      expect(await response.json()).toEqual({ queued: 1 });
      const history = await historyUntil(path, (rows) =>
        rows.some(({ status }) => status === 'sent'),
      );
      expect(history).toEqual([
        expect.objectContaining({
          kind,
          bookingCode: selected.code,
          status: 'sent',
        }),
      ]);
      expect(
        reminderEmails().find(({ subject }) => subject === current.subject),
      ).toMatchObject({ text: current.text });

      expect(
        await updateMeeting(departureId, { ...latest, notes: 'Bring ID' }),
      ).toMatchObject({
        meetingScheduleChanged: false,
      });
    }, 20_000);

    it('uses contact email first, falls back to the owner and skips bookings missing both on a replayed send', async () => {
      const departureId = await fixture.departure(24, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId) + '/notifications';
      expect((await post(path + '/preview', { note })).status).toBe(409);
      await updateMeeting(departureId);

      const first = await confirmed({
        departureId,
        customerUserId: 'customer-a',
      });
      const second = await confirmed({ departureId });
      const fallback = await confirmed({
        departureId,
        email: undefined,
        phoneNumber: phone,
        customerUserId: 'customer-a',
      });
      const missing = await confirmed({
        departureId,
        email: undefined,
        phoneNumber: phone,
      });
      const pending = await fixture.create({ ...fixture.body, departureId });
      expect(pending.status).toBe(201);

      expect(
        (await post(path + '/preview', { note }, { 'x-view-only': '1' }))
          .status,
      ).toBe(403);
      const items = await preview(path);
      expect(items).toEqual([
        ...[first, second].map(({ id }) =>
          expect.objectContaining({
            bookingId: id,
            recipient: fixture.body.email,
            state: 'ready',
            text: expect.stringContaining(meeting.address),
          }),
        ),
        expect.objectContaining({
          bookingId: fallback.id,
          recipient: delivery.accountEmail,
          state: 'ready',
        }),
        expect.objectContaining({
          bookingId: missing.id,
          contactPhone: phone,
          state: 'missing_email',
        }),
      ]);
      expect(items[0]?.text).toContain(note);

      const command = {
        requestId: randomUUID(),
        note,
        selections: items.map(({ bookingId, previewKey }) => ({
          bookingId,
          previewKey,
        })),
      };
      expect((await post(path, command, { 'x-view-only': '1' })).status).toBe(
        403,
      );

      const responses = await Promise.all([
        post(path, command),
        post(path, command),
      ]);
      expect(responses.map(({ status }) => status)).toEqual([201, 201]);
      expect(await responses[0].json()).toEqual({ queued: 3 });
      expect(await responses[1].json()).toEqual({ queued: 3 });
      const history = await historyUntil(
        path,
        (rows) => rows.filter(({ status }) => status === 'sent').length === 3,
      );

      expect(history).toEqual(
        expect.arrayContaining(
          [first, second].map(({ code }) =>
            expect.objectContaining({
              status: 'sent',
              kind: 'manual_reminder',
              bookingCode: code,
              recipient: fixture.body.email,
              actorUserId: 'booking-staff',
            }),
          ),
        ),
      );
      const notificationKeys = new Set(
        history.map(({ id }) => 'departure-notification/' + id),
      );
      const sentEmails = reminderEmails().filter(({ idempotencyKey }) =>
        notificationKeys.has(idempotencyKey),
      );
      expect(sentEmails).toHaveLength(3);
      expect(
        delivery.attempts.filter(({ idempotencyKey }) =>
          notificationKeys.has(idempotencyKey),
        ),
      ).toHaveLength(6);
      expect(sentEmails.map(({ text }) => text)).toEqual(
        expect.arrayContaining(
          [first, second, fallback].map(({ code }) =>
            expect.stringContaining(code),
          ),
        ),
      );
      expect((await preview(path)).map(({ state }) => state)).toEqual([
        'duplicate',
        'duplicate',
        'duplicate',
        'missing_email',
      ]);

      const departureHistory = await fetch(
        base + departuresPath(departureId) + '/history',
      );
      const historyEntries = (
        (await departureHistory.json()) as DepartureOperationHistoryResponse
      ).items;
      expect(
        historyEntries.filter(({ action }) => action === 'notification_sent'),
      ).toHaveLength(3);
      const audit = await fixture.postgres.query<{ event: AuditEvent }[]>(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.notification'",
        [departureId],
      );
      expect(
        audit.filter(({ event }) =>
          event.changes?.details?.fields.some(
            ({ name, after }) =>
              name === 'notificationStatus' && after === 'sent',
          ),
        ),
      ).toHaveLength(3);
    }, 20_000);

    it('rejects stale previews, retries only a failed booking, and cancels obsolete pending content', async () => {
      const departureId = await fixture.departure(16, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId) + '/notifications';
      const previousCount = reminderEmails().length;
      await updateMeeting(departureId);
      const successful = await confirmed({ departureId });
      const failed = await confirmed({ departureId });
      const pastPreview = await preview(path);
      const selections = pastPreview.map(({ bookingId, previewKey }) => ({
        bookingId,
        previewKey,
      }));

      const currentMeeting = { ...meeting, address: '2 Station Square' };
      await updateMeeting(departureId, currentMeeting);
      expect(
        (await post(path, { requestId: randomUUID(), note, selections }))
          .status,
      ).toBe(409);

      outages.set(failed.code, () => new BadRequestException());
      const fresh = await preview(path);
      expect(
        (
          await post(path, {
            requestId: randomUUID(),
            note,
            selections: fresh.map(({ bookingId, previewKey }) => ({
              bookingId,
              previewKey,
            })),
          })
        ).status,
      ).toBe(201);

      const history = await historyUntil(
        path,
        (rows) =>
          rows.some(({ status }) => status === 'failed') &&
          rows.some(({ status }) => status === 'sent'),
      );
      const [failedEntry] = history.filter(({ status }) => status === 'failed');

      if (!failedEntry) {
        throw new Error('Expected a failed departure notification');
      }

      expect(failedEntry).toMatchObject({
        bookingCode: failed.code,
        canRetry: true,
      });
      expect(reminderEmails()).toHaveLength(previousCount + 1);

      outages.delete(failed.code);
      const retryPath = path + '/' + failedEntry.id + '/retry';
      const requestId = randomUUID();
      expect(
        (await post(retryPath, { requestId }, { 'x-view-only': '1' })).status,
      ).toBe(403);
      expect((await post(retryPath, { requestId })).status).toBe(201);
      expect((await post(retryPath, { requestId })).status).toBe(201);
      await historyUntil(
        path,
        (rows) => rows.filter(({ status }) => status === 'sent').length === 2,
      );
      expect(reminderEmails()).toHaveLength(previousCount + 2);
      expect(
        reminderEmails().filter(({ subject }) =>
          subject.endsWith(successful.code),
        ),
      ).toHaveLength(1);

      await updateMeeting(departureId, {
        ...meeting,
        address: '3 Station Square',
      });
      const obsolete = (await preview(path)).find(
        ({ bookingId }) => bookingId === failed.id,
      );

      if (!obsolete) {
        throw new Error('Expected a departure notification preview');
      }

      let beginFailure!: () => void;
      const providerAttempted = new Promise<void>((resolve) => {
        beginFailure = resolve;
      });
      outages.set(failed.code, () => {
        beginFailure();

        return new ServiceUnavailableException();
      });
      expect(
        (
          await post(path, {
            requestId: randomUUID(),
            note,
            selections: [
              {
                bookingId: obsolete.bookingId,
                previewKey: obsolete.previewKey,
              },
            ],
          })
        ).status,
      ).toBe(201);

      await providerAttempted;
      await updateMeeting(departureId, {
        ...meeting,
        address: '4 Station Square',
      });
      const listed = await fetch(base + path);
      const { items: finalHistory } =
        (await listed.json()) as DepartureNotificationHistory;
      const cancelled = finalHistory.find(
        ({ status }) => status === 'cancelled',
      );

      if (!cancelled) {
        throw new Error(
          'Expected the meeting update to cancel the pending email',
        );
      }

      expect(cancelled).toMatchObject({
        bookingCode: failed.code,
        canRetry: false,
      });

      const departureHistory = await fetch(
        base + departuresPath(departureId) + '/history',
      );
      const { items: changes } =
        (await departureHistory.json()) as DepartureOperationHistoryResponse;
      expect(
        changes.filter(({ action }) => action === 'meeting_updated'),
      ).toHaveLength(4);
      expect(changes).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            action: 'notification_cancelled',
            detailsJson: expect.stringContaining(cancelled.id),
          }),
        ]),
      );
      const audit = await fixture.postgres.query<{ event: AuditEvent }[]>(
        "SELECT event FROM audit_outbox WHERE event->'target'->>'id' = $1 AND event->>'action' = 'departure.notification'",
        [departureId],
      );
      expect(
        audit.map(({ event }) => event.changes?.details?.fields),
      ).toContainEqual(
        expect.arrayContaining([
          { name: 'notificationId', after: cancelled.id },
          { name: 'notificationStatus', after: 'cancelled' },
        ]),
      );
      outages.delete(failed.code);
      expect(reminderEmails()).toHaveLength(previousCount + 2);
    }, 25_000);
  },
);
