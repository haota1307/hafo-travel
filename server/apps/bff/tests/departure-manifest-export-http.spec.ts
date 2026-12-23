import { inflateRawSync } from 'node:zlib';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import type { Booking } from '@common/interfaces/grpc/booking/v1/booking';

import { DepartureOperationsController } from '@bff/booking/controllers/departure-operations.controller';
import {
  bookingFixture,
  describePostgres,
} from '@bff/test/fixtures/booking.fixture';
import { DepartureOperationsRpcController } from '@booking/departure-operations/controllers/departure-operations.controller';
import { DepartureOperatorRepository } from '@booking/departure-operations/repositories/departure-operator.repository';
import { DepartureOperationsRepository } from '@booking/departure-operations/repositories/departure-operations.repository';
import { DepartureOperationsService } from '@booking/departure-operations/services/departure-operations.service';

function workbookParts(bytes: Buffer) {
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  const parts = new Map<string, string>();
  let directory = bytes.readUInt32LE(end + 16);

  for (let i = 0; i < bytes.readUInt16LE(end + 10); i += 1) {
    expect(bytes.readUInt32LE(directory)).toBe(0x02014b50);
    const size = bytes.readUInt32LE(directory + 20);
    const nameLength = bytes.readUInt16LE(directory + 28);
    const extraLength = bytes.readUInt16LE(directory + 30);
    const commentLength = bytes.readUInt16LE(directory + 32);
    const name = bytes.toString(
      'utf8',
      directory + 46,
      directory + 46 + nameLength,
    );
    const local = bytes.readUInt32LE(directory + 42);
    expect(bytes.readUInt32LE(local)).toBe(0x04034b50);
    const start =
      local +
      30 +
      bytes.readUInt16LE(local + 26) +
      bytes.readUInt16LE(local + 28);
    const contents = bytes.subarray(start, start + size);
    const method = bytes.readUInt16LE(directory + 10);
    expect([0, 8]).toContain(method);
    parts.set(
      name,
      (method === 8 ? inflateRawSync(contents) : contents).toString('utf8'),
    );
    directory += 46 + nameLength + extraLength + commentLength;
  }

  return parts;
}

