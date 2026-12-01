import type { Inquiry } from '@common/interfaces/grpc/booking/v1/booking';

import type { InquiryEntity } from '@booking/inquiry/entities/inquiry.entity';

export function mapInquiry(inquiry: InquiryEntity): Inquiry {
  return {
    id: inquiry.id,
    name: inquiry.name,
    email: inquiry.email ?? undefined,
    phoneNumber: inquiry.phoneNumber ?? undefined,
    message: inquiry.message ?? undefined,
    retreatSlug: inquiry.retreatSlug ?? undefined,
    status: inquiry.status,
    ownerUserId: inquiry.ownerUserId ?? undefined,
    ownerName: inquiry.ownerName ?? undefined,
    followUp: inquiry.followUp ?? undefined,
    note: inquiry.note ?? undefined,
    createdAt: inquiry.createdAt.toISOString(),
  };
}
