import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { getPathname } from "@/i18n/navigation";
import { authApiRequest } from "./auth.api";
import type { Session, UpdateCustomerProfileInput } from "./auth.schema";

export const authQueryKeys = { session: ["auth", "session"] as const };

export function useGetSession() {
  return useQuery({
    queryKey: authQueryKeys.session,
    queryFn: ({ signal }) => authApiRequest.session(signal),
    staleTime: 0,
  });
}

function useSignIn<T>(
  mutationFn: (input: T) => ReturnType<typeof authApiRequest.login>,
) {
  const locale = useLocale();

  return useMutation({
    mutationFn,
    onSuccess: () => {
      const loginPath = getPathname({ locale, href: "/auth/login" });
      const search =
        window.location.pathname === loginPath ? window.location.search : "";

      window.location.replace(loginPath + search);
    },
  });
}

export function useLogin() {
  return useSignIn(authApiRequest.login);
}

export function useGoogleLogin() {
  return useSignIn(authApiRequest.google);
}

export function useAccountAction() {
  return useMutation({ mutationFn: authApiRequest.accountAction });
}

export function useUpdateCustomerProfile(userId: string) {
  const client = useQueryClient();
  const queryKey = authQueryKeys.session;

  return useMutation({
    mutationFn: (changes: UpdateCustomerProfileInput) =>
      authApiRequest.updateCustomerProfile(userId, changes),
    onSuccess: async (profile) => {
      if (
        client.getQueryData<Session | null>(queryKey)?.user.userId !== userId
      ) {
        return;
      }

      await client.cancelQueries({ queryKey });

      const session = client.setQueryData<Session | null>(
        queryKey,
        (current) => {
          if (current?.user.userId !== userId) {
            return undefined;
          }

          return {
            ...current,
            user: {
              ...current.user,
              ...profile,
              phoneNumber: profile.phoneNumber,
            },
          };
        },
      );

      if (session?.user.userId === userId) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}

export function useLogout() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: authApiRequest.logout,
    onSuccess: async () => {
      await client.cancelQueries();
      client.removeQueries({
        predicate: (query) => query.queryKey[0] !== "auth",
      });
      client.setQueryData(authQueryKeys.session, null);
    },
  });
}
