import { UserInvitationResultSchema } from "@/features/users/users.schema";
import { createAccountApi } from "@/features/users/account-api";
import http from "@/lib/http";
import {
  CustomerListSchema,
  CustomerSupportStaffListSchema,
  type CustomerListParams,
  type InviteCustomerForm,
} from "./customers.schema";

const customersPath = "/user/customers";

export const customersApiRequest = {
  ...createAccountApi(customersPath),

  async listSupportStaff(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${customersPath}/support-staff`,
      { signal },
    );

    return CustomerSupportStaffListSchema.parse(payload).items;
  },

  async invite(form: InviteCustomerForm, locale: string) {
    const { payload } = await http.post(customersPath, { ...form, locale });

    return UserInvitationResultSchema.parse(payload);
  },

  async list(
    { page, limit, search, statuses, sort }: CustomerListParams,
    signal: AbortSignal,
  ) {
    const params = new URLSearchParams({
      ...sort,
      page: String(page),
      limit: String(limit),
    });

    for (const status of statuses) {
      params.append("status", status);
    }

    if (search) {
      params.set("search", search);
    }

    const { payload } = await http.getAuthenticated(
      `${customersPath}?${params}`,
      { signal },
    );

    return CustomerListSchema.parse(payload);
  },
};
