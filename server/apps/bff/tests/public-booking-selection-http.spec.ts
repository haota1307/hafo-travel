import type { UUID } from 'node:crypto';
import { firstValueFrom, of } from 'rxjs';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { TourEntity } from '@common/entities/tour.entity';
import { TourLocaleEntity } from '@common/entities/tour-locale.entity';
import type {
  PublicTourDetail,
  PublicTourListResponse,
  PublicTourSearchOptions,
} from '@common/interfaces/grpc/booking/v1/booking';

import { PublicToursController } from '@bff/booking/controllers/public-tours.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { CatalogController } from '@booking/catalog/controllers/catalog.controller';
import { CatalogRepository } from '@booking/catalog/repositories/catalog.repository';
import { CatalogService } from '@booking/catalog/services/catalog.service';
import { TourMediaService } from '@booking/catalog/services/tour-media.service';

describePostgres('public booking selection over BFF HTTP', () => {
  const fixture = bookingFixture({ entities: [TourEntity, TourLocaleEntity] });
  let base: string;
  let now = new Date('2030-01-10T03:00:00.000Z');

  beforeAll(async () => {
    await fixture.initialize();
    await fixture.postgres.query(
      `INSERT INTO tour_locales (
        tour_id, locale, version, draft_page, published_page, published_at
      ) VALUES ($1, 'vi', 1, $2, $2, now())`,
      [
        fixture.tourId,
        {
          title: 'Mountain tour',
          locationLabel: 'Ha Giang',
          durationDays: 3,
          special: ['Hidden highlight'],
          layout: {
            blocks: [
              { kind: 'special', hidden: true },
              { kind: 'itinerary', days: [{ title: 'River cruise' }] },
            ],
          },
        },
      ],
    );

    base = await fixture.start({
      now: () => now,
      permissions: (request) =>
        request.get('x-test-booking-staff')
          ? ['UI:dashboard/bookings', 'booking.create', 'booking.confirm']
          : [],
      rpc: {
        controllers: [CatalogController],
        providers: [
          CatalogService,
          CatalogRepository,
          TourMediaService,
          {
            provide: GRPC_SERVICES.MEDIA_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      http: {
        controllers: [PublicToursController],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: {
              getService: () => ({
                getPublicWebsitePage: ({
                  locale,
                  key,
                }: {
                  locale: string;
                  key: string;
                }) =>
                  of({
                    page: {
                      blocks: [
                        {
                          type: 'featured-retreats',
                          items: (locale === 'vi' && key === 'home'
                            ? ['priority-14', 'priority-13', 'priority-12']
                            : []
                          ).map((slug) => ({ values: { slug } })),
                        },
                      ],
                    },
                  }),
              }),
            },
          },
        ],
      },
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  async function list(query: string) {
    const response = await fetch(`${base}/public/tours?${query}`);
    expect(response.status).toBe(200);

    return (await response.json()) as PublicTourListResponse;
  }

  it('reads only published profiles and exact live departures for comparison', async () => {
    const service =
      fixture.client.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
    const choices = [
      { slug: 'mountain-tour', departureId: fixture.departureId },
      { slug: 'mountain-tour' },
    ];
    const profiles = await firstValueFrom(
      service.getTourProfiles({
        locale: 'vi',
        choices,
        party: { adultCount: 2, childCount: 0, infantCount: 1 },
      }),
    );
    expect(profiles.items).toHaveLength(2);
    expect(profiles.items[0]).toMatchObject({
      title: 'Mountain tour',
      durationDays: 3,
      reviewCount: 0,
      highlights: ['River cruise'],
      departure: { id: fixture.departureId, remainingSeats: 16 },
      totalVnd: 15800000,
    });
    expect(profiles.items[1].departure).toBeNull();
    expect(
      (await firstValueFrom(service.getTourProfiles({ locale: 'en', choices })))
        .items,
    ).toHaveLength(0);
  });

  it('compares the entire group beyond twelve departures and honors zero and missing infant prices', async () => {
    const client =
      fixture.client.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
    const dates = Array.from(
      { length: 12 },
      (_, i) => '2031-06-' + String(i + 1).padStart(2, '0'),
    );

    for (const date of dates) {
      await fixture.departure(2, date);
    }

    await fixture.departure(3, '2031-06-13', 0, null);
    const id = await fixture.departure(3, '2031-06-14');
    const query = {
      locale: 'vi',
      adultCount: 2,
      childCount: 0,
      infantCount: 1,
      maxTotal: 15800000,
      filters: {
        q: 'ha giang',
        departureFrom: '2031-06-01',
        departureTo: '2031-06-30',
        destinationIds: [],
        featuredSlugs: [],
      },
    };

    try {
      const result = await firstValueFrom(client.compareGroupTours(query));
      expect(result.quotes).toMatchObject([
        {
          departureId: id,
          totalVnd: 15800000,
          remainingSeats: 3,
          infantPriceVnd: 0,
        },
      ]);
      expect(
        (
          await firstValueFrom(
            client.compareGroupTours({ ...query, maxTotal: 15799999 }),
          )
        ).quotes,
      ).toEqual([]);
    } finally {
      await fixture.postgres.query(
        "DELETE FROM departures WHERE tour_id=$1 AND departure_date BETWEEN '2031-06-01' AND '2031-06-30'",
        [fixture.tourId],
      );
    }
  });

  async function options(query: string) {
    const response = await fetch(
      `${base}/public/tours/search/options?${query}`,
    );
    expect(response.status).toBe(200);

    return response.json() as Promise<PublicTourSearchOptions>;
  }

  it('pages published tours by locale while keeping the full list for related tours', async () => {
    await fixture.postgres.query(`
      WITH added AS (
        INSERT INTO tours (id, slug, deleted_at)
        SELECT gen_random_uuid(), 'trip-' || n, CASE WHEN n = 15 THEN now() END
        FROM generate_series(1, 15) AS n RETURNING id, slug
      )
      INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
      SELECT id, CASE WHEN slug = 'trip-13' THEN 'en' ELSE 'vi' END, 1,
        '{"title":"Draft"}', CASE WHEN slug <> 'trip-14' THEN jsonb_build_object('title', slug) END,
        CASE WHEN slug <> 'trip-14' THEN now() END FROM added
    `);

    const first = await list('locale=vi&page=1');
    const second = await list('locale=vi&page=2');
    expect(first.total).toBe(13);
    expect(first.items).toHaveLength(12);
    expect(second.total).toBe(13);
    expect(second.items).toHaveLength(1);
    expect(first.items).toContainEqual(
      expect.objectContaining({
        slug: 'mountain-tour',
        publicPath: expect.stringMatching(/^\/retreats\/mountain-tour-\d+$/),
        locationLabel: 'Ha Giang',
        durationDays: 3,
        departureId: fixture.departureId,
        departureDate: '2030-01-12',
        fromPriceVnd: 7900000,
      }),
    );

    const all = await list('locale=vi');
    expect(all.items).toEqual([...first.items, ...second.items]);
    expect(new Set(all.items.map(({ slug }) => slug)).size).toBe(13);
    expect(await list('locale=vi&page=3')).toEqual({ items: [], total: 13 });
    expect(await list('locale=en&page=1')).toMatchObject({
      items: [{ slug: 'trip-13', title: ['trip-13'] }],
      total: 1,
    });
    expect((await fetch(`${base}/public/tours?page=0`)).status).toBe(400);
  });

  it('searches public names and legacy labels before pagination', async () => {
    await fixture.postgres.query(`
      WITH added AS (
        INSERT INTO tours (id, slug, deleted_at)
        SELECT gen_random_uuid(), 'lake-' || n, CASE WHEN n = 15 THEN now() END
        FROM generate_series(1, 15) AS n RETURNING id, slug
      )
      INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
      SELECT id, CASE WHEN slug = 'lake-14' THEN 'en' ELSE 'vi' END, 1,
        '{"title":"Đà Lạt draft"}', jsonb_build_object(
          'title', CASE WHEN slug = 'lake-1' THEN 'Sáng Đà Lạt' ELSE slug END,
          'locationLabel', CASE WHEN slug <> 'lake-1' THEN 'Đà Lạt, Việt Nam' ELSE 'Tây Nguyên' END
        ), now() FROM added
    `);

    const first = await list('locale=vi&page=1&q=da+lat');
    const second = await list('locale=vi&page=2&q=ĐÀ+LẠT');
    expect(first.total).toBe(13);
    expect(first.items).toHaveLength(12);
    expect(second.items).toHaveLength(1);
    expect(await list('locale=vi&page=1&q=draft')).toEqual({
      items: [],
      total: 0,
    });
    expect(await list('locale=vi&page=1&q=%25')).toEqual({
      items: [],
      total: 0,
    });
  });

  it('matches any active published destination once and combines duration and keyword', async () => {
    const destinations = await fixture.postgres.query<{ id: string }[]>(`
      INSERT INTO destinations (name_vi,name_en,active) VALUES
        ('Đà Nẵng','Da Nang',true),('Hội An','Hoi An',true),('Huế','Hue',true),
        ('Điểm ẩn','Hidden',false),('Bản nháp','Draft',true)
      RETURNING id
    `);
    const ids = destinations.map(({ id }) => id);
    await fixture.postgres.query(
      `
      INSERT INTO tour_destinations (tour_id,locale,published,destination_id,position)
      SELECT $1,'vi',position<>5,id,position FROM unnest($2::uuid[]) WITH ORDINALITY AS d(id,position)
    `,
      [fixture.tourId, ids],
    );

    for (const destinationIds of [
      ids[1],
      ids.slice(0, 2).join(','),
      ids.slice(0, 3).join(','),
    ]) {
      expect(
        await list(
          `locale=vi&page=1&destinationIds=${destinationIds}&durationDays=3&q=da+nang`,
        ),
      ).toMatchObject({ items: [{ slug: 'mountain-tour' }], total: 1 });
    }

    for (const condition of [
      'q=hoi+an&durationDays=2',
      `destinationIds=${ids[0]}&q=missing`,
      `destinationIds=${ids[3]},${ids[4]}`,
    ]) {
      expect(await list(`locale=vi&page=1&${condition}`)).toEqual({
        items: [],
        total: 0,
      });
    }

    for (const query of ['durationDays=0', 'destinationIds=invalid']) {
      expect((await fetch(`${base}/public/tours?${query}`)).status).toBe(400);
    }

    const filters = await options('locale=vi');
    expect(filters.destinations).toHaveLength(3);
    expect(filters.destinations).toContainEqual({ id: ids[1], name: 'Hội An' });
    expect(await options('locale=vi&q=hoi+an')).toMatchObject({
      locations: ['Hội An'],
    });
    expect(await options('locale=en')).toMatchObject({ destinations: [] });
  });

  it('suggests only published tour and place names in the current language', async () => {
    await fixture.postgres.query(`
      WITH added AS (
        INSERT INTO tours (id, slug, deleted_at)
        SELECT gen_random_uuid(), 'forest-' || n, CASE WHEN n=3 THEN now() END
        FROM generate_series(1, 3) AS n RETURNING id, slug
      )
      INSERT INTO tour_locales (tour_id, locale, version, draft_page, published_page, published_at)
      SELECT id, CASE WHEN slug = 'forest-2' THEN 'en' ELSE 'vi' END, 1,
        '{"title":"Đà Lạt draft"}', jsonb_build_object(
          'title', 'Đà Lạt ' || slug, 'locationLabel', 'Đà Lạt'
        ), now() FROM added
    `);

    const suggested = await options('locale=vi&q=da+lat');
    expect(suggested.titles).toContain('Đà Lạt forest-1');
    expect(suggested.locations).toContain('Đà Lạt');

    for (const title of [
      'Đà Lạt draft',
      'Đà Lạt forest-2',
      'Đà Lạt forest-3',
    ]) {
      expect(suggested.titles).not.toContain(title);
    }

    expect(await options('locale=en&q=da+lat')).toMatchObject({
      titles: ['Đà Lạt forest-2'],
    });
    expect(await options('locale=vi')).toMatchObject({ durations: [3] });
  });

  it('requires price, dates and live seats on the same departure', async () => {
    const full = await fixture.departure(4, '2030-03-10');
    const affordable = await fixture.departure(10, '2030-03-20');
    await fixture.departure(10, '2030-03-20');
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = CASE WHEN id = $1 THEN 3000000 ELSE 5000000 END WHERE id IN ($1, $2)',
      [full, affordable],
    );
    const hold = await fixture.create(
      { ...fixture.body, departureId: full },
      { 'x-test-booking-staff': '1' },
    );
    expect(hold.status).toBe(201);
    await hold.arrayBuffer();

    const march = 'page=1&departureFrom=2030-03-01&departureTo=2030-03-31';
    expect(await list(`${march}&maxPrice=4000000&availableOnly=true`)).toEqual({
      items: [],
      total: 0,
    });
    expect(await list(`${march}&availableOnly=true`)).toMatchObject({
      items: [
        {
          departureId: affordable,
          departureDate: '2030-03-20',
          fromPriceVnd: 5000000,
        },
      ],
      total: 1,
    });
    expect(
      await list(
        'departureFrom=2030-03-20&departureTo=2030-03-20&minPrice=5000000&maxPrice=5000000',
      ),
    ).toMatchObject({
      items: [{ departureId: affordable }],
      total: 1,
    });
    expect(await list(`${march}&maxPrice=4000000`)).toMatchObject({
      items: [{ departureId: full, fromPriceVnd: 3000000 }],
      total: 1,
    });
  });

  it('sorts the entire result by minimum price or earliest matching departure before paging', async () => {
    await fixture.postgres.query(`
      WITH added AS (
        INSERT INTO tours (id, slug)
        SELECT gen_random_uuid(), 'sorted-' || n FROM generate_series(1, 13) AS n
        RETURNING id, slug
      ), published AS (
        INSERT INTO tour_locales (tour_id,locale,version,draft_page,published_page,published_at)
        SELECT id,'vi',1,'{}',jsonb_build_object('title',slug),now() FROM added
      )
      INSERT INTO departures (id,tour_id,departure_date,capacity,price_vnd,status)
      SELECT gen_random_uuid(),id,'2030-05-20'::date - split_part(slug,'-',2)::int,
        10,split_part(slug,'-',2)::int * 1000000,'open' FROM added
    `);
    const query = 'locale=vi&q=sorted';
    const client =
      fixture.client.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
    const compare = async (sort?: string) => {
      const { quotes } = await firstValueFrom(
        client.compareGroupTours({
          locale: 'vi',
          adultCount: 1,
          childCount: 0,
          infantCount: 0,
          maxTotal: 13000000,
          filters: { q: 'sorted', sort, destinationIds: [], featuredSlugs: [] },
        }),
      );

      return quotes.map((item) => item.slug);
    };
    expect(await compare()).toEqual(['sorted-1', 'sorted-2', 'sorted-3']);
    expect(await compare('soonest')).toEqual([
      'sorted-13',
      'sorted-12',
      'sorted-11',
    ]);
    await fixture.postgres
      .query(`INSERT INTO departures(id,tour_id,departure_date,capacity,price_vnd,status)
      SELECT gen_random_uuid(),id,'2030-05-28',8,1100000,'open' FROM tours WHERE slug='sorted-1'`);
    expect(await compare()).toEqual(['sorted-1', 'sorted-2', 'sorted-3']);
    expect(await list(`${query}&page=2&sort=price-desc`)).toMatchObject({
      items: [{ slug: 'sorted-1' }],
      total: 13,
    });
    expect(await list(`${query}&page=2&sort=price-asc`)).toMatchObject({
      items: [{ slug: 'sorted-13' }],
      total: 13,
    });
    expect(await list(`${query}&page=2&sort=soonest`)).toMatchObject({
      items: [{ slug: 'sorted-1' }],
      total: 13,
    });
  });

  it('prioritizes available featured journeys before pagination and honors the visitor sort', async () => {
    const [{ id }] = await fixture.postgres.query<{ id: UUID }[]>(`
      WITH added AS (
        INSERT INTO tours (id, slug)
        SELECT gen_random_uuid(), 'priority-' || n FROM generate_series(1, 15) AS n
        RETURNING id, slug
      ), published AS (
        INSERT INTO tour_locales (tour_id,locale,version,draft_page,published_page,published_at)
        SELECT id,'vi',1,'{}',jsonb_build_object('title',slug),now() FROM added
      ), trips AS (
        INSERT INTO departures (id,tour_id,departure_date,capacity,price_vnd,status)
        SELECT gen_random_uuid(),id,'2030-08-01'::date + split_part(slug,'-',2)::int,
          10,split_part(slug,'-',2)::int * 1000000,'open' FROM added
        WHERE slug NOT IN ('priority-14','priority-15')
      )
      SELECT id FROM added WHERE slug='priority-14'
    `);
    const full = await fixture.departure(4, '2030-07-01', 0, 0, 'open', id);
    const hold = await fixture.create(
      { ...fixture.body, departureId: full },
      { 'x-test-booking-staff': '1' },
    );
    expect(hold.status).toBe(201);
    await hold.arrayBuffer();

    const query = 'locale=vi&q=priority';
    const first = await list(`${query}&page=1`);
    const second = await list(`${query}&page=2`);
    expect(first.total).toBe(15);
    expect(first.items.slice(0, 3).map(({ slug }) => slug)).toEqual([
      'priority-13',
      'priority-12',
      'priority-1',
    ]);
    expect(second.items.map(({ slug }) => slug)).toEqual([
      'priority-11',
      'priority-14',
      'priority-15',
    ]);
    expect((await list(`${query}&page=1&sort=soonest`)).items[0].slug).toBe(
      'priority-14',
    );
    expect((await list(`${query}&page=1&sort=price-asc`)).items[0].slug).toBe(
      'priority-1',
    );
  });

  it('quotes the selected departure without consuming seats', async () => {
    const id = await fixture.departure(3);
    await fixture.postgres.query(
      'UPDATE departures SET price_vnd = 1500000 WHERE id = $1',
      [id],
    );
    const url =
      base +
      '/public/tours/mountain-tour/quote?locale=vi&departureId=' +
      id +
      '&adultCount=2&childCount=0&infantCount=1';

    for (const response of [await fetch(url), await fetch(url)]) {
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        departureId: id,
        remainingSeats: 3,
        priceVnd: 1500000,
        infantPriceVnd: 0,
        totalVnd: 3000000,
      });
    }
  });

  it('checks all guests, missing prices and public availability separately for same-day departures', async () => {
    const small = await fixture.departure(2);
    const big = await fixture.departure(12, '2030-01-12', 0, null);
    const today = await fixture.departure(12, '2030-01-10');
    const closed = await fixture.departure(12, '2030-01-12', 0, 0, 'closed');
    const read = async (
      departureId: string,
      adultCount = 2,
      infantCount = 1,
    ) => {
      const query = new URLSearchParams({
        departureId,
        locale: 'vi',
        adultCount: String(adultCount),
        childCount: '0',
        infantCount: String(infantCount),
      });
      const response = await fetch(
        base + '/public/tours/mountain-tour/quote?' + query,
      );
      expect(response.status).toBe(200);

      return response.json();
    };

    expect(await read(small)).toMatchObject({
      issue: 'notEnoughSeats',
      remainingSeats: 2,
    });
    expect(await read(big)).toMatchObject({
      issue: 'priceOnRequest',
      remainingSeats: 12,
    });
    expect(await read(big, 10, 0)).toMatchObject({ totalVnd: 79000000 });
    expect(await read(big, 10)).toMatchObject({ issue: 'largeGroup' });
    expect(await read(big, 0)).toMatchObject({ issue: 'adultRequired' });
    expect(await read(today)).toMatchObject({ issue: 'sameDay' });
    expect(await read(closed)).toMatchObject({ issue: 'unavailableDeparture' });
    expect(
      (
        await fetch(
          base +
            '/public/tours/mountain-tour/quote?locale=en&departureId=' +
            big +
            '&adultCount=1&childCount=0&infantCount=0',
        )
      ).status,
    ).toBe(404);
  });

  async function publishedDepartures() {
    const response = await fetch(
      `${base}/public/tours/mountain-tour?locale=vi`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');

    return ((await response.json()) as PublicTourDetail).departures;
  }

  it('shows current prices and remaining seats without taking a place', async () => {
    const departureId = await fixture.departure(4, '2030-01-12', 5900000, 0);
    const staff = { 'x-test-booking-staff': '1' };
    const booking = { ...fixture.body, departureId };
    const confirmed = await fixture.create(booking, staff);
    expect(confirmed.status).toBe(201);

    const { id } = (await confirmed.json()) as { id: string };
    const confirmation = await fetch(`${base}/bookings/${id}/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...staff },
      body: '{}',
    });
    expect(confirmation.status).toBe(201);
    await confirmation.arrayBuffer();

    expect(await publishedDepartures()).toContainEqual({
      id: departureId,
      code: expect.any(String),
      departureDate: '2030-01-12',
      priceVnd: 7900000,
      childPriceVnd: 5900000,
      infantPriceVnd: 0,
      remainingSeats: 0,
    });

    const pending = await fixture.create(fixture.body, staff);
    expect(pending.status).toBe(201);
    await pending.arrayBuffer();

    expect(await publishedDepartures()).toContainEqual(
      expect.objectContaining({ id: fixture.departureId, remainingSeats: 12 }),
    );

    now = new Date('2030-01-11T03:00:01.000Z');

    for (const departures of [
      await publishedDepartures(),
      await publishedDepartures(),
    ]) {
      expect(departures).toContainEqual(
        expect.objectContaining({
          id: fixture.departureId,
          remainingSeats: 16,
        }),
      );
    }
  });
});
