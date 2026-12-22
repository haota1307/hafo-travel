"use client";

import { PageError } from "@/components/shared/page-error";

export default function BookingError({ retry }: { retry: () => void }) {
  return <PageError status={503} onRetry={retry} />;
}
