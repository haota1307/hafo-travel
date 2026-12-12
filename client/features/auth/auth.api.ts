import { withSessionLock } from "@/lib/browser-session";
import {
  clearManagedCreateKeys,
  syncCreateActor,
} from "@/lib/create-idempotency";
import http, { HttpError } from "@/lib/http";
import {
  accountActionSchemas,
  CustomerProfileSchema,
  GoogleLoginSchema,
  type GoogleLoginInput,
  type AccountCommand,
  LoginSchema,
  SessionSchema,
  type LoginInput,
  UpdateCustomerProfileSchema,
  type UpdateCustomerProfileInput,
} from "./auth.schema";

const internal = { baseUrl: "" };

export const authApiRequest = {
  login(body: LoginInput) {
    return withSessionLock(async () => {
      const result = await http.post(
        "/api/auth/login",
        LoginSchema.parse(body),
        internal,
      );

      clearManagedCreateKeys(true);

      return result;
    });
  },

  google(body: GoogleLoginInput) {
    return withSessionLock(async () => {
      const result = await http.post(
        "/api/auth/google",
        GoogleLoginSchema.parse(body),
        internal,
      );

      clearManagedCreateKeys(true);

      return result;
    });
  },

  accountAction({ action, body }: AccountCommand) {
    return http.post(
      `/api/auth/${action}`,
      accountActionSchemas[action].parse(body),
      internal,
    );
  },

  logout() {
    return withSessionLock(async () => {
      const result = await http.post("/api/auth/logout", null, internal);

      clearManagedCreateKeys(true);

      return result;
    });
  },

  async session(signal?: AbortSignal) {
    try {
      const { payload } = await http.getAuthenticated("/user/me", { signal });
      const session = SessionSchema.parse(payload);

      if (!signal?.aborted) {
        await syncCreateActor(session.user.userId);
      }

      return session;
    } catch (error) {
      if (error instanceof HttpError && error.status === 401) {
        if (!signal?.aborted) {
          clearManagedCreateKeys();
        }

        return null;
      }

      throw error;
    }
  },

  async updateCustomerProfile(
    userId: string,
    changes: UpdateCustomerProfileInput,
  ) {
    const body = UpdateCustomerProfileSchema.parse(changes);
    const save = () => http.patch("/user/me/profile", body);

    const { payload } = await save().catch(async (error: unknown) => {
      if (!(error instanceof HttpError) || error.status !== 401) {
        throw error;
      }

      const session = await authApiRequest.session();

      if (session?.user.userId !== userId) {
        throw error;
      }

      return save();
    });

    return CustomerProfileSchema.parse(payload);
  },
};
