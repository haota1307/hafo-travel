import {
  Controller,
  Get,
  Header,
  HttpException,
  Inject,
  type OnModuleInit,
  Param,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { Authorization } from '@common/decorators/authorization.decorator';
import {
  CatalogLocaleQueryDto,
  DepartureQuoteQueryDto,
  PublicTourIdPathDto,
  PublicTourListQueryDto,
  PublicTourSearchQueryDto,
  PublicTourReviewsQueryDto,
  PublicTourPathDto,
} from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  CATALOG_SERVICE_NAME,
  type CatalogServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
  WEBSITE_CONTENT_SERVICE_NAME,
  type WebsiteContentServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpcRead,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  mapPublicTourDetail,
  mapPublicTourList,
} from '@bff/booking/mappers/tour.mapper';

function maskAuthorName(name: string) {
  const parts = name.trim().normalize('NFC').split(/\s+/);

  if (!parts.every((part) => /^[\p{L}][\p{L}\p{M}'’-]*$/u.test(part))) {
    return undefined;
  }

  const last = parts.pop();
  const initial = last && Array.from(last)[0];

  return initial ? [...parts, initial + '.'].join(' ') : undefined;
}

@ApiTags('Public tours')
@Authorization({ secured: false })
@Controller('public/tours')
export class PublicToursController implements OnModuleInit {
  private catalog: CatalogServiceClient;
  private identity: IdentityServiceClient;
  private content: WebsiteContentServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.catalog =
      this.bookingClient.getService<CatalogServiceClient>(CATALOG_SERVICE_NAME);
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
    this.content = this.identityClient.getService<WebsiteContentServiceClient>(
      WEBSITE_CONTENT_SERVICE_NAME,
    );
  }

  private async featuredSlugs(locale: string, context: GrpcReadContext) {
    try {
      const { page } = await requestGrpcReadData(
        this.content.getPublicWebsitePage,
        { key: 'home', kind: 'builtin', locale },
        context,
      );
      const block = page?.blocks.find(
        ({ type, hidden }) => type === 'featured-retreats' && !hidden,
      );

      return block?.items.map(({ values }) => values.slug) ?? [];
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 404) {
        return [];
      }

      throw error;
    }
  }

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'List published tour cards in the requested language',
  })
  async list(
    @Query()
    { locale, page, destinationIds = [], ...filters }: PublicTourListQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    const featuredSlugs =
      page && !filters.sort
        ? await this.featuredSlugs(locale, grpcContext)
        : [];
    const result = await requestGrpcReadData(
      this.catalog.listPublicTours,
      { locale, page, filters: { ...filters, destinationIds, featuredSlugs } },
      grpcContext,
    );

    return mapPublicTourList(result);
  }

  @Get('search/options')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Get published tour filters or matching names' })
  searchOptions(
    @Query() { locale, q }: PublicTourSearchQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getPublicTourSearchOptions,
      { locale, q },
      grpcContext,
    );
  }

  @Get(':slug/quote')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Check live seats and prices for one public departure',
  })
  quote(
    @Param() { slug }: PublicTourPathDto,
    @Query()
    {
      locale,
      departureId,
      adultCount,
      childCount,
      infantCount,
    }: DepartureQuoteQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.quotePublicDeparture,
      { slug, locale, departureId, adultCount, childCount, infantCount },
      context,
    );
  }

  @Get(':slug/reviews')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read verified reviews on a published tour' })
  async reviews(
    @Param() { slug }: PublicTourPathDto,
    @Query()
    { locale, sort, rating, after, hasImages }: PublicTourReviewsQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { summary, items, nextCursor } = await requestGrpcReadData(
      this.catalog.listPublicTourReviews,
      { slug, locale, rating, sort, after, hasImages },
      context,
    );
    const userIds = [...new Set(items.map((item) => item.customerUserId))];
    const authors = userIds.length
      ? (
          await requestGrpcReadData(
            this.identity.listReviewAuthors,
            { userIds },
            context,
          )
        ).items
      : [];
    const byId = new Map(authors.map((author) => [author.userId, author]));

    return {
      summary,
      nextCursor,
      items: items.map(
        ({ id, customerUserId, rating, comment, createdAt, images, reply }) => {
          const author = byId.get(customerUserId);

          return {
            id,
            rating,
            comment,
            reply,
            images: images.map(({ url }) => ({ url })),
            createdAt: new Date(createdAt).toISOString(),
            authorName: maskAuthorName(author?.fullName ?? ''),
            avatarUrl: author?.avatarUrl,
          };
        },
      ),
    };
  }

  @Get(':slug')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Read a published tour and its open upcoming departures',
  })
  get(
    @Param() { slug }: PublicTourPathDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getPublicTour,
      { slug, locale },
      grpcContext,
    ).pipe(map(mapPublicTourDetail));
  }

  @Get('by-id/:publicId')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a published tour by public ID' })
  getByPublicId(
    @Param() { publicId }: PublicTourIdPathDto,
    @Query() { locale }: CatalogLocaleQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.catalog.getPublicTour,
      { slug: '', publicId, locale },
      grpcContext,
    ).pipe(map(mapPublicTourDetail));
  }
}
