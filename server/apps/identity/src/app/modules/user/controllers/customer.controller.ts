import { Controller } from '@nestjs/common';
import { GrpcMethod, Payload } from '@nestjs/microservices';

import { ProcessId } from '@common/decorators/process-id.decorator';
import {
  IDENTITY_SERVICE_METHODS,
  IDENTITY_SERVICE_NAME,
  type AccountBulkResult,
  type CustomerOverviewQuery,
  type InternalUserResponse,
  type InternalUserTarget,
  type ListCustomerSupportStaffResponse,
  type ListCustomersRequest,
  type ListCustomersResponse,
  type SetAccountsStatusRequest,
  type SetInternalUserStatusRequest,
  type UpdateCustomerRequest,
} from '@common/interfaces/grpc/identity/v1/identity';

import { AccountProfileService } from '@identity/user/services/account-profile.service';
import { ManagedAccountService } from '@identity/user/services/managed-account.service';
import { UserService } from '@identity/user/services/user.service';

@Controller()
export class CustomerController {
  constructor(
    private readonly profiles: AccountProfileService,
    private readonly accounts: ManagedAccountService,
    private readonly userService: UserService,
  ) {}

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.LIST_CUSTOMERS)
  listCustomers(request: ListCustomersRequest): Promise<ListCustomersResponse> {
    return this.userService.listCustomers(request);
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.GET_CUSTOMER_OVERVIEW,
  )
  getCustomerOverview(request: CustomerOverviewQuery) {
    return this.userService.getCustomerOverview(request);
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.LIST_CUSTOMER_SUPPORT_STAFF,
  )
  async listCustomerSupportStaff(): Promise<ListCustomerSupportStaffResponse> {
    return { items: await this.accounts.listCustomerSupportStaff() };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.GET_CUSTOMER)
  async getCustomer(
    request: InternalUserTarget,
  ): Promise<InternalUserResponse> {
    return { user: await this.accounts.get(request, 'customer') };
  }

  @GrpcMethod(IDENTITY_SERVICE_NAME, IDENTITY_SERVICE_METHODS.UPDATE_CUSTOMER)
  async updateCustomer(
    @Payload() request: UpdateCustomerRequest,
    @ProcessId() processId: string,
  ): Promise<InternalUserResponse> {
    return {
      user: await this.profiles.updateProfile(
        request,
        { processId },
        'customer',
      ),
    };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.SET_CUSTOMER_STATUS,
  )
  async setCustomerStatus(
    @Payload() request: SetInternalUserStatusRequest,
    @ProcessId() processId: string,
  ): Promise<InternalUserResponse> {
    return {
      user: await this.accounts.setStatus(request, processId, 'customer'),
    };
  }

  @GrpcMethod(
    IDENTITY_SERVICE_NAME,
    IDENTITY_SERVICE_METHODS.SET_CUSTOMERS_STATUS,
  )
  setManyStatuses(
    @Payload() request: SetAccountsStatusRequest,
    @ProcessId() processId: string,
  ): Promise<AccountBulkResult> {
    return this.accounts.setManyStatus(request, processId, 'customer');
  }
}
