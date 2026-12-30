import { randomUUID } from 'node:crypto';

import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import type {
  Booking,
  CancellationImpact,
  DepartureNotificationHistory,
  DepartureNotificationHistoryItem,
  DepartureNotificationPreview,
  DepartureOperationHistoryResponse,
} from '@common/interfaces/grpc/booking/v1/booking';

import { MeetingPointsController } from '@bff/booking/controllers/meeting-points.controller';
import { MeetingPointController } from '@booking/catalog/controllers/meeting-point.controller';
import { MeetingPointRepository } from '@booking/catalog/repositories/meeting-point.repository';
import { MeetingPointService } from '@booking/catalog/services/meeting-point.service';
import { DepartureReadinessController } from '@bff/booking/controllers/departure-readiness.controller';
import { DepartureReadinessRpcController } from '@booking/departure-operations/controllers/departure-readiness.controller';
import { CustomerBookingsController } from '@bff/booking/controllers/customer-bookings.controller';
import { DepartureNotificationsController } from '@bff/booking/controllers/departure-notifications.controller';
import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import { bookingEmailFixture } from '@bff/test/fixtures/booking-email.fixture';
import { notificationFixture } from '@bff/test/fixtures/notification.fixture';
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
    const inbox = process.env['NOTIFICATION_TEST_KAFKA_BROKERS']
      ? notificationFixture()
      : undefined;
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
      const notifications = await inbox?.initialize();
      await inbox?.serve();
      await inbox?.publishFrom(fixture.postgres);

      base = await fixture.start({
        now: () => new Date('2029-12-01T17:30:00Z'),
        rpc: {
          controllers: [
            MeetingPointController,
            DepartureReadinessRpcController,
            DepartureNotificationsRpcController,
            DepartureOperationsRpcController,
          ],
          providers: [
            ...delivery.providers,
            MeetingPointRepository,
            MeetingPointService,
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
            ...(notifications?.controllers ?? []),
            CustomerBookingsController,
            MeetingPointsController,
            DepartureReadinessController,
            DepartureNotificationsController,
            DepartureOperationsController,
          ],
          providers: [
            ...(notifications?.providers ?? []),
            {
              provide: GRPC_SERVICES.IDENTITY_SERVICE,
              useValue: { getService: () => ({}) },
            },
          ],
        },
        permissions: (request) => [
          'UI:dashboard/catalogs',
          'meeting_point.get_all',
          'meeting_point.create',
          'meeting_point.update',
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
      await inbox?.close();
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

    async function updateMeeting(id: string, details: object = meeting) {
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

    it('thanks participating bookings once after completion and correction', async () => {
      const departureId = await fixture.departure(24);
      const path = departuresPath(departureId);

      const linked = await confirmed({
        departureId,
        customerUserId: 'customer-a',
      });
      const second = await confirmed({
        departureId,
        customerUserId: 'customer-a',
        email: 'other-contact@example.com',
      });
      const manual = await confirmed({
        departureId,
        email: 'guest@example.com',
      });
      const absent = await confirmed({
        departureId,
        customerUserId: 'customer-b',
        email: 'absent@example.com',
      });

      await fixture.postgres.query(
        `UPDATE bookings SET data=jsonb_set(data,'{totalVnd}','0') WHERE departure_id=$1`,
        [departureId],
      );
      await fixture.postgres.query(
        `UPDATE bookings SET data=data || '{"customerLocale":"en"}'::jsonb WHERE id=$1`,
        [second.id],
      );
      await fixture.postgres.query(
        "UPDATE departures SET operation_status='departed',status='closed',departure_date='2029-12-01' WHERE id=$1",
        [departureId],
      );
      await fixture.postgres.query(
        `INSERT INTO departure_attendance(id,departure_id,booking_id,row_key,status,actor_user_id,occurred_at)
      VALUES(gen_random_uuid(),$1,$2,'a','present','staff',now()),(gen_random_uuid(),$1,$2,'b','present','staff',now()),(gen_random_uuid(),$1,$3,'a','present','staff',now()),(gen_random_uuid(),$1,$4,'a','absent','staff',now()),(gen_random_uuid(),$1,$5,'a','present','staff',now())`,
        [departureId, linked.id, manual.id, absent.id, second.id],
      );

      const revision = async () =>
        (
          (await (await fetch(base + path + '/tasks')).json()) as {
            completionRevision: string;
          }
        ).completionRevision;
      const body = {
        completionRevision: await revision(),
        collectionsRecorded: true,
        cashReceipted: true,
        hasShortage: false,
        returned: true,
        passengersAccountedFor: true,
        safetyControlled: true,
        emergenciesReceived: true,
        actualReturnAt: '2029-12-01T12:00:00Z',
        outcome: 'planned',
      };
      const notices = async () =>
        (
          (await (
            await fetch(base + path + '/notifications')
          ).json()) as DepartureNotificationHistory
        ).items;
      expect(
        (await post(path + '/complete', { ...body, returned: false })).status,
      ).toBe(409);
      expect(await notices()).toHaveLength(0);
      body.completionRevision = await revision();
      expect((await post(path + '/complete', body)).status).toBe(204);
      expect(await notices()).toHaveLength(3);
      await historyUntil(path + '/notifications', (rows) =>
        rows.every((row) => row.status === 'sent'),
      );
      const detail = (headers: Record<string, string>) =>
        fetch(base + '/account/bookings/' + linked.id + '?locale=vi', {
          headers,
        });
      const owner = { 'x-test-actor': 'customer-a' };
      expect((await detail({ 'x-test-unauthenticated': '1' })).status).toBe(
        401,
      );
      expect((await detail({ 'x-test-actor': 'customer-b' })).status).toBe(404);
      expect(await (await detail(owner)).json()).toMatchObject({
        canReview: true,
      });

      expect(
        (await post(path + '/reopen-completion', { reason: 'Correct time' }))
          .status,
      ).toBe(204);
      expect(await (await detail(owner)).json()).toMatchObject({
        canReview: false,
      });
      body.completionRevision = await revision();
      expect((await post(path + '/complete', body)).status).toBe(204);
      expect(await notices()).toHaveLength(3);

      const emails = reminderEmails().filter(
        (mail) =>
          mail.subject.includes('Cảm ơn') || mail.subject.includes('Thank you'),
      );
      expect(emails).toHaveLength(3);

      const secondMail = emails.find((mail) =>
        mail.subject.includes(second.code),
      );
      expect(secondMail?.to).toBe('other-contact@example.com');
      expect(secondMail?.html).toContain('Review your trip');
      expect(secondMail?.text).toContain(
        '/en/account/bookings/' + second.id + '#review',
      );

      const linkedMail = emails.find((mail) =>
        mail.subject.includes(linked.code),
      );
      const linkedText = linkedMail?.text;
      const reviewUrl =
        delivery.origin + '/vi/account/bookings/' + linked.id + '#review';
      expect(linkedMail?.to).toBe(fixture.body.email);
      expect(linkedText).toContain(reviewUrl);
      expect(linkedMail?.html).toContain('href="' + reviewUrl + '"');
      expect(linkedMail?.html).toContain('Đánh giá hành trình');
      expect(linkedText).toContain('/contacts');
      expect(linkedText).toContain('2029');
      expect(linkedText).toContain('mountain-tour');
      expect(
        emails.find((mail) => mail.subject.includes(manual.code))?.to,
      ).toEqual('guest@example.com');
      expect(
        emails.find((mail) => mail.subject.includes(manual.code))?.text,
      ).not.toContain('/account/');
      expect(
        emails.find((mail) => mail.subject.includes(manual.code))?.html,
      ).toBeUndefined();

      if (inbox) {
        const invites = async (user: string) =>
          (await inbox.list(base, user, { type: 'TOUR_REVIEW_INVITATION' }))
            .items;
        await waitForKafka(
          async () => (await invites('customer-a')).length > 0,
          10000,
        );

        expect(await invites('customer-a')).toMatchObject([
          {
            target: { kind: 'CUSTOMER_BOOKING', id: linked.id },
            data: { bookingCode: linked.code },
          },
        ]);
        expect(await invites('customer-b')).toHaveLength(0);
      }
    }, 30000);

    it('keeps historical bookings reviewable without adding invitations to pending thank-you emails', async () => {
      const departureId = await fixture.departure(8);
      const owner = 'historical-owner';
      const booking = await confirmed({ departureId, customerUserId: owner });

      await fixture.postgres.query(
        "UPDATE departures SET operation_status='completed',status='closed' WHERE id=$1",
        [departureId],
      );
      await fixture.postgres.query(
        `INSERT INTO departure_attendance(id,departure_id,booking_id,row_key,status,actor_user_id,occurred_at)
        VALUES(gen_random_uuid(),$1,$2,'a','present','staff',now())`,
        [departureId, booking.id],
      );
      await fixture.postgres.query(
        `INSERT INTO departure_notifications(id,departure_id,departure_code,booking_id,booking_code,kind,
          meeting_revision,fingerprint,note,recipient,subject,body,actor_user_id,process_id,status,requested_at)
        VALUES(gen_random_uuid(),$1,'KH-001',$2,$3,'thank_you',0,'','','','','','staff',$4,'pending',now())`,
        [departureId, booking.id, booking.code, randomUUID()],
      );

      const detail = await fetch(
        base + '/account/bookings/' + booking.id + '?locale=vi',
        {
          headers: { 'x-test-actor': owner },
        },
      );
      expect(await detail.json()).toMatchObject({ canReview: true });
      await historyUntil(
        departuresPath(departureId) + '/notifications',
        (rows) => rows.some((row) => row.status === 'sent'),
      );

      const legacy = reminderEmails().find((mail) =>
        mail.subject.includes(booking.code),
      );
      expect(legacy?.text).toContain('/account/bookings/' + booking.id);
      expect(legacy?.text).not.toContain('#review');
      expect(legacy?.html).toBeUndefined();

      if (inbox) {
        expect(
          (await inbox.list(base, owner, { type: 'TOUR_REVIEW_INVITATION' }))
            .items,
        ).toHaveLength(0);
      }
    }, 15000);

    function reminderEmails() {
      return [...delivery.emails.values()].filter(({ idempotencyKey }) =>
        idempotencyKey.startsWith('departure-notification/'),
      );
    }

    it('sends one cancellation per affected booking and flags missing addresses', async () => {
      const departureId = await fixture.departure(24, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId);
      const linked = await confirmed({
        departureId,
        customerUserId: 'customer-a',
      });
      const collectionId = randomUUID();

      await fixture.postgres.query(
        `INSERT INTO booking_collections (id,booking_id,amount,payment_type,created_by,created_at,idempotency_key,fingerprint)
VALUES ($1,$2,3000000,'deposit','staff',now(),$3,'')`,
        [collectionId, linked.id, randomUUID()],
      );
      await fixture.postgres.query(
        `INSERT INTO booking_receipts (collection_id,payment_id,transaction_id,status_version,voided)
VALUES ($1,$2,$3,1,false)`,
        [collectionId, randomUUID(), randomUUID()],
      );

      const missing = await confirmed({
        departureId,
        email: undefined,
        phoneNumber: phone,
      });
      const held = (await (
        await fixture.create({ ...fixture.body, departureId })
      ).json()) as Booking;
      const { impactRevision } = (await (
        await fetch(base + path + '/cancellation')
      ).json()) as CancellationImpact;
      expect(
        (
          await post(path + '/cancel', {
            impactRevision,
            reason: 'weather',
            explanation: 'Storm',
            internalNote: 'Private note',
          })
        ).status,
      ).toBe(204);
      const items = await historyUntil(
        path + '/notifications',
        (rows) =>
          rows.length === 3 && rows.every((row) => row.status !== 'pending'),
      );
      expect(items).toContainEqual(
        expect.objectContaining({
          bookingCode: missing.code,
          status: 'failed',
          kind: 'departure_cancelled',
        }),
      );
      const emails = reminderEmails().filter((mail) =>
        mail.text?.includes('Storm'),
      );
      expect(emails).toHaveLength(2);
      expect(
        emails.find((mail) => mail.subject.endsWith(linked.code))?.text,
      ).toContain('/account/bookings/' + linked.id);
      expect(
        emails.find((mail) => mail.subject.endsWith(held.code))?.text,
      ).toContain('đặt lại');
      expect(
        emails.find((mail) => mail.subject.endsWith(linked.code))?.text,
      ).toContain('nhận lại toàn bộ');
      expect(JSON.stringify(emails)).not.toContain('VND');
      expect(JSON.stringify(emails)).not.toContain('Private note');
    }, 20000);

    it('completes cancellation during a Notification outage and delivers each queued email once after recovery', async () => {
      const departureId = await fixture.departure(24, '2029-12-08');
      const path = departuresPath(departureId);
      const linked = await confirmed({
        departureId,
        customerUserId: 'customer-a',
        email: undefined,
        phoneNumber: phone,
      });
      const held = (await (
        await fixture.create({ ...fixture.body, departureId })
      ).json()) as Booking;
      const { impactRevision } = (await (
        await fetch(base + path + '/cancellation')
      ).json()) as CancellationImpact;
      const attempts = new Set<string>();
      const orders = [linked, held];
      const emails = () =>
        reminderEmails().filter((mail) =>
          orders.some((order) => mail.subject.endsWith(order.code)),
        );

      for (const order of orders) {
        outages.set(order.code, () => {
          attempts.add(order.code);

          return new ServiceUnavailableException();
        });
      }

      await fixture.stopSagaWorker();

      try {
        const response = await post(path + '/cancel', {
          impactRevision,
          reason: 'weather',
          explanation: 'Storm warning',
        });

        expect(response.status).toBe(204);
        const cancellation = await fixture.activeCancellation(departureId);

        await fixture.runAnotherSagaWorker();
        await fixture.runAnotherSagaWorker();
        await fixture.runAnotherSagaWorker();
        await waitForKafka(() => attempts.size === 2);

        expect(await cancellation.parent()).toMatchObject({
          status: 'succeeded',
          pendingChildren: 0,
        });
        expect(emails()).toHaveLength(0);
      } finally {
        for (const order of orders) {
          outages.delete(order.code);
        }

        base = await fixture.restart();
      }

      await historyUntil(
        path + '/notifications',
        (items) =>
          items.length === 2 && items.every((row) => row.status === 'sent'),
      );
      expect(emails()).toHaveLength(2);
      expect(
        emails().find((mail) => mail.subject.endsWith(held.code))?.to,
      ).toBe(fixture.body.email);
      expect(
        emails().find((mail) => mail.subject.endsWith(linked.code))?.to,
      ).toBe(delivery.accountEmail);
    }, 20_000);

    it('retries failed cancellation emails in bulk with edit permission only', async () => {
      const departureId = await fixture.departure(24, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId);
      await confirmed({ departureId });
      const failed = await confirmed({
        departureId,
        email: undefined,
        phoneNumber: phone,
        customerUserId: 'customer-a',
      });
      outages.set(failed.code, () => new BadRequestException());
      const { impactRevision } = (await (
        await fetch(base + path + '/cancellation')
      ).json()) as CancellationImpact;
      expect(
        (
          await post(path + '/cancel', {
            impactRevision,
            reason: 'weather',
            explanation: 'Heavy rain',
          })
        ).status,
      ).toBe(204);
      const history = path + '/notifications';
      await historyUntil(
        history,
        (rows) =>
          rows.length === 2 &&
          rows.some((row) => row.status === 'failed') &&
          rows.some((row) => row.status === 'sent'),
      );
      outages.delete(failed.code);
      const retry = history + '/retry-cancellations';
      const input = { requestId: randomUUID() };
      expect((await post(retry, input, { 'x-view-only': '1' })).status).toBe(
        403,
      );
      expect(
        await (await post(retry, input, { 'x-edit-only': '1' })).json(),
      ).toMatchObject({ queued: 1 });
      await historyUntil(
        history,
        (rows) =>
          rows.length === 2 && rows.every((row) => row.status === 'sent'),
      );
      expect(
        await (await post(retry, { requestId: randomUUID() })).json(),
      ).toMatchObject({ queued: 0 });
      expect(
        reminderEmails().filter((mail) => mail.text?.includes('Heavy rain')),
      ).toHaveLength(2);
    }, 20000);

    it('combines an approved cancellation and separately confirms the original departure for an incoming change', async () => {
      const departureId = await fixture.departure(24, '2029-12-08');
      const path = departuresPath(departureId);
      const owner = { 'x-test-actor': 'customer-a' };
      const linked = await confirmed({
        departureId,
        customerUserId: 'customer-a',
      });
      const incoming = await confirmed({
        departureId: await fixture.departure(10, '2029-12-10'),
        customerUserId: 'customer-a',
      });

      expect(
        (
          await post(
            '/account/bookings/' + linked.id + '/cancellation-request',
            { reason: 'customer_requested' },
            owner,
          )
        ).status,
      ).toBe(201);
      expect(
        (
          await post(
            '/account/bookings/' + incoming.id + '/departure-change-request',
            {
              departureId,
              expectedDepartureDate: '2029-12-08',
              expectedTotalVnd: 15800000,
              expectedPriceDifferenceVnd: 0,
            },
            owner,
          )
        ).status,
      ).toBe(201);

      const { impactRevision } = (await (
        await fetch(base + path + '/cancellation')
      ).json()) as CancellationImpact;

      expect(
        (
          await post(path + '/cancel', {
            impactRevision,
            reason: 'weather',
            explanation: 'Snowfall',
          })
        ).status,
      ).toBe(204);
      await historyUntil(
        path + '/notifications',
        (rows) => rows.length === 1 && rows[0].status === 'sent',
      );
      const emails = () =>
        [...delivery.emails.values()].filter((mail) =>
          mail.text?.includes('Snowfall'),
        );
      const deadline = Date.now() + 6000;

      while (emails().length < 2 && Date.now() < deadline) {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      expect(emails()).toHaveLength(2);
      expect(
        emails().find((mail) => mail.subject.includes(linked.code))?.text,
      ).toContain('đã được chấp thuận');
      expect(
        emails().find((mail) => mail.subject.includes(incoming.code))?.text,
      ).toContain('được giữ nguyên');
    }, 20000);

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

    it('uses the saved meeting point for booking details and an English reminder with Vietnamese directions', async () => {
      const departureId = await fixture.departure(16, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId) + '/notifications';
      const point = {
        nameVi: 'Ga trung tâm',
        nameEn: 'Central Station',
        directionsVi: 'Qua cổng phía Tây',
        address: meeting.address,
        mapsUrl: 'https://maps.app.goo.gl/station',
        active: true,
      };
      const created = await post('/meeting-points', point);
      expect(created.status).toBe(201);
      const { id } = (await created.json()) as { id: string };
      const schedule = {
        date: meeting.date,
        time: meeting.time,
        contactPhone: phone,
        notes: 'Bring ID',
      };
      const selection = { ...schedule, meetingPointId: id };
      await updateMeeting(departureId, selection);

      const owner = 'customer-a';
      const booked = await post(
        '/bookings?locale=en',
        { ...fixture.body, departureId, customerUserId: owner },
        { 'Idempotency-Key': randomUUID() },
      );
      expect(booked.status).toBe(201);
      const booking = (await booked.json()) as Booking;
      expect(
        (await post('/bookings/' + booking.id + '/confirm', {})).status,
      ).toBe(201);

      const latest = {
        ...point,
        nameEn: 'North Station',
        directionsEn: 'Use west gate',
      };
      const edited = await fetch(base + '/meeting-points/' + id, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(latest),
      });
      expect(edited.status).toBe(200);
      const customer = async () =>
        (
          await fetch(base + '/account/bookings/' + booking.id + '?locale=en', {
            headers: { 'x-test-actor': owner },
          })
        ).json();
      const saved = {
        ...schedule,
        locationName: point.nameVi,
        locationNameEn: point.nameEn,
        directionsVi: point.directionsVi,
        address: point.address,
        mapsUrl: point.mapsUrl,
      };

      expect(await customer()).toMatchObject({ meeting: saved });
      expect(
        await (await fetch(base + '/bookings/' + booking.id)).json(),
      ).toMatchObject({ meeting: saved });
      expect(await (await fetch(base + path)).json()).toEqual({ items: [] });

      const [reminder] = await preview(path);

      expect(reminder?.subject).toContain('Departure reminder');
      expect(reminder?.text).toContain(point.nameEn);
      expect(reminder?.text).not.toContain(point.nameVi);
      expect(reminder?.text).not.toContain(latest.nameEn);

      for (const value of [
        point.directionsVi,
        point.mapsUrl,
        point.address,
        phone,
        schedule.notes,
        schedule.time,
      ]) {
        expect(reminder?.text).toContain(value);
      }

      const response = await post(path, {
        requestId: randomUUID(),
        note,
        selections: [
          { bookingId: booking.id, previewKey: reminder?.previewKey },
        ],
      });
      expect(response.status).toBe(201);
      const sent = await historyUntil(path, (rows) =>
        rows.some(({ status }) => status === 'sent'),
      );

      expect(sent).toEqual([
        expect.objectContaining({
          kind: 'manual_reminder',
          bookingCode: booking.code,
          recipient: fixture.body.email,
        }),
      ]);
      expect(
        reminderEmails().find(({ subject }) => subject === reminder?.subject),
      ).toMatchObject({
        text: reminder?.text,
      });

      expect(
        await updateMeeting(departureId, {
          ...selection,
          reapplyMeetingPoint: true,
        }),
      ).toMatchObject({ meetingScheduleChanged: true });

      const updated = {
        ...saved,
        locationNameEn: latest.nameEn,
        directionsEn: latest.directionsEn,
      };
      const [change] = await preview(path, 'meeting_change');

      expect(change?.text).toContain(latest.nameEn);
      expect(change?.text).toContain(latest.directionsEn);
      expect(change?.text).not.toContain(point.directionsVi);
      expect(await customer()).toMatchObject({ meeting: updated });
      expect(await (await fetch(base + path)).json()).toEqual({ items: sent });

      await fixture.postgres.query(
        "UPDATE departures SET operation_status = 'departed', status = 'closed' WHERE id = $1",
        [departureId],
      );
      const rejected = await fetch(
        base + departuresPath(departureId) + '/meeting',
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...selection, time: '19:00' }),
        },
      );

      expect(rejected.status).toBe(409);
      expect(await rejected.text()).toContain('DEPARTURE_ALREADY_DEPARTED');
      expect(await customer()).toMatchObject({ meeting: updated });
      expect(await (await fetch(base + path)).json()).toEqual({ items: sent });
    }, 20_000);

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

      const latest = {
        ...initialChange,
        address: '42 Station Square',
        directionsVi: 'Bên cạnh quầy vé',
        directionsEn: 'Next to the ticket desk',
      };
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
      expect(current.text).toContain(latest.directionsVi);
      expect(current.text).not.toContain(latest.directionsEn);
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

    it('sends the edited email only to its booking and skips an identical repeat', async () => {
      const departureId = await fixture.departure(24, '2029-12-08', 1000, 0);
      const path = departuresPath(departureId) + '/notifications';
      await updateMeeting(departureId);
      const first = await confirmed({ departureId });
      const second = await confirmed({ departureId });
      const items = await preview(path);
      const firstEmail = items.find(({ bookingId }) => bookingId === first.id);
      const secondEmail = items.find(
        ({ bookingId }) => bookingId === second.id,
      );

      if (!firstEmail || !secondEmail) {
        throw new Error('Expected an email template for each booking');
      }

      const subject = `Meeting instructions for ${first.code}`;
      const text = 'Meet our guide beside the main entrance.';
      const selections = [
        {
          bookingId: first.id,
          previewKey: firstEmail.previewKey,
          subject,
          text,
        },
        { bookingId: second.id, previewKey: secondEmail.previewKey },
      ];

      const invalid = await post(path, {
        requestId: randomUUID(),
        note,
        selections: [{ ...selections[0], subject: ' \n ' }],
      });
      expect(invalid.status).toBe(400);

      const sent = await post(path, {
        requestId: randomUUID(),
        note,
        selections,
      });
      expect(sent.status).toBe(201);
      expect(await sent.json()).toEqual({ queued: 2 });
      const history = await historyUntil(
        path,
        (rows) => rows.filter(({ status }) => status === 'sent').length === 2,
      );
      const delivered = (code: string) => {
        const notificationId = history.find(
          ({ bookingCode }) => bookingCode === code,
        )?.id;

        return reminderEmails().find(
          ({ idempotencyKey }) =>
            idempotencyKey === 'departure-notification/' + notificationId,
        );
      };
      expect(delivered(first.code)).toMatchObject({ subject, text });
      expect(delivered(second.code)).toMatchObject({
        subject: secondEmail.subject,
        text: secondEmail.text,
      });

      const repeated = await post(path, {
        requestId: randomUUID(),
        note,
        selections: [selections[0]],
      });
      expect(repeated.status).toBe(201);
      expect(await repeated.json()).toEqual({ queued: 0 });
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

      const linkedMeeting = {
        ...meeting,
        address: '3 Station Square',
        directionsVi: 'Cổng chính',
      };
      const created = await post('/meeting-points', {
        nameVi: linkedMeeting.locationName,
        address: linkedMeeting.address,
        directionsVi: linkedMeeting.directionsVi,
        active: true,
      });
      expect(created.status).toBe(201);
      const point = (await created.json()) as { id: string };

      await updateMeeting(departureId, {
        ...linkedMeeting,
        meetingPointId: point.id,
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
      expect(await updateMeeting(departureId, linkedMeeting)).toMatchObject({
        meetingScheduleChanged: false,
      });
      const afterUnlink = await fetch(base + path);
      const pending =
        (await afterUnlink.json()) as DepartureNotificationHistory;

      expect(pending.items).toContainEqual(
        expect.objectContaining({
          bookingCode: failed.code,
          status: 'pending',
        }),
      );
      expect(await preview(path)).toContainEqual(
        expect.objectContaining({ bookingId: failed.id, state: 'duplicate' }),
      );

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
      ).toHaveLength(5);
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