describePostgres('departure manifest Excel export over BFF HTTP', () => {
  const fixture = bookingFixture();
  let base: string;

  beforeAll(async () => {
    await fixture.initialize();
    base = await fixture.start({
      now: () => new Date('2030-01-11T14:00:00Z'),
      rpc: {
        controllers: [DepartureOperationsRpcController],
        providers: [
          DepartureOperationsRepository,
          DepartureOperatorRepository,
          DepartureOperationsService,
        ],
      },
      http: {
        controllers: [DepartureOperationsController],
        providers: [
          {
            provide: GRPC_SERVICES.IDENTITY_SERVICE,
            useValue: { getService: () => ({}) },
          },
        ],
      },
      permissions: (request) => [
        'booking.create',
        'booking.confirm',
        'booking.cancel',
        'booking.change_departure',
        'UI:dashboard/bookings',
        'booking.get_all',
        'booking.get_detail',
        'UI:dashboard/departure-operations',
        'departure_operation.get_all',
        ...(request.get('x-test-no-detail')
          ? []
          : ['departure_operation.get_detail']),
        ...(request.get('x-test-export') ? ['departure_operation.export'] : []),
        'departure_operation.update',
        'departure_operation.attendance',
      ],
    });
  }, 20_000);

  afterAll(fixture.close, 20_000);

  it('downloads the current manifest as text cells in every operational status, with both permissions', async () => {
    const departureId = fixture.departureId;
    const path = base + '/departure-operations/' + departureId;
    const write = (url: string, method: string, body?: unknown) =>
      fetch(url, {
        method,
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      });
    const create = async (
      passengers: unknown[],
      adultCount = 1,
      confirm = true,
    ) => {
      const response = await fixture.create({
        ...fixture.body,
        adultCount,
        childCount: 0,
        infantCount: 0,
        passengers,
      });
      expect(response.status).toBe(201);
      const booking = (await response.json()) as Booking;

      if (confirm) {
        expect(
          (await write(base + '/bookings/' + booking.id + '/confirm', 'POST'))
            .status,
        ).toBe(201);
      }

      return booking;
    };
    const download = async (locale = 'vi') => {
      const response = await fetch(path + '/manifest/export?locale=' + locale, {
        headers: { 'x-test-export': '1' },
      });
      expect(response.status).toBe(200);
      expect(response.headers.get('content-type')).toBe(
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      expect(response.headers.get('content-disposition')).toMatch(
        /attachment;.*\.xlsx/,
      );
      expect(response.headers.get('cache-control')).toBe('private, no-store');
      const parts = workbookParts(Buffer.from(await response.arrayBuffer()));
      expect(parts.get('[Content_Types].xml')).toContain(
        'spreadsheetml.sheet.main+xml',
      );
      expect(parts.get('xl/workbook.xml')).toContain(
        locale === 'vi' ? 'Danh sách đoàn' : 'Passenger manifest',
      );

      return parts.get('xl/worksheets/sheet1.xml') ?? '';
    };

    expect((await fetch(path + '/manifest/export')).status).toBe(403);
    expect(
      (
        await fetch(path + '/manifest/export', {
          headers: { 'x-test-export': '1', 'x-test-no-detail': '1' },
        })
      ).status,
    ).toBe(403);

    const booking = await create(
      [
        {
          name: 'Nguyễn An',
          ageGroup: 'adult',
          dateOfBirth: '1995-01-02',
          gender: 'female',
          phoneNumber: '0901234567',
          note: '=1+1 & <b>',
        },
        { name: 'Nguyễn An', ageGroup: 'adult' },
      ],
      3,
    );
    const cancelled = await create([{ name: 'Khách hủy', ageGroup: 'adult' }]);
    const moved = await create([{ name: 'Khách chuyển', ageGroup: 'adult' }]);
    await create(
      [{ name: 'Khách chưa xác nhận', ageGroup: 'adult' }],
      1,
      false,
    );
    expect(
      (
        await write(base + '/bookings/' + cancelled.id + '/cancel', 'POST', {
          reason: 'other',
        })
      ).status,
    ).toBe(201);
    expect(
      (
        await write(
          base + '/bookings/' + moved.id + '/change-departure',
          'POST',
          { departureId: await fixture.departure() },
        )
      ).status,
    ).toBe(201);
    expect(
      (
        await write(path + '/meeting', 'PUT', {
          date: '2030-01-11',
          time: '22:00',
          locationName: 'Bến Thành',
          address: '01 Lê Lợi',
          contactPhone: '0902345678',
          notes: 'Đợi ở cửa số 2',
        })
      ).status,
    ).toBe(200);

    const before = await download();
    expect(before).toContain('Chuẩn bị');
    expect(before).toContain('2030-01-12');
    expect(before).toContain('Bến Thành');
    expect(before).toContain('01 Lê Lợi');
    expect(before).toContain('0902345678');
    expect(before).toContain('Đợi ở cửa số 2');
    expect(before).toContain('22:00');
    expect(before).toContain('1995-01-02');
    expect(before).toContain('Nữ');
    expect(before).toContain('Người lớn');
    expect(before).toContain('0901234567');
    expect(before).toContain('=1+1 &amp; &lt;b&gt;');
    expect(before).not.toMatch(/<f[\s>]/);
    expect(before.split(booking.code)).toHaveLength(4);
    expect(before.split('Nguyễn An')).toHaveLength(3);
    expect(before.split('Chưa điểm danh')).toHaveLength(4);
    expect(before).not.toMatch(/Khách (hủy|chuyển|chưa xác nhận)/);
    expect((await write(path + '/start-gathering', 'POST')).status).toBe(204);
    expect(
      (
        await write(path + '/attendance', 'PUT', {
          bookingId: booking.id,
          status: 'present',
        })
      ).status,
    ).toBe(204);

    const during = await download();
    expect(during).toContain('Đang tập trung');
    expect(during.split('Có mặt')).toHaveLength(3);
    expect(during.split('Chưa điểm danh')).toHaveLength(2);

    await fixture.postgres.query(
      "UPDATE departures SET operation_status = 'departed', status = 'closed' WHERE id = $1",
      [departureId],
    );
    const after = await download('en');
    expect(after).toContain('Departed');
    expect(after.split('Present')).toHaveLength(3);
    expect(after.split('Nguyễn An')).toHaveLength(3);
  });
});
