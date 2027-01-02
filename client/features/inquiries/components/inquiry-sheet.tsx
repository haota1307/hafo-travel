"use client";

import {
  DashboardSheet,
  DashboardSheetHeader,
  DashboardSheetBody,
  DashboardSheetFooter,
  DetailList,
} from "@/features/dashboard/components/dashboard-sheet";
import { useTranslations } from "next-intl";
import { PageError } from "@/components/shared/page-error";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { formatDateOnly, formatDateTime } from "@/lib/format-date-time";
import { DashboardStatusBadge } from "@/features/dashboard/components/dashboard-status-badge";
import { DashboardRecordLink } from "@/features/dashboard/components/dashboard-record-link";
import { dashboardPath } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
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
      <DashboardSheetHeader
        description={t("nav.inquiries")}
        title={t("addInquiry")}
      />
      <DashboardSheetBody>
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
      </DashboardSheetBody>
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
  onCancelEdit,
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
  onCancelEdit: () => void;
  onDelete: (name: string) => void;
}) {
  const t = useTranslations("dashboard");
  const common = useTranslations("dashboardCommon");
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
  const canViewDeparture = usePagePermissions(
    "departures",
    bookingPermissions,
  ).canViewDetails;

  return (
    <DashboardSheet onClose={onClose} pending={update.isPending || deleting}>
      <DashboardSheetHeader
        description={t("nav.inquiries")}
        title={inquiry?.name ?? t("detail")}
        badge={inquiry && <DashboardStatusBadge status={inquiry.status} />}
      />
      <DashboardSheetBody>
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
            <DetailList
              items={[
                { label: t("fields.email"), value: inquiry.email },
                { label: t("fields.phoneNumber"), value: inquiry.phoneNumber },
                {
                  label: t("fields.tour"),
                  value: retreat ? (
                    <DashboardRecordLink href={retreat.publicPath}>
                      {retreat.title}
                    </DashboardRecordLink>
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
                        value: (
                          <>
                            <DashboardRecordLink
                              href={
                                canViewDeparture
                                  ? dashboardPath(
                                      "departures",
                                      departure.departureId,
                                    )
                                  : undefined
                              }
                            >
                              {departure.departureCode}
                            </DashboardRecordLink>
                            {" · "}
                            {formatDateOnly(departure.departureDate)}
                          </>
                        ),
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
              ]}
            />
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
                  onClose={onCancelEdit}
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
      </DashboardSheetBody>
      {!editing && (
        <DashboardSheetFooter
          start={deleteButton}
          onClose={onClose}
          pending={deleting}
        >
          {inquiry && canEdit && (
            <Button disabled={deleting} onClick={onEdit}>
              {t("inquiry.edit")}
            </Button>
          )}
        </DashboardSheetFooter>
      )}
    </DashboardSheet>
  );
}
