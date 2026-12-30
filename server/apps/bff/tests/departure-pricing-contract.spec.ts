import { status } from '@grpc/grpc-js';
import { loadSync, type ServiceDefinition } from '@grpc/proto-loader';
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { RequestHandler } from 'express';
import { of, throwError } from 'rxjs';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { MetadataKeys } from '@common/constants/common.constants';
import { RedisProvider } from '@common/configuration/redis.config';
import {
  BOOKING_V1_PACKAGE_NAME,
  CATALOG_SERVICE_METHODS,
  CATALOG_SERVICE_NAME,
  DEPARTURE_SERVICE_METHODS,
  DEPARTURE_SERVICE_NAME,
  INQUIRY_SERVICE_METHODS,
  INQUIRY_SERVICE_NAME,
  type CreatePublicInquiryRequest,
  type UpdateTourGuestAgeRulesRequest,
  type WriteDepartureRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { DeparturesController } from '@bff/booking/controllers/departures.controller';
import { ToursController } from '@bff/booking/controllers/tours.controller';
import { InquiryController } from '@bff/inquiry/controllers/inquiry.controller';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';

describe('BFF departure pricing and inquiry contract', () => {
  const departureId = '06aa7744-8a48-42ab-b271-f6db2604d5e1';
  const otherDepartureId = 'f5862ce3-da72-4e56-9e9d-a42cd678c7cc';
  const departureDate = '2030-01-30';
  const tourId = '0c397a37-1152-4bdf-be20-ca10293be89c';
  const departure = {
    tourId,
    departureDate,
    capacity: 20,
    priceVnd: 2_900_000,
    status: 'open',
  };
  const contact = {
    name: 'Test traveller',
    email: 'traveller@example.test',
    retreatSlug: 'mountain-tour',
  };
  const selection = {
    departureId,
    departureDate,
    locale: 'vi',
    adultCount: 2,
    childCount: 0,
    infantCount: 1,
  };
  const { options } = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE);
  const definitions = loadSync(options?.protoPath ?? [], options?.loader);

  function method(service: string, name: string) {
    const definition = definitions[
      `${BOOKING_V1_PACKAGE_NAME}.${service}`
    ] as ServiceDefinition;

    return definition[name];
  }

  const departureRpc = method(
    DEPARTURE_SERVICE_NAME,
    DEPARTURE_SERVICE_METHODS.UPDATE_DEPARTURE,
  );
  const ageRulesRpc = method(
    CATALOG_SERVICE_NAME,
    CATALOG_SERVICE_METHODS.UPDATE_TOUR_GUEST_AGE_RULES,
  );
  const inquiryRpc = method(
    INQUIRY_SERVICE_NAME,
    INQUIRY_SERVICE_METHODS.CREATE_PUBLIC_INQUIRY,
  );
  const updateDeparture = jest.fn((input: WriteDepartureRequest) => {
    const request = departureRpc.requestDeserialize(
      departureRpc.requestSerialize(input),
    );

    return of(request);
  });
  const updateTourGuestAgeRules = jest.fn(
    (input: UpdateTourGuestAgeRulesRequest) => {
      const request = ageRulesRpc.requestDeserialize(
        ageRulesRpc.requestSerialize(input),
      ) as UpdateTourGuestAgeRulesRequest;

      return of({ guestAgeRules: request.guestAgeRules });
    },
  );
  const receivedInquiry = jest.fn();
  const createPublicInquiry = (input: CreatePublicInquiryRequest) => {
    const request = inquiryRpc.requestDeserialize(
      inquiryRpc.requestSerialize(input),
    ) as CreatePublicInquiryRequest;
    receivedInquiry(request);

    if (request.departureSelection?.departureId === departureId) {
      return throwError(() => ({
        code: status.ABORTED,
        details: 'DEPARTURE_UNAVAILABLE',
      }));
    }

    return of({ id: '5b9545f2-5e1d-4b79-a1af-6d1721b91997' });
  };
  const cooldowns = new Map<string, string>();
  const redis = {
    eval: jest.fn(
      async (
        _script: string,
        _count: number,
        key: string,
        token: string,
        fingerprintOrOutcome: string,
        cooldownMs?: number,
      ) => {
        if (cooldownMs !== undefined) {
          if (cooldowns.has(key)) {
            return 'limited';
          }

          cooldowns.set(key, token);

          return 'accepted';
        }

        if (fingerprintOrOutcome === 'failed' && cooldowns.get(key) === token) {
          cooldowns.delete(key);
        }

        return null;
      },
    ),
  };
  let app: INestApplication;
  let baseUrl: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [DeparturesController, ToursController, InquiryController],
      providers: [
        InquiryCooldownService,
        {
          provide: GRPC_SERVICES.BOOKING_SERVICE,
          useValue: {
            getService: (name: string) =>
              ({
                [DEPARTURE_SERVICE_NAME]: { updateDeparture },
                [CATALOG_SERVICE_NAME]: { updateTourGuestAgeRules },
                [INQUIRY_SERVICE_NAME]: { createPublicInquiry },
              })[name],
          },
        },
        {
          provide: GRPC_SERVICES.IDENTITY_SERVICE,
          useValue: { getService: () => ({}) },
        },
        { provide: RedisProvider, useValue: { createClient: () => redis } },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    const authenticate: RequestHandler = (request, _response, next) => {
      Reflect.set(request, MetadataKeys.USER_DATA, { userId: 'tour-staff' });

      next();
    };

    app.use(authenticate);
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0, '127.0.0.1');
    baseUrl = await app.getUrl();
  });

  beforeEach(() => {
    cooldowns.clear();
    jest.clearAllMocks();
  });

  afterAll(async () => {
    await app?.close();
  });

  function send(method: 'PATCH' | 'POST', path: string, body: object) {
    return fetch(`${baseUrl}/${path}`, {
      method,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('preserves omission, zero and explicit clearing over the departure wire contract', async () => {
    const url = `departures/${departureId}?locale=vi`;
    const omitted = await send('PATCH', url, departure);
    const omittedFields = await omitted.json();
    expect(omitted.status).toBe(200);
    expect(omittedFields).not.toHaveProperty('childPriceVnd');
    expect(omittedFields).not.toHaveProperty('clearInfantPriceVnd', true);

    const changed = await send('PATCH', url, {
      ...departure,
      childPriceVnd: 0,
      infantPriceVnd: null,
    });
    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({
      childPriceVnd: 0,
      clearInfantPriceVnd: true,
    });
  });

  it('writes and resets age rules to the current default through the dedicated route', async () => {
    const url = `tours/${tourId}/guest-age-rules`;
    const guestAgeRules = { childMinAge: 2, adultMinAge: 12 };
    const changed = await send('PATCH', url, { guestAgeRules });
    expect(changed.status).toBe(200);
    expect(await changed.json()).toMatchObject({ guestAgeRules });

    const cleared = await send('PATCH', url, { guestAgeRules: null });
    expect(cleared.status).toBe(200);
    await cleared.arrayBuffer();
    expect(updateTourGuestAgeRules).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: tourId, useDefaultAgePolicy: true }),
      expect.anything(),
      expect.anything(),
    );
  });

  it('requires an adult to submit a departure inquiry', async () => {
    const response = await send('POST', 'inquiries', {
      ...contact,
      departureSelection: { ...selection, adultCount: 0, childCount: 1 },
    });

    expect(response.status).toBe(400);
    await response.arrayBuffer();
    expect(receivedInquiry).not.toHaveBeenCalled();
  });

  it('releases the cooldown after a stale departure and keeps it after a successful retry', async () => {
    const stale = await send('POST', 'inquiries', {
      ...contact,
      departureSelection: selection,
    });
    expect(stale.status).toBe(409);
    expect(await stale.json()).toMatchObject({
      message: 'DEPARTURE_UNAVAILABLE',
    });
    expect(receivedInquiry).toHaveBeenCalledWith(
      expect.objectContaining({ departureSelection: selection }),
    );
    const [, , key, token] = redis.eval.mock.calls[0];
    expect(redis.eval).toHaveBeenNthCalledWith(
      2,
      expect.any(String),
      1,
      key,
      token,
      'failed',
    );

    const retry = await send('POST', 'inquiries', {
      ...contact,
      departureSelection: { ...selection, departureId: otherDepartureId },
    });
    expect(retry.status).toBe(201);
    await retry.arrayBuffer();

    const duplicate = await send('POST', 'inquiries', contact);
    expect(duplicate.status).toBe(429);
    await duplicate.arrayBuffer();
    expect(receivedInquiry).toHaveBeenCalledTimes(2);
    expect(redis.eval).toHaveBeenCalledTimes(4);
  });
});
