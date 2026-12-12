import http from "@/lib/http";
import { idempotentPost, resetCreateKey } from "@/lib/create-idempotency";
import {
  DeleteInquiriesResultSchema,
  InquiryIdResultSchema,
  InquiryListSchema,
  InquiryOverviewSchema,
  InquiryOwnersSchema,
  InquirySchema,
  SubmitInquirySchema,
  UpdateInquiriesResultSchema,
  type CreateInquiryInput,
  type InquiryListParams,
  type InquiryProcessingInput,
  type SubmitInquiryInput,
  type UpdateInquiriesInput,
} from "./inquiries.schema";

const inquiriesPath = "/inquiries";
const managePath = `${inquiriesPath}/manage`;

function detailPath(id: string) {
  return `${inquiriesPath}/${encodeURIComponent(id)}`;
}

export const inquiriesApiRequest = {
  async submit(input: SubmitInquiryInput) {
    return idempotentPost(
      inquiriesPath,
      SubmitInquirySchema.parse(input),
      InquiryIdResultSchema.parse,
    );
  },

  resetSubmit() {
    resetCreateKey(inquiriesPath);
  },

  async list(input: InquiryListParams, signal: AbortSignal) {
    const params = new URLSearchParams({
      page: String(input.page),
      limit: String(input.limit),
    });
    const filters = {
      search: input.search,
      status: input.status.join(","),
      owner: input.owner.join(","),
      queue: input.queue,
      sortBy: input.sortBy,
      sortOrder: input.sortOrder,
    };

    for (const [key, value] of Object.entries(filters)) {
      if (value) {
        params.set(key, value);
      }
    }

    const { payload } = await http.getAuthenticated(
      `${inquiriesPath}?${params}`,
      { signal },
    );

    return InquiryListSchema.parse(payload);
  },

  async detail(id: string, signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(detailPath(id), { signal });

    return InquirySchema.parse(payload);
  },

  async overview(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(
      `${inquiriesPath}/overview`,
      {
        signal,
      },
    );

    return InquiryOverviewSchema.parse(payload);
  },

  async owners(signal: AbortSignal) {
    const { payload } = await http.getAuthenticated(`${inquiriesPath}/owners`, {
      signal,
    });

    return InquiryOwnersSchema.parse(payload).items;
  },

  async create(input: CreateInquiryInput, actorId: string) {
    return idempotentPost(managePath, input, InquirySchema.parse, { actorId });
  },

  resetCreate(actorId: string) {
    resetCreateKey(managePath, actorId);
  },

  async removeMany(ids: string[]) {
    const { payload } = await http.post(`${inquiriesPath}/bulk-delete`, {
      ids,
    });

    return DeleteInquiriesResultSchema.parse(payload);
  },

  async update(id: string, input: InquiryProcessingInput) {
    const { payload } = await http.patch(detailPath(id), input);

    return InquirySchema.parse(payload);
  },

  async updateMany(input: UpdateInquiriesInput) {
    const { payload } = await http.patch(`${inquiriesPath}/bulk`, input);

    return UpdateInquiriesResultSchema.parse(payload);
  },
};
