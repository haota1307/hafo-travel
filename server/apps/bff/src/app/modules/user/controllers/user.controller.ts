import {
  BadGatewayException,
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Inject,
  type OnModuleInit,
  Post,
  Get,
  Header,
  HttpCode,
  Patch,
  Param,
  Query,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION, ROLE } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ProcessId } from '@common/decorators/process-id.decorator';
import { UserData } from '@common/decorators/user-data.decorator';
import type { AuthenticatedActor } from '@common/interfaces/common/authorization.interface';
import { ResponseDto } from '@common/interfaces/gateway/response.interface';
import { CreateUserRequestDto } from '@common/interfaces/gateway/user';
import {
  CustomerOverviewQueryDto,
  ListCustomersQueryDto,
  InternalUserInvitationLocaleRequestDto,
  UpdateCustomerProfileRequestDto,
  AccountsStatusRequestDto,
  InternalUserStatusRequestDto,
  InviteCustomerRequestDto,
  SetUserRolesRequestDto,
  UpdateOwnCustomerProfileRequestDto,
} from '@common/interfaces/gateway/user/user-request.dto';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import {
  requestGrpc,
  requestGrpcRead,
  type GrpcReadContext,
} from '@common/utils/rpc.util';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';

const invitationTimeoutMs = 15_000;

@ApiTags('User')
@Authorization({ secured: true })
@Controller('user')
export class UserController implements OnModuleInit {
  private users: IdentityServiceClient;

  constructor(
    @Inject(GRPC_SERVICES.IDENTITY_SERVICE)
    private readonly identityClient: ClientGrpc,
  ) {}

  onModuleInit() {
    this.users = this.identityClient.getService<IdentityServiceClient>(
      IDENTITY_SERVICE_NAME,
    );
  }

