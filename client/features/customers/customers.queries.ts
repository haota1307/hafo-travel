"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAccountQueryKeys,
  useRefreshAccounts,
  updateSelectedAccounts,
} from "@/features/users/account-queries";
import { rolesQueryKeys } from "@/features/roles/roles-query-keys";
import { customersApiRequest } from "./customers.api";
import type {
  CustomerListParams,
  InviteCustomerForm,
} from "./customers.schema";

export const customersQueryKeys = createAccountQueryKeys("customers");

export const customerAccountQueries = {
  api: customersApiRequest,
  keys: customersQueryKeys,
};

export function useGetCustomers(
  readerId: string,
  roleId: string,
  params: CustomerListParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: [...customersQueryKeys.list(readerId), roleId, params],
    queryFn: ({ signal }) => customersApiRequest.list(params, signal),
    enabled,
    staleTime: 0,
  });
}

export function useInviteCustomer(actorId: string) {
  const refresh = useRefreshAccounts(actorId, customerAccountQueries);
  const client = useQueryClient();

  return useMutation({
    mutationFn: ({
      form,
      locale,
    }: {
      form: InviteCustomerForm;
      locale: string;
    }) => customersApiRequest.invite(form, locale),
    onSuccess: ({ user }) =>
      Promise.all([
        refresh([user]),
        client.invalidateQueries({ queryKey: rolesQueryKeys.list(actorId) }),
        client.invalidateQueries({ queryKey: rolesQueryKeys.details(actorId) }),
      ]),
  });
}

export function useUpdateCustomerStatuses(actorId: string) {
  const refresh = useRefreshAccounts(actorId, customerAccountQueries);

  return useMutation({
    mutationFn: ({ userIds, locked }: { userIds: string[]; locked: boolean }) =>
      updateSelectedAccounts(userIds, (userId) =>
        customersApiRequest.updateStatus(userId, locked),
      ),
    onSuccess: ({ updated }) => refresh(updated),
  });
}
