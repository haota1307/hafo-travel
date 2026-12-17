import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  type OnModuleInit,
  Param,
  Patch,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import {
  BulkUpdateInquiriesRequestDto,
  CreateManagedInquiryRequestDto,
  CreatePublicInquiryRequestDto,
  InquiryIdDto,
  InquiryIdsDto,
  ListInquiriesRequestDto,
  UpdateInquiryRequestDto,
} from '@common/interfaces/gateway/inquiry/inquiry-request.dto';
import {
  INQUIRY_SERVICE_NAME,
  type InquiryServiceClient,
} from '@common/interfaces/grpc/booking/v1/booking';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpc,
  requestGrpcData,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { IdempotencyKey } from '@bff/common/decorators/idempotency-key.decorator';
import { InquiryCooldownService } from '@bff/inquiry/services/inquiry-cooldown.service';

@ApiTags('Inquiries')
@Authorization({ secured: true })
@Controller('inquiries')
export class InquiryController implements OnModuleInit {
  private inquiries: InquiryServiceClient;
  private identity: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.BOOKING_SERVICE)
    private readonly bookingClient: ClientGrpc,
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
    private readonly cooldown: InquiryCooldownService,
  ) {}

  onModuleInit() {
    this.inquiries =
      this.bookingClient.getService<InquiryServiceClient>(INQUIRY_SERVICE_NAME);
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Post()
  @Authorization({ secured: false })
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Submit a public consultation inquiry' })
  create(
    @Body()
    {
      name,
      email,
      phoneNumber,
      message,
      retreatSlug,
      departureSelection,
    }: CreatePublicInquiryRequestDto,
    @Req() request: Request,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    const contact = { name, email, phoneNumber, message, retreatSlug };

    if (
      departureSelection &&
      (!retreatSlug ||
        departureSelection.adultCount +
          departureSelection.childCount +
          departureSelection.infantCount ===
          0)
    ) {
      throw new BadRequestException('Invalid departure selection');
    }

    return this.cooldown.submit(
      request,
      {
        ...contact,
        departureSelection: departureSelection && {
          departureId: departureSelection.departureId,
          departureDate: departureSelection.departureDate,
          locale: departureSelection.locale,
          adultCount: departureSelection.adultCount,
          childCount: departureSelection.childCount,
          infantCount: departureSelection.infantCount,
        },
        idempotencyKey,
      },
      (payload, replayOnly) =>
        requestGrpcData(
          replayOnly
            ? this.inquiries.replayPublicInquiry
            : this.inquiries.createPublicInquiry,
          payload,
          { processId, retryOwned: Boolean(idempotencyKey) },
        ),
    );
  }

  @Post('manage')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_CREATE])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Create a consultation inquiry from the dashboard' })
  createManaged(
    @Body()
    {
      name,
      email,
      phoneNumber,
      message,
      retreatSlug,
      status,
      ownerUserId,
      followUp,
      note,
    }: CreateManagedInquiryRequestDto,
    @UserData() actor: AuthenticatedActor,
    @IdempotencyKey() idempotencyKey: string | undefined,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.createManagedInquiry,
      {
        contact: { name, email, phoneNumber, message, retreatSlug },
        processing: { status, ownerUserId, followUp, note },
        idempotencyKey,
        actorUserId: actor.userId,
      },
      { processId },
    );
  }

  @Get()
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List consultation inquiries' })
  list(
    @Query()
    {
      page,
      limit,
      search,
      status,
      owner,
      queue,
      sortBy,
      sortOrder,
    }: ListInquiriesRequestDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.inquiries.listInquiries,
      {
        page,
        limit,
        search,
        status: status ?? [],
        owner: owner ?? [],
        queue,
        sortBy,
        sortOrder,
      },
      grpcContext,
    );
  }

  @Get('overview')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Read the daily consultation queue and recent inquiries',
  })
  overview(@ReadGrpcContext() grpcContext: GrpcReadContext) {
    return requestGrpcRead(this.inquiries.getInquiryOverview, {}, grpcContext);
  }

  @Get('owners')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List staff available to handle inquiries' })
  owners(@ReadGrpcContext() grpcContext: GrpcReadContext) {
    return requestGrpcRead(this.identity.listInquiryOwners, {}, grpcContext);
  }

  @Get(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a consultation inquiry' })
  get(
    @Param() { id }: InquiryIdDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(this.inquiries.getInquiry, { id }, grpcContext);
  }

  @Patch('bulk')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_UPDATE])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update status or owner of multiple inquiries' })
  bulkUpdate(
    @Body() { ids, status, ownerUserId }: BulkUpdateInquiriesRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.bulkUpdateInquiries,
      { ids, status, ownerUserId, actorUserId: actor.userId },
      { processId },
    );
  }

  @Post('bulk-delete')
  @HttpCode(HttpStatus.OK)
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_DELETE])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Soft delete multiple consultation inquiries' })
  bulkDelete(
    @Body() { ids }: InquiryIdsDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.bulkDeleteInquiries,
      { ids, actorUserId: actor.userId },
      { processId },
    );
  }

  @Delete(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_DELETE])
  @ApiOperation({ summary: 'Soft delete a consultation inquiry' })
  delete(
    @Param() { id }: InquiryIdDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.deleteInquiry,
      { id, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_UPDATE])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Update handling details of a consultation inquiry',
  })
  update(
    @Param() { id }: InquiryIdDto,
    @Body() { status, ownerUserId, followUp, note }: UpdateInquiryRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.updateInquiry,
      {
        id,
        actorUserId: actor.userId,
        processing: { status, ownerUserId, followUp, note },
      },
      { processId },
    );
  }
}
