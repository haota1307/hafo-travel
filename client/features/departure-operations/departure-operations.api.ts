import http from "@/lib/http";
import {
  DepartureManifestSchema,
  type DeparturePassengerInput,
} from "./departure-manifest.schema";
import {
  DepartureOperationHistorySchema,
  DepartureOperationListSchema,
  DepartureOperationOverviewSchema,
  DepartureOperationSchema,
  DepartureOperatorsSchema,
  type DepartureOperationListInput,
} from "./departure-operations.schema";

import { DepartureReadinessSchema } from "./departure-readiness.schema";

import type { DepartureMeeting } from "./departure-meeting.schema";

import {
  DepartureAttendanceInputSchema,
  type DepartureAttendanceInput,
} from "./departure-attendance.schema";

const path = "/departure-operations";

function localized(url: string, locale: string) {
  return `${url}?${new URLSearchParams({ locale })}`;
}

export const departureOperationsApi = {
  async list(input: DepartureOperationListInput, signal: AbortSignal) {
    const query = new URLSearchParams({
      locale: input.locale,
      page: String(input.page),
      limit: String(input.limit),
    });

    for (const key of [
      "search",
      "dateFrom",
      "dateTo",
      "operationStatus",
      "includePast",
      "mine",
      "missingPassengers",
      "missingMeeting",
      "excludeDeparted",
      "hasConfirmedBookings",
    ] as const) {
      if (input[key]) {
        query.set(key, String(input[key]));
      }
    }

    const { payload } = await http.getAuthenticated(`${path}?${query}`, {
      signal,
    });

    return DepartureOperationListSchema.parse(payload);
  },

  async overview(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(`${path}/overview`, {
      signal,
    });

    return DepartureOperationOverviewSchema.parse(payload);
  },

  async get(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      localized(`${path}/${encodeURIComponent(id)}`, locale),
      { signal },
    );

    return DepartureOperationSchema.parse(payload);
  },

  async manifest(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      localized(`${path}/${encodeURIComponent(id)}/manifest`, locale),
      { signal },
    );

    return DepartureManifestSchema.parse(payload).groups;
  },

  async exportManifest(id: string, locale: string) {
    const { payload } = await http.getAuthenticatedFile(
      localized(`${path}/${encodeURIComponent(id)}/manifest/export`, locale),
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );

    const url = URL.createObjectURL(payload.blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = payload.filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },

  async updateMeeting(id: string, locale: string, meeting: DepartureMeeting) {
    const { payload } = await http.put(
      localized(path + "/" + encodeURIComponent(id) + "/meeting", locale),
      meeting,
    );

    return DepartureOperationSchema.parse(payload);
  },
  async history(id: string, locale: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      localized(`${path}/${encodeURIComponent(id)}/history`, locale),
      { signal },
    );

    return DepartureOperationHistorySchema.parse(payload).items;
  },

  async updatePassenger(
    id: string,
    bookingId: string,
    locale: string,
    input: DeparturePassengerInput,
  ) {
    await http.patch(
      localized(
        `${path}/${encodeURIComponent(id)}/manifest/${encodeURIComponent(bookingId)}/passengers`,
        locale,
      ),
      input,
    );
  },

  async operators(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(`${path}/operators`, {
      signal,
    });

    return DepartureOperatorsSchema.parse(payload).items;
  },

  async updateOperator(id: string, operatorId: string | null) {
    await http.put(`${path}/${encodeURIComponent(id)}/operator`, {
      operatorId,
    });
  },

  async updateAttendance(id: string, input: DepartureAttendanceInput) {
    await http.put(
      `${path}/${encodeURIComponent(id)}/attendance`,
      DepartureAttendanceInputSchema.parse(input),
    );
  },

  async startGathering(id: string) {
    await http.post(`${path}/${encodeURIComponent(id)}/start-gathering`);
  },

  async confirm(
    id: string,
    input: {
      manifestRevision: string;
      confirmedAbsentCount: number;
    },
  ) {
    await http.post(`${path}/${encodeURIComponent(id)}/confirm`, input);
  },

  async reopen(id: string, reason: string) {
    await http.post(`${path}/${encodeURIComponent(id)}/reopen`, { reason });
  },

  async readiness(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${path}/${encodeURIComponent(id)}/readiness`,
      { signal },
    );

    return DepartureReadinessSchema.parse(payload);
  },
};
