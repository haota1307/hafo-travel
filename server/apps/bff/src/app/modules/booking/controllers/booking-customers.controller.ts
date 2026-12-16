import {
  Controller,
  Get,
  Header,
  Inject,
  type OnModuleInit,
  Query,
} from '@nestjs/common';
import type { ClientGrpc } from '@nestjs/microservices';
import { map } from 'rxjs';

import { GRPC_SERVICES } from '@common/configuration/grpc.config';
import { PERMISSION } from '@common/constants/enum/role.enum';
import { Authorization } from '@common/decorators/authorization.decorator';
import { Permissions } from '@common/decorators/permission.decorator';
import { ReadGrpcContext } from '@common/decorators/read-grpc-context.decorator';
import { CatalogListDto } from '@common/interfaces/gateway/booking/booking-request.dto';
import {
  IDENTITY_SERVICE_NAME,
  type IdentityServiceClient,
} from '@common/interfaces/grpc/identity/v1/identity';
import { requestGrpcRead, type GrpcReadContext } from '@common/utils/rpc.util';

@Authorization({ secured: true })
@Controller('bookings/customers')
export class BookingCustomersController implements OnModuleInit {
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

  @Get()
  @Permissions([
    PERMISSION.UI_DASHBOARD_BOOKINGS,
    PERMISSION.BOOKING_CREATE,
    PERMISSION.CUSTOMER_GET_ALL,
  ])
  @Header('Cache-Control', 'no-store')
  list(
    @Query() query: CatalogListDto,
    @ReadGrpcContext() context: GrpcReadContext,
  ) {
    return requestGrpcRead(
      this.users.listCustomers,
      {
        page: query.page ?? 1,
        limit: query.limit ?? 20,
        search: query.search,
        statuses: [],
      },
      context,
    ).pipe(
      map(({ customers }) => ({
        items: customers.map(({ userId, fullName, email, phoneNumber }) => ({
          userId,
          name: fullName,
          email,
          phoneNumber,
        })),
      })),
    );
  }
}
