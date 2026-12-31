import { randomInt, randomUUID } from 'node:crypto';
import { createServer, type AddressInfo } from 'node:net';
import { setTimeout } from 'node:timers/promises';

import {
  Module,
  type INestApplication,
  type INestMicroservice,
  ValidationPipe,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ClientGrpcProxy, type GrpcOptions } from '@nestjs/microservices';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { of } from 'rxjs';
import { DataSource, type QueryRunner } from 'typeorm';

import type { AuditEvent } from '@common/interfaces/grpc/audit/v1/audit';
import { PostgresAuditModule } from '@common/audit-delivery/postgres.module';
import { waitForKafka } from '@common/kafka-test/kafka-fixture';
import { auditKafkaModule } from '@bff/test/audit-kafka-fixture';
import { AuditHistoryFixture } from '@bff/test/audit-history-fixture';
import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { PermissionGuard } from '@common/guards/permissions.guard';
import { GrpcLoggingInterceptor } from '@common/interceptors/grpc-logging.interceptor';
import type {
  AgePolicy,
  AgePolicyList,
  Destination,
  DestinationList,
  MeetingPoint,
  MeetingPointList,
  TourDetail,
  TourListResponse,
} from '@common/interfaces/grpc/booking/v1/booking';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';

import { ToursController } from '@bff/booking/controllers/tours.controller';
import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import { AgePoliciesController } from '@bff/booking/controllers/age-policies.controller';
import { DestinationsController } from '@bff/booking/controllers/destinations.controller';
import { MeetingPointsController } from '@bff/booking/controllers/meeting-points.controller';
import { AgePolicyController } from '@booking/catalog/controllers/age-policy.controller';
import { DestinationController } from '@booking/catalog/controllers/destination.controller';
import { MeetingPointController } from '@booking/catalog/controllers/meeting-point.controller';
import { AgePolicyRepository } from '@booking/catalog/repositories/age-policy.repository';
import { DestinationRepository } from '@booking/catalog/repositories/destination.repository';
import { MeetingPointRepository } from '@booking/catalog/repositories/meeting-point.repository';
import { AgePolicyService } from '@booking/catalog/services/age-policy.service';
import { DestinationService } from '@booking/catalog/services/destination.service';
import { MeetingPointService } from '@booking/catalog/services/meeting-point.service';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';
import { BookingClock } from '@booking/common/booking-clock';

import { bookingCreateMigrations } from '@booking/test/booking-migrations';

jest.mock(
  '@common/audit-delivery/topics',
  () => jest.requireActual('@bff/test/audit-kafka-fixture').topics,
);

@Module({})
class DatabaseModule {}

const mongoUri = process.env['OUTBOX_TEST_MONGODB_URL'] ?? '';
const testAudit = mongoUri ? it : it.skip;
const databaseUrl = process.env['BOOKING_TEST_DATABASE_URL'];
const describePostgres = databaseUrl ? describe : describe.skip;

function freePort(): Promise<number> {
  const server = createServer();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;

      server.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}

