import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { CatalogIdDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  ReplyToTourReviewDto,
  ModerateTourReviewDto,
  TourReviewListDto,
} from '@common/interfaces/gateway/booking/reservation-request.dto';
import {
  BOOKING_SERVICE_NAME,
  type BookingServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpc,
  requestGrpcReadData,
  type GrpcReadContext,
} from '@common/utils/rpc.util';

@ApiTags('Reviews')
@Authorization({ secured: true })
@Controller('reviews')
export class ReviewsController implements OnModuleInit {
  private bookings: BookingServiceClient;
  private identity: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.bookings =
      this.bookingClient.getService<BookingServiceClient>(BOOKING_SERVICE_NAME);
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Post(':id/moderation')
  @Permissions([
    PERMISSION.UI_DASHBOARD_REVIEWS,
    PERMISSION.REVIEW_GET_ALL,
    PERMISSION.REVIEW_MODERATE,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Hide or restore a tour review with a reason' })
  moderate(
    @Param() { id }: CatalogIdDto,
    @Body() { action, reason }: ModerateTourReviewDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.moderateTourReview,
      { id, action, reason },
      { processId },
    );
  }

  @Post(':id/reply')
  @Permissions([
    PERMISSION.UI_DASHBOARD_REVIEWS,
    PERMISSION.REVIEW_GET_ALL,
    PERMISSION.REVIEW_REPLY,
  ])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Reply to a tour review as the organizer' })
  reply(
    @Param() { id }: CatalogIdDto,
    @Body() { reply }: ReplyToTourReviewDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.bookings.replyToTourReview,
      { id, reply },
      { processId },
    );
  }

  @Get()
  @Permissions([PERMISSION.UI_DASHBOARD_REVIEWS, PERMISSION.REVIEW_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List tour reviews and public ratings for staff' })
  async list(
    @Query() query: TourReviewListDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    const { items, total, summary, tours } = await requestGrpcReadData(
      this.bookings.listTourReviews,
      query,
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
    const byId = new Map(
      authors.map((author) => [author.userId, author.fullName]),
    );

    return {
      total,
      summary,
      tours,
      items: items.map(({ customerUserId, createdAt, images, ...review }) => ({
        ...review,
        authorName: byId.get(customerUserId),
        createdAt: new Date(createdAt).toISOString(),
        images: images.map(({ url }) => ({ url })),
      })),
    };
  }
}
