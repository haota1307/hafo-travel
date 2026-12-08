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
  UseInterceptors,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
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
import { requestGrpc } from '@common/utils/rpc.util';
import { InquiryCooldownInterceptor } from '@bff/inquiry/interceptors/inquiry-cooldown.interceptor';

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
  ) {}

  onModuleInit() {
    this.inquiries =
      this.bookingClient.getService<InquiryServiceClient>(INQUIRY_SERVICE_NAME);
    this.identity = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Post()
  @UseInterceptors(InquiryCooldownInterceptor)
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
    @ProcessId() processId: string,
  ) {
    const contact = { name, email, phoneNumber, message, retreatSlug };

    if (!departureSelection) {
      return requestGrpc(this.inquiries.createPublicInquiry, contact, {
        processId,
      });
    }

    const {
      departureId,
      departureDate,
      locale,
      adultCount,
      childCount,
      infantCount,
    } = departureSelection;

    if (!retreatSlug || adultCount + childCount + infantCount === 0) {
      throw new BadRequestException('Invalid departure selection');
    }

    return requestGrpc(
      this.inquiries.createPublicInquiry,
      {
        ...contact,
        departureSelection: {
          departureId,
          departureDate,
          locale,
          adultCount,
          childCount,
          infantCount,
        },
      },
      { processId },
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
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.createManagedInquiry,
      {
        contact: { name, email, phoneNumber, message, retreatSlug },
        processing: { status, ownerUserId, followUp, note },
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
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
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
      { processId },
    );
  }

  @Get('overview')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Read the daily consultation queue and recent inquiries',
  })
  overview(@ProcessId() processId: string) {
    return requestGrpc(this.inquiries.getInquiryOverview, {}, { processId });
  }

  @Get('owners')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'List staff available to handle inquiries' })
  owners(@ProcessId() processId: string) {
    return requestGrpc(this.identity.listInquiryOwners, {}, { processId });
  }

  @Get(':id')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_GET_ALL])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Read a consultation inquiry' })
  get(@Param() { id }: InquiryIdDto, @ProcessId() processId: string) {
    return requestGrpc(this.inquiries.getInquiry, { id }, { processId });
  }

  @Patch('bulk')
  @Permissions([PERMISSION.UI_DASHBOARD_INQUIRIES, PERMISSION.INQUIRY_UPDATE])
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Update status or owner of multiple inquiries' })
  bulkUpdate(
    @Body() { ids, status, ownerUserId }: BulkUpdateInquiriesRequestDto,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.bulkUpdateInquiries,
      { ids, status, ownerUserId },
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
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.inquiries.updateInquiry,
      { id, processing: { status, ownerUserId, followUp, note } },
      { processId },
    );
  }
}