describePostgres('tour creation over HTTP and Booking gRPC', () => {
  const schema = `tour_create_test_${randomUUID().replaceAll('-', '')}`;
  const root = new DataSource({ type: 'postgres', url: databaseUrl });
  const legacyTours = [randomUUID(), randomUUID(), randomUUID()];
  let legacyPublicId: number;

  class LegacyTourAges1796256000078 {
    async up(runner: QueryRunner) {
      for (const [index, id] of legacyTours.entries()) {
        const ages = [
          [null, null],
          [2, 12],
          [3, 10],
        ][index];
        const [{ publicId }]: { publicId: number }[] = await runner.query(
          `INSERT INTO tours(id,slug,child_min_age,adult_min_age)
           VALUES ($1,$2,$3,$4) RETURNING public_id AS "publicId"`,
          [id, 'legacy-itinerary-' + index, ...ages],
        );

        await runner.query(
          `INSERT INTO tour_locales(tour_id,locale,version,draft_page,published_page,published_at)
           VALUES ($1,'vi',1,$2,$2,now())`,
          [
            id,
            {
              title: 'Tour cũ',
              locationLabel: 'Dọc miền Trung',
              durationDays: 2,
            },
          ],
        );

        if (index === 0) {
          legacyPublicId = publicId;

          await runner.query(
            `INSERT INTO departures(id,tour_id,departure_date,capacity,price_vnd,child_price_vnd,infant_price_vnd,status)
             VALUES ($1,$2,'2099-01-10',10,100000,60000,20000,'open')`,
            [randomUUID(), id],
          );
        }
      }
    }
  }

  const postgres = new DataSource({
    type: 'postgres',
    url: databaseUrl,
    entities: [TourEntity, TourLocaleEntity],
    extra: { options: `-c search_path=${schema}` },
    migrations: [...bookingCreateMigrations, LegacyTourAges1796256000078],
  });
  let booking: INestMicroservice;
  let bff: INestApplication;
  let bookingClient: ClientGrpcProxy;
  let base: string;

  beforeAll(async () => {
    await root.initialize();
    await root.query(`CREATE SCHEMA "${schema}"`);
    await postgres.initialize();
    await postgres.runMigrations();

    const options = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE, {
      host: '127.0.0.1',
      port: await freePort(),
    });
    const rpcModule = await Test.createTestingModule({
      controllers: [
        CatalogController,
        AgePolicyController,
        DestinationController,
        MeetingPointController,
      ],
      providers: [
        AgePolicyRepository,
        DestinationRepository,
        MeetingPointRepository,
        AgePolicyService,
        DestinationService,
        MeetingPointService,
        CatalogService,
        CatalogRepository,
        TourMediaService,
        BookingClock,
        { provide: DataSource, useValue: postgres },
        {
          provide: GRPC_SERVICES.MEDIA_SERVICE,
          useValue: {
            getService: () => ({
              getMediaById: () =>
                of({
                  url: 'https://example.org/image.jpg',
                  width: 800,
                  height: 600,
                }),
            }),
          },
        },
      ],
    }).compile();

    booking = rpcModule.createNestMicroservice<GrpcOptions>({
      ...options,
      logger: false,
    });
    booking.useGlobalInterceptors(new GrpcLoggingInterceptor());
    await booking.listen();

    bookingClient = new ClientGrpcProxy(options.options);
    const httpModule = await Test.createTestingModule({
      controllers: [
        ToursController,
        AgePoliciesController,
        DestinationsController,
        MeetingPointsController,
        PublicToursController,
      ],
      providers: [
        { provide: GRPC_SERVICES.BOOKING_SERVICE, useValue: bookingClient },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: {
            getService: () => ({
              getPublicWebsitePage: () => of({ page: { blocks: [] } }),
            }),
          },
        },
      ],
    }).compile();

    bff = httpModule.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, response, next) => {
      const action = request.get('x-test-destination-action');
      const meetingAction = request.get('x-test-meeting-action');
      const policyAction = request.get('x-test-age-policy-action');

      Reflect.set(request, MetadataKeys.USER_DATA, {
        userId: request.get('x-test-actor') ?? 'tour-staff-a',
        permissions: [
          ...(request.get('x-test-catalog-only')
            ? []
            : [PERMISSION.UI_DASHBOARD_TOURS, PERMISSION.TOUR_GET_ALL]),
          ...(action
            ? [
                'UI:dashboard/catalogs',
                'destination.get_all',
                'destination.' + action,
              ]
            : []),
          ...(policyAction
            ? [
                PERMISSION.UI_DASHBOARD_CATALOGS,
                PERMISSION.AGE_POLICY_GET_ALL,
                ...(policyAction === 'view'
                  ? []
                  : ['age_policy.' + policyAction]),
              ]
            : []),
          ...(meetingAction
            ? [
                PERMISSION.UI_DASHBOARD_CATALOGS,
                PERMISSION.MEETING_POINT_GET_ALL,
                ...(meetingAction === 'view'
                  ? []
                  : ['meeting_point.' + meetingAction]),
              ]
            : []),
          ...(request.get('x-test-meeting-editor')
            ? [
                PERMISSION.UI_DASHBOARD_CATALOGS,
                PERMISSION.MEETING_POINT_GET_ALL,
                PERMISSION.MEETING_POINT_UPDATE,
              ]
            : []),
          ...(request.get('x-test-read-only')
            ? []
            : [
                PERMISSION.TOUR_CREATE,
                PERMISSION.TOUR_UPDATE,
                ...(request.get('x-test-editor-only')
                  ? []
                  : [PERMISSION.TOUR_PUBLISH]),
                PERMISSION.TOUR_DELETE,
              ]),
        ],
      });

      if (request.get('x-test-drop-response')) {
        response.end = (() => response.destroy()) as typeof response.end;
      }

      next();
    };
    bff.use(authenticate);
    bff.useGlobalGuards(new PermissionGuard(bff.get(Reflector)));
    bff.useGlobalPipes(new ValidationPipe({ transform: true }));
    await bff.listen(0, '127.0.0.1');
    base = await bff.getUrl();
  }, 60_000);

  afterAll(async () => {
    await bff?.close();
    bookingClient?.close();
    await booking?.close();

    if (postgres.isInitialized) {
      await postgres.destroy();
    }
    if (root.isInitialized) {
      await root.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
      await root.destroy();
    }
  }, 60_000);

  const policy = {
    name: 'Gia đình',
    childMinAge: 3,
    adultMinAge: 11,
    active: true,
  };

  function agePolicies(method: string, action: string, body?: object, id = '') {
    return fetch(base + '/age-policies' + (id ? '/' + id : ''), {
      method,
      headers: {
        'content-type': 'application/json',
        'x-test-catalog-only': 'true',
        'x-test-read-only': 'true',
        ...(action === 'meeting'
          ? { 'x-test-meeting-editor': 'true' }
          : { 'x-test-age-policy-action': action }),
      },
      body: JSON.stringify(body),
    });
  }

  async function reloadAgePolicy(id: string) {
    const res = await agePolicies('GET', 'view');
    const { items } = (await res.json()) as AgePolicyList;

    return items.find((item) => item.id === id);
  }

  async function defaultAgePolicies() {
    const res = await agePolicies('GET', 'view');
    const { items } = (await res.json()) as AgePolicyList;

    return items.filter((item) => item.isDefault);
  }

  it('starts with one active standard age policy as the default', async () => {
    expect(await defaultAgePolicies()).toMatchObject([
      { name: 'Tiêu chuẩn', childMinAge: 2, adultMinAge: 12, active: true },
    ]);
  });

  function makeDefault(id: string, action = 'update') {
    return agePolicies('PUT', action, undefined, id + '/default');
  }

  it('links only standard and missing legacy ages, preserving destination labels, prices and public privacy', async () => {
    const [standard] = await defaultAgePolicies();

    for (const [index, id] of legacyTours.entries()) {
      const response = await fetch(base + '/tours/' + id + '?locale=vi');
      const detail = await response.json();

      expect(detail).toMatchObject({
        page: { locationLabel: 'Dọc miền Trung' },
      });

      if (index === 2) {
        expect(detail).not.toHaveProperty('agePolicySource');
        expect(detail).toMatchObject({
          guestAgeRules: { childMinAge: 3, adultMinAge: 10 },
        });
      } else {
        expect(detail).toMatchObject({
          guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
          agePolicySource: { id: standard.id, name: 'Tiêu chuẩn' },
        });
      }
    }

    const result = await change(legacyTours[0] + '/guest-age-rules', {
      guestAgeRules: { childMinAge: 4, adultMinAge: 14 },
    });

    expect(result.status).toBe(200);

    const published = await fetch(
      base + '/public/tours/by-id/' + legacyPublicId + '?locale=vi',
    );
    const detail = await published.json();

    expect(detail).toMatchObject({
      guestAgeRules: { childMinAge: 4, adultMinAge: 14 },
      departures: [
        { priceVnd: 100000, childPriceVnd: 60000, infantPriceVnd: 20000 },
      ],
    });
    expect(JSON.stringify(detail)).not.toContain('Tiêu chuẩn');
    expect(detail).not.toHaveProperty('agePolicySource');
    expect(detail).not.toHaveProperty('currentAgePolicy');
  });

  it('applies the active default to new tours without changing saved ages in either language', async () => {
    const [standard] = await defaultAgePolicies();
    const { id } = await createForAudit('Existing itinerary');
    const input = { ...policy, name: 'Đi bộ', adultMinAge: 19 };
    const response = await agePolicies('POST', 'create', input);
    const selected = (await response.json()) as AgePolicy;

    expect((await makeDefault(selected.id)).status).toBe(200);

    try {
      const created = await create(undefined, 'Walking itinerary');

      expect(await created.json()).toMatchObject({
        guestAgeRules: { childMinAge: 3, adultMinAge: 19 },
        agePolicySource: { id: selected.id, name: input.name },
      });

      for (const locale of ['vi', 'en']) {
        const previous = await fetch(
          base + '/tours/' + id + '?locale=' + locale,
        );

        expect(await previous.json()).toMatchObject({
          guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
          agePolicySource: { id: standard.id, name: 'Tiêu chuẩn' },
        });
      }

      expect(
        (await change(id + '/guest-age-rules', { agePolicyId: selected.id }))
          .status,
      ).toBe(200);

      for (const locale of ['vi', 'en']) {
        const reset = await fetch(base + '/tours/' + id + '?locale=' + locale);

        expect(await reset.json()).toMatchObject({
          guestAgeRules: { childMinAge: 3, adultMinAge: 19 },
          agePolicySource: { id: selected.id },
        });
      }
    } finally {
      await makeDefault(standard.id);
    }
  });

  it('allows tour staff to select, customize and unlink policies while preserving their applied source', async () => {
    const input = { ...policy, name: 'Bơi lội', adultMinAge: 20 };
    const response = await agePolicies('POST', 'create', input);
    const selected = (await response.json()) as AgePolicy;
    const picker = () => fetch(base + '/tours/age-policies');
    const custom = { childMinAge: 4, adultMinAge: 18 };
    const selectedInput = { agePolicyId: selected.id };
    const createTour = (ages: object) =>
      change(
        '',
        { title: 'Swimming', durationDays: 1, locationLabel: 'Biển', ...ages },
        'POST',
      );

    expect(await (await picker()).json()).toMatchObject({
      items: expect.arrayContaining([selected]),
    });
    expect(
      (await fetch(base + '/age-policies', { method: 'POST' })).status,
    ).toBe(403);

    const independent = await createTour({ guestAgeRules: custom });
    const saved = await independent.json();

    expect(saved).toMatchObject({ guestAgeRules: custom });
    expect(saved).not.toHaveProperty('agePolicySource');

    const linked = await createTour({
      ...selectedInput,
      guestAgeRules: custom,
    });
    const details = (await linked.json()) as TourDetail;
    const id = details.tour?.id;

    if (!id) {
      throw new Error('Missing linked tour');
    }

    const path = id + '/guest-age-rules';
    const readTour = async () =>
      (await fetch(base + '/tours/' + id + '?locale=vi')).json();
    const expected = {
      guestAgeRules: custom,
      agePolicySource: {
        id: selected.id,
        name: input.name,
        childMinAge: 3,
        adultMinAge: 20,
      },
    };

    expect(details).toMatchObject(expected);
    expect(
      (await change(path, { guestAgeRules: null }, 'PATCH', true)).status,
    ).toBe(403);

    const updated = { ...input, adultMinAge: 15, active: false };

    expect(
      (await agePolicies('PUT', 'update', updated, selected.id)).status,
    ).toBe(200);
    expect(await readTour()).toMatchObject({
      ...expected,
      currentAgePolicy: { ...updated, id: selected.id },
    });
    expect(await (await picker()).text()).not.toContain(selected.id);
    expect((await createTour(selectedInput)).status).toBe(409);
    expect((await change(path, selectedInput)).status).toBe(409);

    const rejected = await agePolicies(
      'DELETE',
      'delete',
      undefined,
      selected.id,
    );

    expect(rejected.status).toBe(409);
    expect(await rejected.text()).toContain('AGE_POLICY_IN_USE');

    const guestAgeRules = { childMinAge: 6, adultMinAge: 14 };

    expect((await change(path, { guestAgeRules })).status).toBe(200);
    expect(await readTour()).toMatchObject({ ...expected, guestAgeRules });
    expect(
      (await change(path, { guestAgeRules, agePolicyId: null })).status,
    ).toBe(200);
    expect(await readTour()).not.toHaveProperty('agePolicySource');
    expect(
      (await agePolicies('DELETE', 'delete', undefined, selected.id)).status,
    ).toBe(200);

    const [standard] = await defaultAgePolicies();
    const reset = await change(path, { guestAgeRules: null });

    expect(await reset.json()).toMatchObject({
      guestAgeRules: { childMinAge: 2, adultMinAge: 12 },
      agePolicySource: { id: standard.id },
    });
  });

  it('counts customized tours and restricts age policy usage to authorized readers', async () => {
    const response = await agePolicies('POST', 'create', {
      ...policy,
      name: 'Du thuyền',
      adultMinAge: 22,
    });
    const { id } = (await response.json()) as AgePolicy;
    const first = await createForAudit('Cruise A');
    const second = await createForAudit('Cruise B');

    for (const tour of [first, second]) {
      expect(
        (await change(tour.id + '/guest-age-rules', { agePolicyId: id }))
          .status,
      ).toBe(200);
    }

    const guestAgeRules = { childMinAge: 5, adultMinAge: 17 };
    const customized = await change(first.id + '/guest-age-rules', {
      guestAgeRules,
    });

    expect(customized.status).toBe(200);
    expect(await reloadAgePolicy(id)).toMatchObject({ usageCount: 2 });

    const path = id + '/usage?locale=en';
    const restricted = await agePolicies(
      'GET',
      'view',
      undefined,
      path + '&includeDetails=true',
    );
    const url = base + '/age-policies/' + path;

    expect(await restricted.json()).toEqual({ total: 2, items: [] });
    expect((await fetch(url)).status).toBe(403);

    const details = await fetch(url, {
      headers: {
        'x-test-age-policy-action': 'view',
        'x-test-read-only': 'true',
      },
    });

    expect(await details.json()).toEqual({
      total: 2,
      items: [
        { id: first.id, title: 'Cruise A', locale: 'vi' },
        { id: second.id, title: 'Cruise B', locale: 'vi' },
      ],
    });

    const updated = {
      ...policy,
      name: 'Du thuyền',
      childMinAge: 6,
      adultMinAge: 16,
    };
    const read = async (tourId: string) =>
      (await fetch(base + '/tours/' + tourId + '?locale=vi')).json();

    expect((await agePolicies('PUT', 'update', updated, id)).status).toBe(200);
    expect(await read(first.id)).toMatchObject({
      guestAgeRules,
      agePolicySource: { id, childMinAge: 3, adultMinAge: 22 },
      currentAgePolicy: { id, ...updated },
    });

    const pathToRules = first.id + '/guest-age-rules';

    expect(
      (await change(pathToRules, { agePolicyId: id }, 'PATCH', true)).status,
    ).toBe(403);
    expect(await read(first.id)).toMatchObject({ guestAgeRules });
    expect((await change(pathToRules, { agePolicyId: id })).status).toBe(200);
    expect(await read(first.id)).toMatchObject({
      guestAgeRules: { childMinAge: 6, adultMinAge: 16 },
      agePolicySource: { id, childMinAge: 6, adultMinAge: 16 },
    });
    expect(await read(second.id)).toMatchObject({
      guestAgeRules: { childMinAge: 3, adultMinAge: 22 },
      agePolicySource: { id, childMinAge: 3, adultMinAge: 22 },
      currentAgePolicy: { id, ...updated },
    });
  });

  it('releases the policy when its last tour is deleted', async () => {
    const response = await agePolicies('POST', 'create', {
      ...policy,
      name: 'Cao nguyên',
      adultMinAge: 21,
    });
    const { id: agePolicyId } = (await response.json()) as AgePolicy;
    const { id } = await createForAudit('Trekking');

    expect(
      (await change(id + '/guest-age-rules', { agePolicyId })).status,
    ).toBe(200);
    expect((await change('bulk-delete', { ids: [id] }, 'POST')).status).toBe(
      200,
    );
    expect(
      (await agePolicies('DELETE', 'delete', undefined, agePolicyId)).status,
    ).toBe(200);
  });

  it('lets only policy editors replace the active default and protects it until replacement', async () => {
    const [standard] = await defaultAgePolicies();
    const input = { ...policy, name: 'Cắm trại', adultMinAge: 16 };
    const created = await agePolicies('POST', 'create', input);
    const { id } = (await created.json()) as AgePolicy;

    for (const action of ['meeting', 'view', 'create', 'delete']) {
      expect((await makeDefault(id, action)).status).toBe(403);
    }

    expect(await defaultAgePolicies()).toEqual([standard]);
    expect((await makeDefault(id)).status).toBe(200);
    expect(await defaultAgePolicies()).toMatchObject([{ ...input, id }]);

    const disable = () =>
      agePolicies('PUT', 'update', { ...input, active: false }, id);
    const remove = () => agePolicies('DELETE', 'delete', undefined, id);

    for (const rejected of [await disable(), await remove()]) {
      expect(rejected.status).toBe(409);
      expect(await rejected.text()).toContain('AGE_POLICY_DEFAULT_REQUIRED');
    }

    expect(await defaultAgePolicies()).toMatchObject([{ ...input, id }]);
    expect((await makeDefault(standard.id)).status).toBe(200);
    expect((await disable()).status).toBe(200);

    const inactive = await makeDefault(id);

    expect(inactive.status).toBe(409);
    expect(await inactive.text()).toContain('AGE_POLICY_INACTIVE');
    expect(await defaultAgePolicies()).toEqual([standard]);
    expect((await remove()).status).toBe(200);
  });

  it('keeps one active default across simultaneous replacements and status changes', async () => {
    const [original] = await defaultAgePolicies();
    const candidates = await Promise.all(
      ['Bán trú', 'Nội trú'].map(async (name, index) => {
        const result = await agePolicies('POST', 'create', {
          ...policy,
          name,
          adultMinAge: 17 + index,
        });

        return (await result.json()) as AgePolicy;
      }),
    );
    const results = await Promise.all(
      candidates.map(({ id }) => makeDefault(id)),
    );

    expect(results.map(({ status }) => status)).toEqual([200, 200]);

    const defaults = await defaultAgePolicies();

    expect(defaults).toMatchObject([{ active: true }]);
    expect(candidates.map(({ id }) => id)).toContain(defaults[0].id);

    const [other] = candidates.filter(({ id }) => id !== defaults[0].id);
    const disabledPolicy = {
      name: other.name,
      childMinAge: other.childMinAge,
      adultMinAge: other.adultMinAge,
      active: false,
    };
    const [replacement, disabled] = await Promise.all([
      makeDefault(other.id),
      agePolicies('PUT', 'update', disabledPolicy, other.id),
    ]);

    expect([replacement.status, disabled.status].sort()).toEqual([200, 409]);
    expect(await defaultAgePolicies()).toMatchObject([
      { id: replacement.ok ? other.id : defaults[0].id, active: true },
    ]);
    expect((await makeDefault(original.id)).status).toBe(200);
  });

  it('creates and lists age policies only with matching catalog permissions', async () => {
    expect((await agePolicies('GET', 'meeting')).status).toBe(403);

    for (const action of ['meeting', 'view', 'update']) {
      expect((await agePolicies('POST', action, policy)).status).toBe(403);
    }

    const response = await agePolicies('POST', 'create', policy);

    expect(response.status).toBe(201);
    const saved = (await response.json()) as AgePolicy;

    expect(saved).toMatchObject({ ...policy, id: expect.any(String) });
    expect(await (await agePolicies('GET', 'view')).json()).toMatchObject({
      items: expect.arrayContaining([{ ...saved, usageCount: 0 }]),
    });
  });

  it('checks age policy thresholds, distinguishes duplicates and preserves rejected edits', async () => {
    const original = { ...policy, name: 'Miền Tây', adultMinAge: 13 };
    const other = { ...policy, name: 'Miền Bắc', adultMinAge: 14 };
    const created = await agePolicies('POST', 'create', original);
    const { id } = (await created.json()) as AgePolicy;

    for (const childMinAge of [undefined, 0, 2.5, 13, 14]) {
      const response = await agePolicies(
        'PUT',
        'update',
        { ...original, childMinAge },
        id,
      );

      expect(response.status).toBe(400);
    }

    const duplicate = { ...original, name: '  MIỀN   tÂy  ' };
    const conflict = await agePolicies('POST', 'create', duplicate);

    expect(conflict.status).toBe(409);
    expect(await conflict.text()).toContain('AGE_POLICY_NAME_TAKEN');

    const sameAges = { ...original, name: 'Khác tên' };
    const warning = await agePolicies('POST', 'create', sameAges);

    expect(warning.status).toBe(409);
    expect(await warning.text()).toContain('AGE_POLICY_DUPLICATE_AGES');
    expect(
      (
        await agePolicies('POST', 'create', {
          ...sameAges,
          confirmDuplicateAges: true,
        })
      ).status,
    ).toBe(201);
    expect((await agePolicies('POST', 'create', other)).status).toBe(201);

    const update = { ...other, name: 'Miền Nam' };
    const invalid = await agePolicies(
      'PUT',
      'update',
      { ...other, name: 'miền  bắc', confirmDuplicateAges: true },
      id,
    );

    expect(invalid.status).toBe(409);
    expect(await invalid.text()).toContain('AGE_POLICY_NAME_TAKEN');

    const retry = await agePolicies('PUT', 'update', update, id);

    expect(retry.status).toBe(409);
    expect(await retry.text()).toContain('AGE_POLICY_DUPLICATE_AGES');

    expect(await reloadAgePolicy(id)).toMatchObject(original);
    expect(
      (
        await agePolicies(
          'PUT',
          'update',
          { ...update, confirmDuplicateAges: true },
          id,
        )
      ).status,
    ).toBe(200);
    expect(await reloadAgePolicy(id)).toMatchObject(update);
  });

  it('restricts edits and deletion of age policies and allows reactivation', async () => {
    const input = { ...policy, name: 'Dã ngoại', childMinAge: 4 };
    const response = await agePolicies('POST', 'create', input);
    const { id } = (await response.json()) as AgePolicy;

    const disabled = { ...input, active: false };

    for (const action of ['meeting', 'view', 'create', 'delete']) {
      expect((await agePolicies('PUT', action, disabled, id)).status).toBe(403);
    }

    for (const action of ['meeting', 'view', 'create', 'update']) {
      expect((await agePolicies('DELETE', action, undefined, id)).status).toBe(
        403,
      );
    }

    expect(await reloadAgePolicy(id)).toMatchObject(input);
    expect((await agePolicies('PUT', 'update', disabled, id)).status).toBe(200);
    expect(await reloadAgePolicy(id)).toMatchObject(disabled);
    expect((await agePolicies('PUT', 'update', input, id)).status).toBe(200);
    expect(await reloadAgePolicy(id)).toMatchObject(input);
    expect((await agePolicies('DELETE', 'delete', undefined, id)).status).toBe(
      200,
    );
    expect(await reloadAgePolicy(id)).toBeUndefined();
  });

  const meetingPoint = {
    nameVi: 'Cổng Bắc',
    nameEn: 'North gate',
    address: '12 Nguyễn Huệ, TP.HCM',
    mapsUrl: 'https://maps.app.goo.gl/123abc',
    directionsVi: 'Cạnh nhà sách',
    directionsEn: 'Next to the bookstore',
    active: true,
  };

  function meetingPoints(method: string, action = '', body?: object, id = '') {
    return fetch(base + '/meeting-points' + (id ? '/' + id : ''), {
      method,
      headers: {
        'content-type': 'application/json',
        'x-test-meeting-action': action,
        'x-test-catalog-only': '1',
        'x-test-read-only': '1',
      },
      body: JSON.stringify(body),
    });
  }

  it('creates and reloads a bilingual meeting point only for authorized staff', async () => {
    expect((await meetingPoints('GET')).status).toBe(403);
    expect((await meetingPoints('POST', 'view', meetingPoint)).status).toBe(
      403,
    );

    const created = await meetingPoints('POST', 'create', meetingPoint);

    expect(created.status).toBe(201);

    const saved = (await created.json()) as MeetingPoint;

    expect(saved).toEqual({ ...meetingPoint, id: expect.any(String) });
    expect(await (await meetingPoints('GET', 'view')).json()).toEqual({
      items: [{ ...saved, usageCount: 0 }],
    });
  });

  it('rejects duplicate meeting points and protects edits, status changes and deletion', async () => {
    const input = {
      nameVi: 'Bến Xe',
      address: '12 Nguyễn Huệ',
      directionsVi: 'Khu vực B',
      active: true,
    };
    const duplicate = {
      ...input,
      nameVi: '  BẾN   xe  ',
      address: ' 12  NGUYỄN   huệ ',
    };
    const add = (body: object) => meetingPoints('POST', 'create', body);
    const list = async () => {
      const result = await meetingPoints('GET', 'view');

      return ((await result.json()) as MeetingPointList).items;
    };

    expect((await add({ ...input, directionsVi: ' ' })).status).toBe(400);
    expect(
      (await add({ ...input, mapsUrl: 'https://example.org' })).status,
    ).toBe(400);

    const first = (await (await add(input)).json()) as MeetingPoint;
    const conflict = await add(duplicate);

    expect(first).toEqual({
      ...input,
      id: expect.any(String),
      nameEn: '',
      directionsEn: '',
      mapsUrl: '',
    });
    expect(conflict.status).toBe(409);
    expect(await conflict.text()).toContain('MEETING_POINT_DUPLICATE');

    const second = (await (
      await add({ ...input, address: '2 Quang Trung' })
    ).json()) as MeetingPoint;
    const update = (body: object, action = 'update') =>
      meetingPoints('PUT', action, body, second.id);
    const remove = (action: string) =>
      meetingPoints('DELETE', action, undefined, second.id);

    expect(second.id).not.toEqual(first.id);
    expect((await update(duplicate, 'create')).status).toBe(403);
    expect((await remove('update')).status).toBe(403);
    expect((await update(duplicate)).status).toBe(409);
    expect(await list()).toEqual(
      expect.arrayContaining([
        { ...first, usageCount: 0 },
        { ...second, usageCount: 0 },
      ]),
    );

    const revised = { ...meetingPoint, address: second.address, active: false };

    expect((await update(revised)).status).toBe(200);
    expect(await list()).toContainEqual({
      ...revised,
      id: second.id,
      usageCount: 0,
    });
    expect((await update({ ...revised, active: true })).status).toBe(200);
    expect(await list()).toContainEqual({
      ...revised,
      id: second.id,
      usageCount: 0,
      active: true,
    });
    expect((await remove('delete')).status).toBe(200);
    expect((await list()).map(({ id }) => id)).not.toContain(second.id);
  });

  const destination = {
    nameVi: 'Đà Lạt',
    nameEn: 'Da Lat',
    description: 'Cao nguyên',
    active: true,
  };

  function destinations(method: string, action = '', body?: object, id = '') {
    return fetch(`${base}/destinations${id ? '/' + id : ''}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-test-destination-action': action,
      },
      body: JSON.stringify(body),
    });
  }

  it('creates and reloads a bilingual destination for authorized staff', async () => {
    expect((await destinations('GET')).status).toBe(403);
    expect((await destinations('POST', '', destination)).status).toBe(403);
    expect((await destinations('POST', 'view', destination)).status).toBe(403);
    expect(await (await destinations('GET', 'view')).json()).toMatchObject({
      items: expect.not.arrayContaining([
        expect.objectContaining({ nameVi: destination.nameVi }),
      ]),
    });

    const created = await destinations('POST', 'create', destination);

    expect(created.status).toBe(201);
    const saved = (await created.json()) as Destination;

    expect(saved).toMatchObject({ ...destination, id: expect.any(String) });
    expect(await (await destinations('GET', 'view')).json()).toMatchObject({
      items: expect.arrayContaining([{ ...saved, usageCount: 0 }]),
    });
  });

  it('allows only the appropriate destination action and keeps the same id on edit', async () => {
    const input = {
      ...destination,
      nameVi: 'Huế',
      nameEn: 'Hue',
      mediaId: randomUUID(),
    };
    const created = await destinations('POST', 'create', input);
    const original = (await created.json()) as Destination;
    const id = original.id;
    const changed = { ...input, nameEn: 'Hue City', active: false };

    expect(original.image).toMatchObject({
      mediaId: input.mediaId,
      url: 'https://example.org/image.jpg',
    });
    const headers = {
      'x-test-meeting-editor': '1',
      'Content-Type': 'application/json',
    };
    const forbidden = await fetch(base + '/destinations/' + id, {
      method: 'PUT',
      headers: { ...headers, 'x-test-destination-action': 'view' },
      body: JSON.stringify(changed),
    });

    expect(forbidden.status).toBe(403);
    expect((await fetch(base + '/destinations', { headers })).status).toBe(403);
    expect((await destinations('PUT', 'create', changed, id)).status).toBe(403);
    expect((await destinations('DELETE', 'update', undefined, id)).status).toBe(
      403,
    );
    expect(
      (await destinations('PUT', 'update', { ...changed, nameEn: ' ' }, id))
        .status,
    ).toBe(400);
    const list = async () => {
      const response = await destinations('GET', 'view');

      return ((await response.json()) as DestinationList).items;
    };

    expect(await list()).toContainEqual({ ...original, usageCount: 0 });
    const updated = await destinations('PUT', 'update', changed, id);

    expect(updated.status).toBe(200);
    expect(await list()).toContainEqual({
      ...original,
      usageCount: 0,
      nameEn: 'Hue City',
      active: false,
    });
    expect((await destinations('DELETE', 'delete', undefined, id)).status).toBe(
      200,
    );
    expect(await list()).not.toContainEqual(expect.objectContaining({ id }));
  });

  function create(
    key: string | undefined,
    title: string,
    headers: Record<string, string> = {},
  ) {
    return fetch(`${base}/tours`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {}),
        ...headers,
      },
      body: JSON.stringify({ title, locationLabel: 'Đà Lạt', durationDays: 2 }),
    });
  }

  async function list(title: string) {
    const query = new URLSearchParams({ locale: 'vi', search: title });
    const response = await fetch(`${base}/tours?${query}`);

    expect(response.status).toBe(200);

    return (await response.json()) as TourListResponse;
  }

  it('replays the committed tour and its Vietnamese draft after response loss', async () => {
    const key = randomUUID();
    const title = 'Lost tour response';

    await expect(
      create(key, title, { 'x-test-drop-response': 'true' }),
    ).rejects.toThrow();

    const saved = await list(title);

    expect(saved).toMatchObject({
      total: 1,
      items: [{ slug: 'lost-tour-response', title }],
    });

    const read = await fetch(`${base}/tours/${saved.items[0].id}?locale=vi`);
    const original = (await read.json()) as TourDetail;
    const replay = await create(key, title);

    expect(read.status).toBe(200);
    expect(replay.status).toBe(201);
    expect(original).toMatchObject({
      locale: 'vi',
      version: 1,
      page: { title, locationLabel: 'Đà Lạt', durationDays: 2 },
    });
    expect(await replay.json()).toEqual(original);
    expect(await list(title)).toEqual(saved);

    expect(await eventsFor(saved.items[0].id)).toMatchObject([
      {
        action: 'tour.create',
        actor: { type: 'staff', userId: 'tour-staff-a' },
        target: { type: 'tour', code: expect.stringMatching(/^\d+$/) },
      },
    ]);

    const changed = await fetch(
      `${base}/tours/${saved.items[0].id}/drafts/vi`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: original.version,
          page: { ...original.page, description: 'Updated draft' },
        }),
      },
    );

    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({ version: 2 });

    const originalReceipt = await create(key, title);

    expect(originalReceipt.status).toBe(201);
    expect(await originalReceipt.json()).toEqual(original);
    expect(await list(title)).toMatchObject({
      total: 1,
      items: [
        {
          locales: expect.arrayContaining([
            expect.objectContaining({ locale: 'vi', version: 2 }),
          ]),
        },
      ],
    });
  });

  it('requires current create permission and scopes the result to the actor and request body', async () => {
    const key = randomUUID();
    const title = 'Tour permission';
    const created = await create(key, title);
    const conflict = await create(key, `${title} changed`);
    const denied = await create(key, title, { 'x-test-read-only': 'true' });

    expect(created.status).toBe(201);
    expect(conflict.status).toBe(409);
    expect(await conflict.json()).toMatchObject({
      message: 'IDEMPOTENCY_CONFLICT',
    });
    expect(denied.status).toBe(403);
    expect(await list(title)).toMatchObject({ total: 1 });

    const other = await create(key, title, { 'x-test-actor': 'tour-staff-b' });
    const original = (await created.json()) as TourDetail;
    const separate = (await other.json()) as TourDetail;

    expect(other.status).toBe(201);
    expect(separate.tour?.id).not.toBe(original.tour?.id);
    expect(separate.tour?.slug).toBe('tour-permission-2');
    expect(await list(title)).toMatchObject({ total: 2 });
  });

  it('reports an in-progress create while a concurrent request writes the draft', async () => {
    const key = randomUUID();
    const title = 'Concurrent tour';
    const gateId = randomInt(1, 2 ** 31);
    const gate = postgres.createQueryRunner();

    await gate.connect();
    await gate.query('SELECT pg_advisory_lock(792, $1)', [gateId]);
    await postgres.query(`
      CREATE FUNCTION pause_tour_create() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        PERFORM pg_advisory_xact_lock(792, ${gateId});
        RETURN NEW;
      END $$;
      CREATE TRIGGER pause_tour_create BEFORE INSERT ON tour_locales
        FOR EACH ROW EXECUTE FUNCTION pause_tour_create();
    `);
    const first = create(key, title);

    try {
      const limit = Date.now() + 2000;
      let waiting = false;

      while (!waiting && Date.now() < limit) {
        [{ waiting }] = await postgres.query(
          `SELECT EXISTS (SELECT 1 FROM pg_locks
             WHERE locktype = 'advisory' AND classid = 792 AND objid = $1
               AND objsubid = 2 AND NOT granted) AS waiting`,
          [gateId],
        );

        if (!waiting) {
          await setTimeout(10);
        }
      }

      expect(waiting).toBe(true);

      const pending = await create(key, title);
      const changed = await create(key, `${title} changed`);

      expect(pending.status).toBe(409);
      expect(await pending.json()).toMatchObject({
        message: 'IDEMPOTENCY_IN_PROGRESS',
      });
      expect(changed.status).toBe(409);
      expect(await changed.json()).toMatchObject({
        message: 'IDEMPOTENCY_CONFLICT',
      });
    } finally {
      await gate.query('SELECT pg_advisory_unlock(792, $1)', [gateId]);
      await gate.release();
      await first;
      await postgres.query('DROP TRIGGER pause_tour_create ON tour_locales');
      await postgres.query('DROP FUNCTION pause_tour_create()');
    }

    const created = await first;
    const replay = await create(key, title);

    expect(created.status).toBe(201);
    expect(replay.status).toBe(201);
    expect(await replay.json()).toEqual(await created.json());
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('rolls back both tour and draft when recording the successful result fails', async () => {
    const key = randomUUID();
    const title = 'Rolled back tour';

    await postgres.query(`
      CREATE FUNCTION fail_tour_create_result() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        RAISE EXCEPTION 'Forced rollback';
      END $$;
      CREATE TRIGGER fail_tour_create_result AFTER INSERT ON create_idempotency
        FOR EACH ROW EXECUTE FUNCTION fail_tour_create_result();
    `);

    try {
      expect((await create(key, title)).status).toBe(500);
      expect(await list(title)).toMatchObject({ total: 0 });
    } finally {
      await postgres.query(
        'DROP TRIGGER fail_tour_create_result ON create_idempotency',
      );
      await postgres.query('DROP FUNCTION fail_tour_create_result()');
    }

    const retried = await create(key, title);

    expect(retried.status).toBe(201);
    expect(await retried.json()).toMatchObject({
      tour: { slug: 'rolled-back-tour' },
      version: 1,
      page: { title },
    });
    expect(await list(title)).toMatchObject({ total: 1 });
  });

  it('creates independent tours with an expired key, a fresh key, or no key', async () => {
    const key = randomUUID();
    const title = 'Separate tour';
    const first = await create(key, title);

    expect(first.status).toBe(201);

    await postgres.query(
      "UPDATE create_idempotency SET expires_at = statement_timestamp() - interval '1 second' WHERE key = $1",
      [key],
    );

    const expired = await create(key, title);
    const separate = await create(randomUUID(), title);
    const originalClient = await create(undefined, title);

    expect(expired.status).toBe(201);
    expect(separate.status).toBe(201);
    expect(originalClient.status).toBe(201);

    const tours = await list(title);

    expect(tours.total).toBe(4);
    expect(tours.items.map(({ slug }) => slug).sort()).toEqual([
      'separate-tour',
      'separate-tour-2',
      'separate-tour-3',
      'separate-tour-4',
    ]);
  });

  it('keeps room for the duplicate suffix when truncating a Vietnamese slug at a separator', async () => {
    const title = `Đà ${'á'.repeat(114)} Lạt`;
    const first = await create(undefined, title);
    const second = await create(undefined, title);

    expect(await first.json()).toMatchObject({
      tour: { slug: `da-${'a'.repeat(114)}-la` },
    });
    expect(await second.json()).toMatchObject({
      tour: { slug: `da-${'a'.repeat(114)}-2` },
    });
  });

  async function createForAudit(title: string) {
    const response = await create(undefined, title);
    expect(response.status).toBe(201);

    const { tour, page } = (await response.json()) as TourDetail;

    if (!tour) {
      throw new Error('Missing created tour');
    }

    return { id: tour.id, page };
  }

  async function eventsFor(id: string) {
    const rows = await postgres.query<{ event: AuditEvent }[]>(
      "SELECT event FROM audit_outbox WHERE event->'target'->>'id'=$1 ORDER BY retry_at",
      [id],
    );

    return rows.map(({ event }) => event);
  }

  function change(
    path: string,
    body: object,
    method = 'PATCH',
    editorOnly = false,
  ) {
    return fetch(base + '/tours/' + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        'x-test-actor': 'editor-b',
        ...(editorOnly ? { 'x-test-editor-only': 'true' } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  it('validates layout and related slugs before publishing only visible blocks in the selected language', async () => {
    const { id, page } = await createForAudit('Đường rừng');
    const about = {
      id: 'about',
      kind: 'about',
      hidden: false,
      title: '',
      variant: '',
      text: [],
      images: [],
      caption: '',
      days: [],
    };
    const note = {
      ...about,
      id: randomUUID().toUpperCase(),
      kind: 'image-text',
      variant: 'left',
      hidden: true,
      title: 'Internal note',
    };
    const layout = { hero: 'wide', relatedHidden: true, blocks: [about, note] };
    const translation = {
      ...page,
      title: 'Forest trail',
      images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
      relatedSlugs: ['other-tour', 'other-tour'],
      layout,
    };
    const publish = (input: object) =>
      change(id + '/publish/en', { version: 0, page: input }, 'POST');
    const invalidSlug = await publish({
      ...translation,
      relatedSlugs: ['bad--slug'],
    });
    const invalidBlock = await publish({
      ...translation,
      layout: { ...layout, blocks: [about, { ...note, variant: '' }] },
    });

    expect(invalidSlug.status).toBe(400);
    expect(invalidBlock.status).toBe(400);
    expect(await invalidBlock.json()).toMatchObject({
      message: 'TOUR_LAYOUT_INVALID',
    });
    expect((await publish(translation)).status).toBe(200);

    const draft = await fetch(`${base}/tours/${id}?locale=en`);
    const published = await fetch(base + '/public/tours/duong-rung?locale=en');
    const unpublished = await fetch(
      base + '/public/tours/duong-rung?locale=vi',
    );

    expect(await draft.json()).toMatchObject({
      version: 1,
      page: {
        relatedSlugs: ['other-tour'],
        layout: { blocks: [about, { ...note, id: note.id.toLowerCase() }] },
      },
    });
    expect(await published.json()).toMatchObject({
      publicPath: expect.stringMatching(/^\/retreats\/forest-trail-\d+$/),
      publishedLocales: ['en'],
      page: {
        title: 'Forest trail',
        relatedSlugs: [],
        layout: { blocks: [about] },
      },
    });
    expect(unpublished.status).toBe(404);
  });

  it('keeps zero nights and publishes the edited duration on tour cards', async () => {
    const title = 'Island escape';
    const input = {
      title,
      locationLabel: 'Phú Quốc',
      durationDays: 1,
      durationNights: 0,
    };

    expect(
      (await change('', { ...input, durationNights: -1 }, 'POST')).status,
    ).toBe(400);

    const created = await change('', input, 'POST');
    expect(created.status).toBe(201);
    const { tour, page } = (await created.json()) as TourDetail;

    expect(page).toMatchObject(input);
    expect(await list(title)).toMatchObject({ items: [input] });

    const duration = { durationDays: 4, durationNights: 3 };
    const published = await change(
      tour?.id + '/publish/vi',
      {
        version: 1,
        page: {
          ...page,
          ...duration,
          images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
        },
      },
      'POST',
    );

    expect(published.status).toBe(200);
    expect(await list(title)).toMatchObject({ items: [duration] });

    const cards = await fetch(base + '/public/tours?locale=vi&q=Island+escape');
    expect(await cards.json()).toMatchObject({ items: [duration] });
  });

  it('counts linked tours once and limits destination usage details to tour readers', async () => {
    const input = { ...destination, nameVi: 'Hồ Tây', nameEn: 'West Lake' };
    const stop = (await (
      await destinations('POST', 'create', input)
    ).json()) as Destination;
    const linked = [];

    for (const title of ['Dạo phố', 'Đạp xe']) {
      const created = await change(
        '',
        {
          title,
          locationLabel: 'Hà Nội',
          durationDays: 1,
          destinationIds: [stop.id],
        },
        'POST',
      );
      const { tour, page } = (await created.json()) as TourDetail;
      const id = tour?.id;
      const published = await change(
        id + '/publish/vi',
        {
          version: 1,
          page: {
            ...page,
            images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
          },
        },
        'POST',
      );

      expect(published.status).toBe(200);
      linked.push({ id, title, locale: 'vi' });
    }

    const headers = {
      'x-test-catalog-only': 'true',
      'x-test-destination-action': 'view',
    };
    const list = await fetch(base + '/destinations', { headers });
    const path = stop.id + '/usage?locale=en';

    expect(await list.json()).toMatchObject({
      items: expect.arrayContaining([{ ...stop, usageCount: 2 }]),
    });
    expect((await destinations('GET', '', undefined, path)).status).toBe(403);
    const limited = await fetch(base + '/destinations/' + path, { headers });

    expect(await limited.json()).toEqual({ total: 2, items: [] });
    const usage = await destinations('GET', 'view', undefined, path);

    expect(await usage.json()).toEqual({
      total: 2,
      items: expect.arrayContaining(linked),
    });

    const renamed = { ...input, nameVi: 'Tây Hồ' };
    const update = await destinations('PUT', 'update', renamed, stop.id);

    expect(update.status).toBe(200);

    for (const filter of ['q=tay+ho', 'destinationIds=' + stop.id]) {
      const result = await fetch(
        base + '/public/tours?locale=vi&page=1&' + filter,
      );

      expect(await result.json()).toMatchObject({
        total: 2,
        items: [{ locationLabel: 'Hà Nội' }, { locationLabel: 'Hà Nội' }],
      });
    }

    const disable = await destinations(
      'PUT',
      'update',
      { ...renamed, active: false },
      stop.id,
    );
    const tourInput = {
      title: 'Tham quan',
      locationLabel: 'Hà Nội',
      durationDays: 1,
      destinationIds: [stop.id],
    };

    expect(disable.status).toBe(200);
    expect((await change('', tourInput, 'POST')).status).toBe(400);
    const options = await fetch(base + '/tours/destinations');

    expect(await options.json()).toMatchObject({
      items: expect.arrayContaining([
        {
          id: stop.id,
          nameVi: renamed.nameVi,
          nameEn: renamed.nameEn,
          active: false,
        },
      ]),
    });
    const enable = await destinations('PUT', 'update', renamed, stop.id);

    expect(enable.status).toBe(200);
    expect((await change('', tourInput, 'POST')).status).toBe(201);
  });

  it('keeps draft and published destination links independent until an authorized publication', async () => {
    const stops = await Promise.all(
      [
        ['Đà Nẵng', 'Da Nang'],
        ['Hội An', 'Hoi An'],
        ['Huế', 'Hue City'],
      ].map(async ([nameVi, nameEn]) => {
        const response = await destinations('POST', 'create', {
          ...destination,
          nameVi,
          nameEn,
        });

        return (await response.json()) as Destination;
      }),
    );
    const destinationIds = stops.map(({ id }) => id);
    const options = await fetch(base + '/tours/destinations');

    expect(options.status).toBe(200);
    expect(await options.json()).toMatchObject({
      items: expect.arrayContaining(
        stops.map(({ id, nameVi, nameEn }) =>
          expect.objectContaining({ id, nameVi, nameEn }),
        ),
      ),
    });
    const created = await change(
      '',
      {
        title: 'Central Vietnam',
        locationLabel: 'Miền Trung',
        durationDays: 3,
        destinationIds,
      },
      'POST',
    );

    expect(created.status).toBe(201);
    const tour = (await created.json()) as TourDetail;
    const id = tour.tour?.id;
    const reload = async () =>
      (await fetch(base + '/tours/' + id + '?locale=vi')).json();

    expect(await reload()).toMatchObject({
      page: { destinationIds, locationLabel: 'Miền Trung' },
    });

    const page = {
      ...tour.page,
      images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
    };
    const publish = id + '/publish/vi';

    expect((await change(publish, { version: 1, page }, 'POST')).status).toBe(
      200,
    );
    const revision = { ...page, destinationIds: destinationIds.slice(1) };

    expect(
      (
        await change(id + '/drafts/vi', {
          version: 2,
          page: { ...page, destinationIds: [randomUUID()] },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await change(
          id + '/drafts/vi',
          { version: 2, page: revision },
          'PATCH',
          true,
        )
      ).status,
    ).toBe(200);
    expect(
      (await change(publish, { version: 3, page: revision }, 'POST', true))
        .status,
    ).toBe(403);
    const inactive = await destinations(
      'PUT',
      'update',
      {
        ...destination,
        nameVi: stops[0].nameVi,
        nameEn: stops[0].nameEn,
        active: false,
      },
      destinationIds[0],
    );
    const restored = await change(id + '/drafts/vi', { version: 3, page });

    expect(inactive.status).toBe(200);
    expect(restored.status).toBe(400);
    expect(await restored.json()).toMatchObject({
      message: 'TOUR_DESTINATION_INVALID',
    });

    const publicTour = async () =>
      (await fetch(base + '/public/tours/central-vietnam?locale=vi')).json();

    expect(await publicTour()).toMatchObject({ page: { destinationIds } });
    const remove = () =>
      destinations('DELETE', 'delete', undefined, destinationIds[0]);
    const blocked = await remove();

    expect(blocked.status).toBe(409);
    expect(await blocked.json()).toMatchObject({
      message: 'DESTINATION_IN_USE',
    });
    expect(await reload()).toMatchObject({
      version: 3,
      page: {
        locationLabel: 'Miền Trung',
        destinationIds: revision.destinationIds,
      },
    });
    expect(
      (await change(publish, { version: 3, page: revision }, 'POST')).status,
    ).toBe(200);
    expect(await publicTour()).toMatchObject({
      page: { destinationIds: revision.destinationIds },
    });
    expect((await remove()).status).toBe(200);
    expect((await change('bulk-delete', { ids: [id] }, 'POST')).status).toBe(
      200,
    );
    expect(
      (await destinations('DELETE', 'delete', undefined, destinationIds[1]))
        .status,
    ).toBe(200);
  });

  it('links only unique legacy labels without replacing the editor text or changing the public path', async () => {
    for (const nameEn of ['Old Market', 'New Market']) {
      await destinations('POST', 'create', {
        ...destination,
        nameVi: 'Chợ',
        nameEn,
      });
    }

    const id = randomUUID();
    const [{ publicId }] = await postgres.query<{ publicId: number }[]>(
      'INSERT INTO tours(id,slug) VALUES ($1,\'old-route\') RETURNING public_id AS "publicId"',
      [id],
    );
    await postgres.query(
      `INSERT INTO tour_locales(tour_id, locale, version, draft_page, published_page, published_at)
       VALUES ($1,'vi',7,$2,$3,now()), ($1,'en',4,$4,$5,now())`,
      [
        id,
        { title: 'Bản nháp', locationLabel: 'Hà Giang, Việt Nam' },
        { title: 'Đã đăng', locationLabel: 'Chợ' },
        { title: 'Draft', locationLabel: 'Unknown' },
        { title: 'Published', locationLabel: 'Ha Giang' },
      ],
    );
    const reload = async (locale: string) =>
      (await fetch(base + '/tours/' + id + '?locale=' + locale)).json();
    const created = await destinations('POST', 'create', {
      ...destination,
      nameVi: 'Hà Giang',
      nameEn: 'Ha Giang',
    });
    const stop = (await created.json()) as Destination;

    expect(await reload('vi')).toMatchObject({
      version: 7,
      publicPath: '/retreats/da-dang-' + publicId,
      page: {
        title: 'Bản nháp',
        locationLabel: 'Hà Giang, Việt Nam',
        destinationIds: [stop.id],
      },
    });
    expect(await reload('en')).toMatchObject({
      version: 4,
      publicPath: '/retreats/published-' + publicId,
      page: { title: 'Draft', locationLabel: 'Unknown', destinationIds: [] },
    });
    const published = async (locale: string) =>
      (
        await fetch(
          base + '/public/tours/by-id/' + publicId + '?locale=' + locale,
        )
      ).json();

    expect(await published('vi')).toMatchObject({
      page: { title: 'Đã đăng', locationLabel: 'Chợ', destinationIds: [] },
    });
    expect(await published('en')).toMatchObject({
      page: {
        title: 'Published',
        locationLabel: 'Ha Giang',
        destinationIds: [stop.id],
      },
    });
    expect(
      (await destinations('DELETE', 'delete', undefined, stop.id)).status,
    ).toBe(409);
  });

  it('records only changed drafts and publication with the editor and locale version', async () => {
    const { id, page: initial } = await createForAudit('Private title');
    const page = {
      ...initial,
      description: 'Sensitive draft',
      images: [{ asset: '/public-site/images/am-thuc-da-lat-01.webp' }],
    };
    const draft = (version: number) =>
      change(id + '/drafts/en', { version, page });

    expect((await draft(0)).status).toBe(200);
    expect((await draft(0)).status).toBe(409);

    page.description = 'Sensitive revision';
    expect((await draft(1)).status).toBe(200);

    const same = await draft(2);
    expect(same.status).toBe(200);

    const { version } = (await same.json()) as TourDetail;
    expect(
      (await change(id + '/publish/en', { version, page }, 'POST')).status,
    ).toBe(200);

    const events = await eventsFor(id);
    expect(JSON.stringify(events)).not.toMatch(/Private title|Sensitive/);
    expect(events.slice(1)).toMatchObject(
      ['tour.draft', 'tour.draft', 'tour.publish'].map((action, index) => ({
        action,
        actor: { type: 'staff', userId: 'editor-b' },
        changes: {
          details: {
            fields: [
              { name: 'locale', after: 'en' },
              {
                name: 'version',
                after: String(index === 2 ? version + 1 : index + 1),
              },
            ],
          },
        },
      })),
    );
  });

  it('audits tour age changes once and groups only newly deleted tours', async () => {
    const ids: string[] = [];

    for (const title of ['First', 'Second', 'Third']) {
      const { id } = await createForAudit(title);
      ids.push(id);
    }

    const [id, second, third] = ids;
    const ages = (childMinAge: number | null) =>
      change(id + '/guest-age-rules', {
        guestAgeRules:
          childMinAge === null ? null : { childMinAge, adultMinAge: 12 },
      });
    expect((await ages(13)).status).toBe(400);

    for (const age of [3, 3, 5, null]) {
      expect((await ages(age)).status).toBe(200);
    }

    const remove = (ids: string[]) => change('bulk-delete', { ids }, 'POST');
    expect(await (await remove([third])).json()).toEqual({ deleted: 1 });
    expect(await (await remove(ids)).json()).toEqual({ deleted: 2 });

    const events = await eventsFor(id);
    expect(events.map((event) => event.action)).toEqual([
      'tour.create',
      'tour.ageRules',
      'tour.ageRules',
      'tour.ageRules',
      'tour.delete',
    ]);
    expect(
      events.slice(1, 4).map((event) => event.changes?.details?.fields),
    ).toEqual([
      [{ name: 'childMinAge', before: '2', after: '3' }],
      [{ name: 'childMinAge', before: '3', after: '5' }],
      [{ name: 'childMinAge', before: '5', after: '2' }],
    ]);

    const deleted = events[4];
    expect(deleted.actor).toEqual({ type: 'staff', userId: 'editor-b' });
    expect((await eventsFor(second))[1].processId).toEqual(deleted.processId);

    const previous = await eventsFor(third);
    expect(previous).toHaveLength(2);
    expect(previous[1].processId).not.toEqual(deleted.processId);
  });

  testAudit(
    'finds the tour history by public code and catalog changes through the dashboard API',
    async () => {
      const history = new AuditHistoryFixture(mongoUri);
      await postgres.query(
        'ALTER TABLE tours ALTER COLUMN public_id RESTART WITH 123456789',
      );
      const { id, page } = await createForAudit('Private name');
      const response = await change(id + '/drafts/vi', {
        version: 1,
        page: { ...page, description: 'Secret revision' },
      });
      expect(response.status).toBe(200);

      const started = Date.now();
      const input = {
        ...destination,
        nameVi: 'Cát Bà',
        nameEn: 'Cat Ba',
        description: 'Hải Phòng',
      };
      const saved = (await (
        await destinations('POST', 'create', input)
      ).json()) as Destination;
      const revised = { ...input, nameEn: 'Cat Ba Island' };

      expect(
        (await destinations('PUT', 'update', revised, saved.id)).status,
      ).toBe(200);
      expect(
        (
          await destinations(
            'PUT',
            'update',
            { ...revised, active: false },
            saved.id,
          )
        ).status,
      ).toBe(200);
      const list = await destinations('GET', 'view');

      expect(await list.json()).toMatchObject({
        items: expect.arrayContaining([
          expect.objectContaining({ ...revised, id: saved.id, active: false }),
        ]),
      });
      expect(
        (await destinations('DELETE', 'delete', undefined, saved.id)).status,
      ).toBe(200);
      const ages = { ...policy, name: 'Học sinh', childMinAge: 5 };
      const createdPolicy = await agePolicies('POST', 'create', ages);
      const { id: policyId } = (await createdPolicy.json()) as AgePolicy;
      const updatedAges = { ...ages, adultMinAge: 15 };
      const [previousDefault] = await defaultAgePolicies();

      expect(createdPolicy.status).toBe(201);
      expect((await makeDefault(policyId)).status).toBe(200);
      expect((await makeDefault(previousDefault.id)).status).toBe(200);

      const applyPolicy = (agePolicyId: string) =>
        change(id + '/guest-age-rules', { agePolicyId });

      expect((await applyPolicy(policyId)).status).toBe(200);
      expect(
        (await agePolicies('PUT', 'update', updatedAges, policyId)).status,
      ).toBe(200);
      expect((await applyPolicy(policyId)).status).toBe(200);
      expect((await applyPolicy(previousDefault.id)).status).toBe(200);
      expect(
        (
          await agePolicies(
            'PUT',
            'update',
            { ...updatedAges, active: false },
            policyId,
          )
        ).status,
      ).toBe(200);
      expect(
        (await agePolicies('DELETE', 'delete', undefined, policyId)).status,
      ).toBe(200);

      const point = { ...meetingPoint, address: '86 Lê Lợi' };
      const created = (await (
        await meetingPoints('POST', 'create', point)
      ).json()) as MeetingPoint;
      const edited = { ...point, directionsEn: 'Beside the park' };

      expect(
        (await meetingPoints('PUT', 'update', edited, created.id)).status,
      ).toBe(200);
      expect(
        (
          await meetingPoints(
            'PUT',
            'update',
            { ...edited, active: false },
            created.id,
          )
        ).status,
      ).toBe(200);
      expect(
        (await meetingPoints('DELETE', 'delete', undefined, created.id)).status,
      ).toBe(200);

      const finished = Date.now();

      const delivery = await Test.createTestingModule({
        imports: [
          {
            global: true,
            module: DatabaseModule,
            providers: [{ provide: DataSource, useValue: postgres }],
            exports: [DataSource],
          },
          auditKafkaModule('booking'),
          PostgresAuditModule.forRoot('booking'),
        ],
      }).compile();

      try {
        await history.start();
        await delivery.init();
        await waitForKafka(
          async () => (await history.events('123456789')).length === 5,
          30000,
        );

        const events = await history.events('123456789');
        expect(events.map((event) => event.action).sort()).toEqual([
          'tour.ageRules',
          'tour.ageRules',
          'tour.ageRules',
          'tour.create',
          'tour.draft',
        ]);
        expect(events).toContainEqual(
          expect.objectContaining({
            action: 'tour.ageRules',
            actor: expect.objectContaining({ userId: 'editor-b' }),
            changes: expect.objectContaining({
              details: expect.objectContaining({
                fields: [{ name: 'adultMinAge', before: '11', after: '15' }],
              }),
            }),
          }),
        );
        expect(JSON.stringify(events)).not.toMatch(
          /Private name|Secret revision/,
        );
        await waitForKafka(
          async () => (await history.events(saved.id)).length === 4,
          30000,
        );

        const logs = (await history.events(saved.id)).reverse();

        await waitForKafka(
          async () => (await history.events(policyId)).length === 5,
          30000,
        );

        const policyLogs = (await history.events(policyId)).reverse();

        expect(policyLogs.map((event) => event.action)).toEqual([
          'agePolicy.create',
          'agePolicy.setDefault',
          'agePolicy.update',
          'agePolicy.update',
          'agePolicy.delete',
        ]);
        expect(
          policyLogs.map((event) => event.changes?.details?.fields),
        ).toEqual([
          expect.arrayContaining([
            { name: 'name', after: 'Học sinh' },
            { name: 'childMinAge', after: '5' },
            { name: 'adultMinAge', after: '11' },
            { name: 'active', after: 'true' },
          ]),
          expect.arrayContaining([
            { name: 'policyId', before: previousDefault.id, after: policyId },
            { name: 'name', before: previousDefault.name, after: ages.name },
          ]),
          [{ name: 'adultMinAge', before: '11', after: '15' }],
          [{ name: 'active', before: 'true', after: 'false' }],
          expect.arrayContaining([
            { name: 'name', before: 'Học sinh' },
            { name: 'childMinAge', before: '5' },
            { name: 'adultMinAge', before: '15' },
            { name: 'active', before: 'false' },
          ]),
        ]);

        await waitForKafka(
          async () => (await history.events(created.id)).length === 4,
          30000,
        );

        const pointLogs = (await history.events(created.id)).reverse();

        expect(pointLogs.map((event) => event.action)).toEqual([
          'meeting_point.create',
          'meeting_point.update',
          'meeting_point.update',
          'meeting_point.delete',
        ]);
        expect(
          pointLogs.map((event) => event.changes?.details?.fields),
        ).toEqual([
          expect.arrayContaining([
            { name: 'nameVi', after: 'Cổng Bắc' },
            { name: 'address', after: '86 Lê Lợi' },
            { name: 'directionsEn', after: 'Next to the bookstore' },
            { name: 'active', after: 'true' },
          ]),
          [
            {
              name: 'directionsEn',
              before: 'Next to the bookstore',
              after: 'Beside the park',
            },
          ],
          [{ name: 'active', before: 'true', after: 'false' }],
          expect.arrayContaining([
            { name: 'directionsEn', before: 'Beside the park' },
            { name: 'active', before: 'false' },
          ]),
        ]);

        for (const log of [...logs, ...policyLogs, ...pointLogs]) {
          expect(log.actor).toMatchObject({
            type: 'staff',
            userId: 'tour-staff-a',
          });
          expect(Date.parse(log.occurredAt)).toBeGreaterThanOrEqual(started);
          expect(Date.parse(log.occurredAt)).toBeLessThanOrEqual(finished);
        }

        expect(logs.map((event) => event.action)).toEqual([
          'destination.create',
          'destination.update',
          'destination.update',
          'destination.delete',
        ]);
        expect(logs.map((event) => event.changes?.details?.fields)).toEqual([
          expect.arrayContaining([
            { name: 'nameVi', after: 'Cát Bà' },
            { name: 'nameEn', after: 'Cat Ba' },
            { name: 'description', after: 'Hải Phòng' },
            { name: 'active', after: 'true' },
          ]),
          [{ name: 'nameEn', before: 'Cat Ba', after: 'Cat Ba Island' }],
          [{ name: 'active', before: 'true', after: 'false' }],
          expect.arrayContaining([
            { name: 'nameEn', before: 'Cat Ba Island' },
            { name: 'active', before: 'false' },
          ]),
        ]);
      } finally {
        await delivery.close();
        await history.close();
      }
    },
    60000,
  );
});
