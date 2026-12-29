import { loadSync, type ServiceDefinition } from '@grpc/proto-loader';
import {
  BadRequestException,
  Body,
  Controller,
  Patch,
  Post,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';

import { GRPC_SERVICES, grpcOptions } from '@common/configuration/grpc.config';
import { TOUR_PAGE_REQUEST_MAX_BYTES } from '@common/constants/tour.constants';
import { WriteTourPageDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  BOOKING_V1_PACKAGE_NAME,
  CATALOG_SERVICE_METHODS,
  CATALOG_SERVICE_NAME,
  type TourBlock,
  type TourDetail,
  type TourPage,
  type WriteTourPageRequest,
} from '@common/interfaces/grpc/booking/v1/booking';

import { mapTourDetail } from '@bff/booking/mappers/tour.mapper';
import { tourPageBodyParser } from '@bff/booking/middlewares/tour-page-body-parser.middleware';

const page: TourPage = {
  title: 'Mountain tour',
  description: '',
  headline: [],
  locationLabel: 'Mountains',
  destinationIds: [],
  dates: '',
  guests: '',
  images: [],
  cardTitle: [],
  cardProperties: [],
  about: ['Introduction'],
  included: [],
  special: [],
  schedule: [],
  scheduleDescription: [],
  itinerary: [],
  team: [],
  excluded: [],
  relatedSlugs: [],
};

const hiddenIntroduction: TourBlock = {
  id: 'about',
  kind: 'about',
  hidden: true,
  title: '',
  variant: '',
  text: [],
  images: [],
  caption: '',
  days: [],
};

function layoutWith(blocks: TourBlock[]): NonNullable<TourPage['layout']> {
  return { hero: 'mosaic', relatedHidden: false, blocks };
}

describe('BFF tour page contract', () => {
  const { options } = grpcOptions(GRPC_SERVICES.BOOKING_SERVICE);
  const definitions = loadSync(options?.protoPath ?? [], options?.loader);
  const catalog = definitions[
    `${BOOKING_V1_PACKAGE_NAME}.${CATALOG_SERVICE_NAME}`
  ] as ServiceDefinition;
  const getTour = catalog[CATALOG_SERVICE_METHODS.GET_TOUR];
  const saveDraft = catalog[CATALOG_SERVICE_METHODS.SAVE_TOUR_DRAFT];
  const publishTour = catalog[CATALOG_SERVICE_METHODS.PUBLISH_TOUR];
  const pipe = new ValidationPipe({ transform: true });

  function validate(value: TourPage): Promise<WriteTourPageDto> {
    return pipe.transform(
      { version: 7, page: value },
      { type: 'body', metatype: WriteTourPageDto },
    );
  }

  it('accepts 40 food images and team members and rejects 41 of either', async () => {
    const member = { name: 'Guide', role: 'Host', bio: [] };
    const image = { asset: '/public-site/images/sample.webp' };
    const team = Array.from({ length: 40 }, () => member);
    const food = {
      description: [],
      meals: [],
      diets: [],
      images: Array.from({ length: 40 }, () => image),
    };

    await expect(validate({ ...page, team, food })).resolves.toBeDefined();
    await expect(
      validate({ ...page, team: [...team, member] }),
    ).rejects.toThrow(BadRequestException);
    await expect(
      validate({ ...page, food: { ...food, images: [...food.images, image] } }),
    ).rejects.toThrow(BadRequestException);
  });

  it.each([undefined, layoutWith([])])(
    'preserves layout %j through the draft request and response',
    async (layout) => {
      const draft = await validate(layout ? { ...page, layout } : page);
      const request = saveDraft.requestDeserialize(
        saveDraft.requestSerialize(draft),
      ) as WriteTourPageRequest;
      const detail = getTour.responseDeserialize(
        getTour.responseSerialize({ page: request.page }),
      ) as TourDetail;

      expect(mapTourDetail(detail).page?.layout).toEqual(layout);
    },
  );

  it('forwards the hidden introduction flag on publish', async () => {
    const input = await validate({
      ...page,
      layout: layoutWith([hiddenIntroduction]),
    });
    const request = publishTour.requestDeserialize(
      publishTour.requestSerialize(input),
    );

    expect(request).toMatchObject({
      page: { layout: { blocks: [{ id: 'about', hidden: true }] } },
    });
  });

  it('rejects an overlong block ID', async () => {
    const layout = layoutWith([{ ...hiddenIntroduction, id: 'a'.repeat(37) }]);

    await expect(validate({ ...page, layout })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('rejects an overlong rich text link', async () => {
    const layout = layoutWith([
      {
        ...hiddenIntroduction,
        id: '50d8e2b4-5387-42a8-8178-b48a0a4489ca',
        kind: 'text',
        text: [
          {
            style: 'paragraph',
            runs: [
              {
                text: 'Link',
                bold: false,
                italic: false,
                href: `/${'a'.repeat(2048)}`,
              },
            ],
          },
        ],
      },
    ]);

    await expect(validate({ ...page, layout })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('expands the JSON limit only on draft and publish writes', async () => {
    @Controller('tours')
    class ToursFixture {
      @Patch(':id/drafts/:locale')
      draft(@Body() input: WriteTourPageDto) {
        return { version: input.version };
      }

      @Post(':id/publish/:locale')
      publish(@Body() input: WriteTourPageDto) {
        return { version: input.version };
      }
    }

    const module = await Test.createTestingModule({
      controllers: [ToursFixture],
    }).compile();
    const app = module.createNestApplication({ logger: false });
    const prefix = 'api/admin';
    app.setGlobalPrefix(prefix);
    app.use(tourPageBodyParser(prefix));
    app.useGlobalPipes(new ValidationPipe({ transform: true }));

    try {
      await app.listen(0, '127.0.0.1');

      const baseUrl = await app.getUrl();
      const largePage = {
        ...page,
        about: Array<string>(32).fill('a'.repeat(4000)),
      };

      async function send(method: string, route: string, value: TourPage) {
        const response = await fetch(`${baseUrl}/${prefix}/tours/${route}`, {
          method,
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ version: 7, page: value }),
        });
        await response.arrayBuffer();

        return response.status;
      }

      expect(await send('PATCH', 'record/drafts/vi', largePage)).toBe(200);
      expect(await send('POST', 'record/publish/vi', largePage)).toBe(201);
      expect(
        await send('PATCH', 'record/drafts/vi', {
          ...largePage,
          title: 'a'.repeat(257),
        }),
      ).toBe(400);
      expect(await send('PUT', 'record/drafts/vi', largePage)).toBe(413);
      expect(await send('POST', 'create', largePage)).toBe(413);

      const oversizedPage = {
        ...page,
        description: 'a'.repeat(TOUR_PAGE_REQUEST_MAX_BYTES),
      };

      expect(await send('PATCH', 'record/drafts/vi', oversizedPage)).toBe(413);
      expect(await send('POST', 'record/publish/vi', oversizedPage)).toBe(413);
    } finally {
      await app.close();
    }
  });
});
