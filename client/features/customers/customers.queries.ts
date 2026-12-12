"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAccountQueryKeys,
  useRefreshAccounts,
} from "@/features/users/account-queries";
import { rolesQueryKeys } from "@/features/roles/roles-query-keys";
import {
  hasPendingInvitation,
  invitationPollInterval,
  isAccountReadDenied,
} from "@/features/users/users-ui";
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

export function useGetCustomerSupportStaff(actorId: string) {
  return useQuery({
    queryKey: ["customers", actorId, "support-staff"],
    queryFn: ({ signal }) => customersApiRequest.listSupportStaff(signal),
  });
}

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
    refetchOnWindowFocus: false,
    refetchOnReconnect: ({ state }) =>
      !state.data?.customers.some(hasPendingInvitation) ||
      isAccountReadDenied(state.error),
    refetchInterval: ({ state }) =>
      !isAccountReadDenied(state.error) &&
      state.data?.customers.some(hasPendingInvitation)
        ? invitationPollInterval
        : false,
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