  @Post()
  @Permissions([PERMISSION.USER_CREATE, PERMISSION.USER_ASSIGN_ROLES])
  @ApiOkResponse({ type: ResponseDto<string> })
  @ApiOperation({ summary: 'Create a new user.' })
  create(
    @Body() body: CreateUserRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.createUser,
      { ...body, actorUserId: actor.userId },
      { processId },
    ).pipe(map((response) => response.message));
  }

  @Get('customers')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.CUSTOMER_GET_ALL])
  @ApiOperation({ summary: 'List registered customer accounts' })
  listCustomers(
    @Query()
    {
      page,
      limit,
      search,
      status,
      sortBy,
      sortOrder,
      locale,
    }: ListCustomersQueryDto,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.users.listCustomers,
      {
        page,
        limit,
        search,
        statuses: status ?? [],
        sort: sortBy ? { sortBy, sortOrder, locale } : undefined,
      },
      grpcContext,
    );
  }

  @Get('customers/overview')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.UI_DASHBOARD_CUSTOMERS, PERMISSION.CUSTOMER_GET_ALL])
  @ApiOperation({ summary: 'Count new customer accounts by period' })
  getCustomerOverview(
    @Query() query: CustomerOverviewQueryDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(this.users.getCustomerOverview, query, context);
  }

  @Get('customers/support-staff')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.CUSTOMER_UPDATE])
  @ApiOperation({ summary: 'List staff eligible to support customers' })
  listCustomerSupportStaff(@ReadGrpcContext() grpcContext: GrpcReadContext) {
    return requestGrpcRead(
      this.users.listCustomerSupportStaff,
      {},
      grpcContext,
    );
  }

  @Get('customers/:userId')
  @Header('Cache-Control', 'no-store')
  @Permissions([PERMISSION.CUSTOMER_GET_ALL])
  @ApiOperation({ summary: 'Read a customer account' })
  get(
    @Param('userId') userId: string,
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.users.getCustomer,
      { userId, actorUserId: actor.userId },
      grpcContext,
    ).pipe(map((response) => response.user));
  }

  @Post('customers')
  @Permissions([PERMISSION.CUSTOMER_CREATE])
  @ApiOperation({ summary: 'Create and invite a customer account' })
  invite(
    @Body() body: InviteCustomerRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.inviteCustomer,
      { ...body, actorUserId: actor.userId, locale: body.locale || 'vi' },
      { processId },
      invitationTimeoutMs,
    );
  }

  @Patch('customers/:userId')
  @Permissions([PERMISSION.CUSTOMER_UPDATE])
  @ApiOperation({ summary: 'Update the profile of a customer account' })
  update(
    @Param('userId') userId: string,
    @Body() body: UpdateCustomerProfileRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.updateCustomer,
      { ...body, userId, actorUserId: actor.userId },
      { processId },
    ).pipe(map((response) => response.user));
  }

  @Patch('customers/bulk/status')
  @Permissions([PERMISSION.CUSTOMER_UPDATE])
  @ApiOperation({ summary: 'Lock or unlock multiple customer accounts' })
  setManyStatuses(
    @Body() body: AccountsStatusRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.setCustomersStatus,
      { ...body, actorUserId: actor.userId },
      { processId },
    );
  }

  @Patch('customers/:userId/status')
  @Permissions([PERMISSION.CUSTOMER_UPDATE])
  @ApiOperation({ summary: 'Lock or unlock a customer account' })
  setStatus(
    @Param('userId') userId: string,
    @Body() body: InternalUserStatusRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.setCustomerStatus,
      { userId, actorUserId: actor.userId, locked: body.locked },
      { processId },
    ).pipe(map((response) => response.user));
  }

  @Post('customers/:userId/invitation')
  @HttpCode(200)
  @Permissions([PERMISSION.CUSTOMER_CREATE])
  @ApiOperation({ summary: 'Resend a customer account invitation' })
  resendInvitation(
    @Param('userId') userId: string,
    @Body() body: InternalUserInvitationLocaleRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.resendCustomerInvitation,
      { userId, actorUserId: actor.userId, locale: body.locale || 'vi' },
      { processId },
      invitationTimeoutMs,
    );
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({
    summary: 'Get the current profile and effective permissions',
  })
  me(
    @UserData() actor: AuthenticatedActor,
    @ReadGrpcContext() grpcContext: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.users.getUserById,
      { userId: actor.userId, includePhoneNumber: true },
      grpcContext,
    ).pipe(
      map(({ user }) => {
        if (
          !user ||
          user.id !== actor.profileId ||
          user.userId !== actor.userId
        ) {
          throw new UnauthorizedException('Authentication is required');
        }

        return {
          user: {
            userId: user.userId,
            fullName: user.fullName,
            email: user.email,
            phoneNumber: user.phoneNumber,
            avatar: user.avatar,
            roles: [actor.role],
          },
          permissions: actor.permissions,
        };
      }),
    );
  }

  @Patch('me/profile')
  @ApiOperation({ summary: 'Update the current customer profile' })
  updateOwnProfile(
    @Body(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    )
    {
      fullName,
      phoneNumber,
      avatarMediaId,
    }: UpdateOwnCustomerProfileRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    if (actor.role.name !== ROLE.CLIENT) {
      throw new ForbiddenException('Expected a customer account');
    }
    if (
      fullName === undefined &&
      phoneNumber === undefined &&
      avatarMediaId === undefined
    ) {
      throw new BadRequestException('Expected a profile field');
    }

    return requestGrpc(
      this.users.updateCustomer,
      {
        userId: actor.userId,
        actorUserId: actor.userId,
        fullName,
        phoneNumber,
        avatarMediaId,
      },
      { processId },
    ).pipe(
      map(({ user }) => {
        if (!user) {
          throw new BadGatewayException('Expected a customer profile');
        }

        return {
          fullName: user.fullName,
          phoneNumber: user.phoneNumber || undefined,
          avatar: user.avatar ?? undefined,
        };
      }),
    );
  }

  @Patch(':userId/roles')
  @Permissions([PERMISSION.USER_ASSIGN_ROLES])
  @ApiOperation({
    summary:
      'Replace the user role using the user ID; exactly one role is required',
  })
  setRoles(
    @Param('userId') userId: string,
    @Body() body: SetUserRolesRequestDto,
    @UserData() actor: AuthenticatedActor,
    @ProcessId() processId: string,
  ) {
    return requestGrpc(
      this.users.setUserRoles,
      { userId, roles: body.roles, actorUserId: actor.userId },
      { processId },
    ).pipe(map((response) => response.user));
  }
}
