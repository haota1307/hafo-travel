import { randomUUID } from 'node:crypto';

import { getRepositoryToken } from '@nestjs/typeorm';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { RedisProvider } from '@common/configuration/redis.config';
import { InquiryEntity } from '@common/entities/inquiry.entity';
import type {
  Booking,
  BookingListResponse,
  BookingHistoryList,
} from '@common/interfaces/grpc/booking/v1/booking';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';

import { InquiryController as InquiryHttpController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { createBookingDelivery } from '@bff/test/fixtures/booking-audit.fixture';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { InquiryController } from '@booking/inquiry/controllers/inquiry.controller';
import { InquiryRepository } from '@booking/inquiry/repositories/inquiry.repository';
import { InquiryService } from '@booking/inquiry/services/inquiry.service';
import { bookingInquiryMigrations } from '@booking/test/booking-migrations';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const testAudit = mongoUri ? it : it.skip;

describePostgres('bookings linked to inquiries over BFF HTTP', () => {
  const fixture = bookingFixture({
    entities: [InquiryEntity],
    migrations: bookingInquiryMigrations,
  });
  const { postgres, body, create, departure } = fixture;
  let base: string;
  const now = new Date('2029-12-01T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();

    base = await fixture.start({
      now: () => now,
      permissions: (request) => [
        ...(request.get('x-test-no-inquiry')
          ? []
          : ['UI:dashboard/inquiries', 'inquiry.get_all']),
        ...(request.get('x-test-no-related')
          ? []
          : ['tour.get_all', 'departure.get_all']),
        ...(request.get('x-test-no-ui') ? [] : ['UI:dashboard/bookings']),
        ...(request.get('x-test-no-read') ? [] : ['booking.get_all']),
        ...(request.get('x-test-read-only')
          ? []
          : [
              'booking.create',
              'booking.update',
              'booking.adjust_price',
              'booking.change_departure',
            ]),
      ],
      rpc: {
        controllers: [InquiryController],
        providers: [
          InquiryService,
          InquiryRepository,
          {
            provide: getRepositoryToken(InquiryEntity),
            useValue: postgres.getRepository(InquiryEntity),
          },
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      http: {
        controllers: [InquiryHttpController],
        providers: [
          InquiryCooldownService,
          {
            provide: RedisProvider,
            useValue: { createClient: () => ({ quit: async () => undefined }) },
          },
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function read<TResult = BookingListResponse>(path: string) {
    const response = await fetch(`${base}/bookings${path}`);

    expect(response.status).toBe(200);

    return response.json() as Promise<TResult>;
  }

  async function inquiryStatus(id: string) {
    const response = await fetch(`${base}/inquiries/${id}`);

    expect(response.status).toBe(200);

    return ((await response.json()) as { status: string }).status;
  }

  it('creates two linked bookings, closes the inquiry and keeps reverse lookup in both locales', async () => {
    const inquiryId = randomUUID();

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );

    const first = await create({ ...body, inquiryId });

    expect(first.status).toBe(201);

    const saved = (await first.json()) as Booking;

    expect(saved).toMatchObject({ inquiryId });
    expect(await inquiryStatus(inquiryId)).toBe('closed');

    const second = await create({ ...body, inquiryId });

    expect(second.status).toBe(201);

    const other = (await second.json()) as Booking;

    await postgres.query(
      "UPDATE bookings SET status = 'cancelled' WHERE id = $1",
      [saved.id],
    );

    expect(await inquiryStatus(inquiryId)).toBe('closed');

    for (const locale of ['vi', 'en']) {
      const linked = await read<BookingListResponse>(
        `?locale=${locale}&inquiryId=${inquiryId}`,
      );

      expect(linked.total).toBe(2);
      expect(linked.items.map(({ code }) => code)).toEqual([
        other.code,
        saved.code,
      ]);
      expect(
        await read<Booking>(`/${saved.id}?locale=${locale}`),
      ).toMatchObject({ inquiryId });
    }
  });

  it('rejects missing related permissions and insufficient seats without changing the inquiry', async () => {
    const inquiryId = randomUUID();
    const smallDeparture = await departure(1);

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );

    for (const header of [
      'x-test-no-inquiry',
      'x-test-no-related',
      'x-test-read-only',
    ]) {
      const denied = await create({ ...body, inquiryId }, { [header]: '1' });

      expect(denied.status).toBe(403);
    }

    expect(await inquiryStatus(inquiryId)).toBe('new');

    const full = await create({
      ...body,
      departureId: smallDeparture,
      inquiryId,
    });

    expect(full.status).toBe(409);
    expect(await inquiryStatus(inquiryId)).toBe('new');
    expect(
      (await read<BookingListResponse>(`?inquiryId=${inquiryId}`)).total,
    ).toBe(0);
  });

  it('rolls back the booking, inquiry and pending event if the closure cannot be recorded', async () => {
    const inquiryId = randomUUID();
    const processId = randomUUID();

    await postgres.query(
      "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
      [inquiryId],
    );
    await postgres.query(
      "ALTER TABLE audit_outbox ADD CONSTRAINT fail_close CHECK(event->>'action' <> 'inquiry.update') NOT VALID",
    );

    try {
      const response = await create(
        { ...body, inquiryId, departureId: await departure() },
        { 'x-test-process': processId },
      );

      expect(response.status).toBe(500);
      expect(await inquiryStatus(inquiryId)).toBe('new');
      expect((await read(`?inquiryId=${inquiryId}`)).total).toBe(0);
      expect(
        await postgres.query(
          "SELECT event_id FROM audit_outbox WHERE event->>'processId'=$1",
          [processId],
        ),
      ).toHaveLength(0);
    } finally {
      await postgres.query(
        'ALTER TABLE audit_outbox DROP CONSTRAINT fail_close',
      );
    }
  });

  testAudit(
    'finds booking creation and edits by stable code and correlates only the first inquiry closure',
    async () => {
      const history = new AuditHistoryFixture(mongoUri);
      const inquiryId = randomUUID();
      const processId = randomUUID();
      const input = { ...body, departureId: await departure(20) };
      const headers = {
        'Idempotency-Key': randomUUID(),
        'x-test-process': processId,
      };

      await postgres.query(
        "INSERT INTO inquiries (id, name, email) VALUES ($1, 'Consultation guest', 'guest@example.com')",
        [inquiryId],
      );

      const direct = (await (await create(input)).json()) as Booking;
      const linked = (await (
        await create({ ...input, inquiryId }, headers)
      ).json()) as Booking;

      expect(
        await (await create({ ...input, inquiryId }, headers)).json(),
      ).toMatchObject({ id: linked.id });

      const other = (await (
        await create({ ...input, inquiryId })
      ).json()) as Booking;

      const pending = await postgres.query(
        "SELECT event FROM audit_outbox WHERE event->>'processId'=$1",
        [processId],
      );

      expect(pending).toHaveLength(2);
      expect(JSON.stringify(pending)).not.toMatch(
        /Nguyễn An|an@example|Liên hệ|Consultation guest|guest@example/,
      );

      const edited = (await (await create(input)).json()) as Booking;

      const edit = async (
        path: string,
        payload: object,
        expectedStatus = 201,
      ) => {
        const processId = randomUUID();
        const response = await fetch(
          base + '/bookings/' + edited.id + '/' + path + '?locale=vi',
          {
            method: ['counts', 'passengers'].includes(path) ? 'PATCH' : 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-test-process': processId,
              'x-test-actor': 'booking-editor',
            },
            body: JSON.stringify(payload),
          },
        );

        expect(response.status).toBe(expectedStatus);

        return processId;
      };

      const contact = {
        name: 'Private contact',
        email: body.email,
        note: body.note,
      };

      await postgres.query(
        "ALTER TABLE audit_outbox ADD CONSTRAINT fail_edit CHECK(event->>'action' <> 'booking.contact') NOT VALID",
      );

      try {
        await edit('contact', contact, 500);

        expect((await read<Booking>('/' + edited.id + '?locale=vi')).name).toBe(
          edited.name,
        );
      } finally {
        await postgres.query(
          'ALTER TABLE audit_outbox DROP CONSTRAINT fail_edit',
        );
      }

      const contactId = await edit('contact', contact);
      await edit('contact', contact);

      const passengers = {
        passengers: [
          {
            name: 'Private passenger',
            ageGroup: 'adult',
            note: 'Private message',
          },
        ],
      };
      const passengerEditId = await edit('passengers', passengers, 200);
      const saved = await read<Booking>('/' + edited.id + '?locale=vi');
      const passengerId = saved.passengers[0].id;

      expect(passengerId).toEqual(expect.any(String));

      const unchanged = [{ ...passengers.passengers[0], id: passengerId }];

      await edit('passengers', { passengers: unchanged }, 200);

      const countsId = await edit(
        'counts',
        { adultCount: 3, childCount: 1, infantCount: 1 },
        200,
      );
      const priceId = await edit('adjust-price', {
        discountVnd: 123456,
        discountReason: 'Private discount',
      });
      await edit('change-departure', { departureId: await departure(1) }, 409);

      const destination = await departure(10, '2030-02-15');
      const moveId = await edit('change-departure', {
        departureId: destination,
        reason: 'Private reason',
      });
      await edit('change-departure', { departureId: destination });

      for (const locale of ['vi', 'en']) {
        expect(
          await read<Booking>('/' + edited.id + '?locale=' + locale),
        ).toMatchObject({
          code: edited.code,
          departureId: destination,
          name: contact.name,
          adultCount: 3,
          discountVnd: 123456,
          passengers: unchanged,
        });
        const local = await read<BookingHistoryList>(
          '/' + edited.id + '/history?locale=' + locale,
        );
        expect(local.items.map((item) => item.action)).toEqual(
          expect.arrayContaining([
            'contact_updated',
            'passengers_updated',
            'counts_updated',
            'price_adjusted',
            'departure_changed',
          ]),
        );
        expect(JSON.stringify(local)).toContain('Private passenger');
      }

      const delivery = await createBookingDelivery(postgres);

      try {
        await history.start();
        await delivery.init();
        await waitForKafka(
          async () =>
            (await postgres.query('SELECT event_id FROM audit_outbox'))
              .length === 0,
          30000,
        );

        for (const saved of [direct, linked, other]) {
          const events = await history.events(saved.code);

          expect(events).toHaveLength(1);
          expect(events[0]).toMatchObject({
            action: 'booking.create',
            actor: { type: 'staff', userId: 'booking-staff' },
            target: { type: 'booking', id: saved.id, code: saved.code },
            occurredAt: saved.createdAt,
          });
          expect(await history.events(events[0].processId)).toHaveLength(
            saved === linked ? 2 : 1,
          );
        }

        const edits = await history.events(edited.code);

        expect(edits).toHaveLength(6);

        for (const [processId, action, fields] of [
          [contactId, 'booking.contact', [{ name: 'name' }]],
          [passengerEditId, 'booking.passengers', [{ name: 'passengers' }]],
          [
            countsId,
            'booking.counts',
            [
              { name: 'adultCount', before: '2', after: '3' },
              { name: 'totalVnd' },
            ],
          ],
          [
            priceId,
            'booking.price',
            [
              { name: 'discountVnd' },
              { name: 'discountReason' },
              { name: 'totalVnd' },
            ],
          ],
          [
            moveId,
            'booking.departure',
            [
              {
                name: 'departureCode',
                before: edited.departureCode,
                after: (await read<Booking>('/' + edited.id + '?locale=vi'))
                  .departureCode,
              },
              {
                name: 'departureDate',
                before: '2030-01-12',
                after: '2030-02-15',
              },
            ],
          ],
        ] as const) {
          expect(
            edits.find((event) => event.processId === processId),
          ).toMatchObject({
            action,
            actor: { type: 'staff', userId: 'booking-editor' },
            target: { type: 'booking', id: edited.id, code: edited.code },
            occurredAt: now.toISOString(),
            changes: { details: { fields } },
          });
        }

        expect(JSON.stringify(edits)).not.toMatch(
          /Private|an@example|"123456"/,
        );

        const pair = await history.events(processId);

        expect(pair).toHaveLength(2);
        expect(pair[0].eventId).not.toEqual(pair[1].eventId);
        expect(pair).toContainEqual(
          expect.objectContaining({
            action: 'booking.create',
            target: expect.objectContaining({ id: linked.id }),
          }),
        );
        expect(pair).toContainEqual(
          expect.objectContaining({
            action: 'inquiry.update',
            target: expect.objectContaining({ id: inquiryId }),
            changes: expect.objectContaining({
              details: {
                fields: [{ name: 'status', before: 'new', after: 'closed' }],
              },
            }),
          }),
        );
        expect(JSON.stringify(pair)).not.toMatch(
          /Nguyễn An|an@example|Liên hệ|Consultation guest|guest@example/,
        );
        expect(await history.events(inquiryId)).toHaveLength(1);
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});
