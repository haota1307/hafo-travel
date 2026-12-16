"use client";

import { useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import {
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { toast } from "@/components/ui/toast";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
import { DashboardSheet } from "@/features/dashboard/components/dashboard-sheet";
import { DashboardStatusBadge } from "@/features/dashboard/components/dashboard-status-badge";
import { Link } from "@/i18n/navigation";
import { isCreateInProgress } from "@/lib/create-idempotency";
import { HttpError } from "@/lib/http";
import {
  useCreateInquiry,
  useGetInquiry,
  useGetInquiryOwners,
  useUpdateInquiry,
  type InquiryReader,
} from "../inquiries.queries";
import { InquiryBookings } from "./inquiry-bookings";
import { InquiryForm } from "./inquiry-form";

export type InquiryRetreat = {
  slug: string;
  title: string;
  publicPath: string;
};

type InquirySheetProps = {
  reader: InquiryReader;
  onClose: () => void;
};

function OwnersLoadError({ onRetry }: { onRetry: () => void }) {
  const t = useTranslations("dashboard");
  const errors = useTranslations("errorScreens");

  return (
    <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
      <span role="status">{t("inquiry.ownersFailed")}</span>
      <Button size="sm" variant="outline" onClick={onRetry}>
        {errors("retry")}
      </Button>
    </div>
  );
}

export function CreateInquirySheet({
  reader,
  retreatLabels,
  onClose,
}: InquirySheetProps & { retreatLabels: ReadonlyMap<string, string> }) {
  const t = useTranslations("dashboard");
  const owners = useGetInquiryOwners(reader);
  const create = useCreateInquiry(reader);

  function discard() {
    create.discardKey();
    onClose();
  }

  return (
    <DashboardSheet onClose={discard} pending={create.isPending}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetDescription>{t("nav.inquiries")}</SheetDescription>
        <SheetTitle className="text-xl font-semibold">
          {t("addInquiry")}
        </SheetTitle>
      </SheetHeader>
      <div className="grid gap-4 px-5 pb-6">
        {owners.isError && <OwnersLoadError onRetry={() => owners.refetch()} />}
        <InquiryForm
          mode="create"
          retreatOptions={[...retreatLabels].map(([value, label]) => ({
            value,
            label,
          }))}
          ownerOptions={(owners.data ?? []).map(({ userId, name }) => ({
            value: userId,
            label: name,
          }))}
          ownersLoading={owners.isPending}
          pending={create.isPending}
          onClose={discard}
          onSubmit={(values) =>
            create.mutate(values, {
              onSuccess: () => {
                toast.add({ type: "success", title: t("inquiry.created") });
                onClose();
              },
              onError: (error) =>
                toast.add({
                  type: "error",
                  title: t(
                    isCreateInProgress(error)
                      ? "inquiry.createPending"
                      : "inquiry.saveFailed",
                  ),
                }),
            })
          }
        />
      </div>
    </DashboardSheet>
  );
}

export function InquiryDetailSheet({
  id,
  bookingPermissions,
  reader,
  canEdit,
  canDelete,
  editing,
  onEdit,
  onDelete,
  deleting,
  retreats,
  onClose,
}: InquirySheetProps & {
  id: string;
  bookingPermissions: string[];
  retreats: InquiryRetreat[];
  canEdit: boolean;
  canDelete: boolean;
  editing: boolean;
  deleting: boolean;
  onEdit: () => void;
  onDelete: (name: string) => void;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("template");
  const detail = useGetInquiry(reader, id);
  const owners = useGetInquiryOwners(reader);
  const update = useUpdateInquiry(reader, id);
  const inquiry = detail.isSuccess ? detail.data : undefined;
  const deleteButton = inquiry && canDelete && (
    <Button
      type="button"
      className="me-auto"
      variant="destructive"
      disabled={update.isPending || deleting}
      onClick={() => onDelete(inquiry.name)}
    >
      {t("inquiry.delete")}
    </Button>
  );
  const retreat = retreats.find(({ slug }) => slug === inquiry?.retreatSlug);
  const departure = inquiry?.departureSelection;

  return (
    <DashboardSheet onClose={onClose} pending={update.isPending || deleting}>
      <SheetHeader className="gap-1 border-b p-5 pe-12">
        <SheetDescription>{t("nav.inquiries")}</SheetDescription>
        <SheetTitle className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          <span>{inquiry?.name ?? t("detail")}</span>
          {inquiry && <DashboardStatusBadge status={inquiry.status} />}
        </SheetTitle>
      </SheetHeader>
      <div className="grid gap-5 px-5 pb-6">
        {detail.isPending && <p role="status">{common("loading")}</p>}
        {detail.isError && (
          <PageError
            className="min-h-64"
            status={
              detail.error instanceof HttpError
                ? detail.error.status
                : undefined
            }
            onRetry={() => detail.refetch()}
            retrying={detail.isFetching}
          />
        )}
        {inquiry && (
          <>
            <dl className="divide-y rounded-lg border px-3">
              {[
                { label: t("fields.email"), value: inquiry.email },
                { label: t("fields.phoneNumber"), value: inquiry.phoneNumber },
                {
                  label: t("fields.tour"),
                  value: retreat ? (
                    <Link
                      className="text-primary underline-offset-2 hover:underline"
                      href={retreat.publicPath}
                    >
                      {retreat.title}
                    </Link>
                  ) : (
                    inquiry.retreatSlug
                  ),
                },
                {
                  label: t("fields.owner"),
                  value:
                    inquiry.ownerName ||
                    (inquiry.ownerUserId ? "—" : t("unassigned")),
                },
                ...(departure
                  ? [
                      {
                        label: t("inquiry.departure"),
                        value: `${departure.departureCode} · ${formatDateOnly(departure.departureDate)}`,
                      },
                      {
                        label: t("inquiry.guestCounts"),
                        value: t("inquiry.guestCountSummary", {
                          adults: departure.adultCount,
                          children: departure.childCount,
                          infants: departure.infantCount,
                        }),
                      },
                    ]
                  : []),
                {
                  label: t("fields.date"),
                  value: formatDateTime(inquiry.createdAt),
                },
                { label: t("fields.followUp"), value: inquiry.followUp },
                {
                  label: t("message"),
                  value: (
                    <span className="whitespace-pre-wrap">
                      {inquiry.message || "—"}
                    </span>
                  ),
                },
              ].map(({ label, value }) => (
                <div
                  className="grid grid-cols-[minmax(6rem,0.8fr)_minmax(0,1.3fr)] items-baseline gap-3 py-2.5"
                  key={label}
                >
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-end font-medium wrap-break-word">
                    {value || "—"}
                  </dd>
                </div>
              ))}
            </dl>
            {!editing && (
              <InquiryBookings
                inquiry={inquiry}
                reader={reader}
                permissions={bookingPermissions}
              />
            )}
            {!editing && inquiry.note && (
              <div>
                <h3 className="mb-1 font-medium">{t("internalNote")}</h3>
                <p className="wrap-break-word whitespace-pre-line text-muted-foreground">
                  {inquiry.note}
                </p>
              </div>
            )}
            {!editing && (
              <div className="flex justify-end gap-2 border-t pt-4">
                {deleteButton}
                <Button variant="outline" onClick={onClose}>
                  {t("cancel")}
                </Button>
                {canEdit && (
                  <Button onClick={onEdit}>{t("inquiry.edit")}</Button>
                )}
              </div>
            )}
            {editing && canEdit && (
              <>
                {owners.isError && (
                  <OwnersLoadError onRetry={() => owners.refetch()} />
                )}
                <InquiryForm
                  mode="edit"
                  footerStart={deleteButton}
                  inquiry={inquiry}
                  ownerOptions={(owners.data ?? []).map(({ userId, name }) => ({
                    value: userId,
                    label: name,
                  }))}
                  ownersLoading={owners.isPending}
                  pending={update.isPending}
                  onClose={onClose}
                  onSubmit={(values) =>
                    update.mutate(values, {
                      onSuccess: () => {
                        toast.add({
                          type: "success",
                          title: t("inquiry.saved"),
                        });
                        onClose();
                      },
                      onError: () =>
                        toast.add({
                          type: "error",
                          title: t("inquiry.saveFailed"),
                        }),
                    })
                  }
                />
              </>
            )}
          </>
        )}
      </div>
    </DashboardSheet>
  );
}
