import http from "@/lib/http";
import {
  DepartureManifestSchema,
  type DeparturePassengerInput,
} from "./departure-manifest.schema";
import {
  taskList,
  taskInput,
  type TaskInput,
  taskSummaries,
  taskUpdate,
  taskProof,
  type TaskUpdate,
  DepartureCompletionSchema,
  type DepartureCompletionInput,
  caseList,
  caseUpdate,
  type CaseUpdate,
  CancellationPreviewSchema,
  CancellationInputSchema,
  DepartureOperationHistorySchema,
  DepartureOperationListSchema,
  DepartureOperationOverviewSchema,
  DepartureOperationSchema,
  DepartureOperatorsSchema,
  type DepartureOperationListInput,
} from "./departure-operations.schema";

import { DepartureReadinessSchema } from "./departure-readiness.schema";

import type { UpdateDepartureMeeting } from "./departure-meeting.schema";

import {
  DepartureAttendanceInputSchema,
  type DepartureAttendanceInput,
} from "./departure-attendance.schema";

const path = "/departure-operations";

function localized(url: string, locale: string) {
  return `${url}?${new URLSearchParams({ locale })}`;
}

export const departureOperationsApi = {
  async cases(signal: AbortSignal, departureId?: string) {
    const { payload } = await http.getAuthenticated(
      path +
        "/cases/list" +
        (departureId ? "?departureId=" + encodeURIComponent(departureId) : ""),
      { signal },
    );

    return caseList.parse(payload);
  },

  async updateCase(data: CaseUpdate) {
    const input = caseUpdate.parse(data);

    await http.post(
      path + ("/cases/" + ("cases" in input ? "assign" : "contact")),
      input,
    );
  },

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
      "sortOrder",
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

  async updateMeeting(
    id: string,
    locale: string,
    meeting: UpdateDepartureMeeting,
  ) {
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

  async cancellation(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${path}/${encodeURIComponent(id)}/cancellation`,
      { signal },
    );

    return CancellationPreviewSchema.parse(payload);
  },

  async cancel(
    id: string,
    input: ReturnType<typeof CancellationInputSchema.parse>,
  ) {
    await http.post(
      `${path}/${encodeURIComponent(id)}/cancel`,
      CancellationInputSchema.parse(input),
    );
  },

  async tasks(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      path + "/" + encodeURIComponent(id) + "/tasks",
      { signal },
    );

    return taskList.parse(payload);
  },

  async taskSummaries(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(path + "/tasks/all", {
      signal,
    });

    return taskSummaries.parse(payload);
  },

  async addTask(id: string, input: TaskInput) {
    await http.post(
      path + "/" + encodeURIComponent(id) + "/tasks/new",
      taskInput.parse(input),
    );
  },

  async updateTask(id: string, input: TaskUpdate) {
    await http.post(
      path + "/" + encodeURIComponent(id) + "/tasks",
      taskUpdate.parse(input),
    );
  },

  async downloadProof(id: string, proofId: string) {
    const { payload } = await http.getAuthenticated(
      path +
        "/" +
        encodeURIComponent(id) +
        "/tasks/proofs/" +
        encodeURIComponent(proofId),
    );
    const { proof } = taskProof.parse(payload);
    const link = document.createElement("a");
    link.download = proofId + "." + proof.split(";")[0].split("/")[1];
    link.href = proof;
    link.click();
  },

  async complete(id: string, body: DepartureCompletionInput) {
    await http.post(
      `${path}/${encodeURIComponent(id)}/complete`,
      DepartureCompletionSchema.parse(body),
    );
  },

  async reopenCompletion(id: string, reason: string) {
    await http.post(`${path}/${encodeURIComponent(id)}/reopen-completion`, {
      reason,
    });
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
