"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus } from "lucide-react";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { MeetingPointSheet } from "@/features/catalogs/components/meeting-point-sheet";
import {
  useMeetingPointOptions,
  useMeetingPoints,
} from "@/features/catalogs/meeting-points.queries";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { useDashboardLayout } from "@/features/dashboard/components/dashboard-layout-context";
import type {
  MeetingPoint,
  MeetingPointOption,
} from "@/features/catalogs/meeting-points.schema";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { normalizeSearch } from "@/features/dashboard/sections";
import type { DepartureReader } from "@/features/departures/departures.queries";
import type { DepartureMeeting } from "../departure-meeting.schema";

const pointFields = [
  ["locationName", "nameVi"],
  ["locationNameEn", "nameEn"],
  ["address", "address"],
  ["mapsUrl", "mapsUrl"],
  ["directionsVi", "directionsVi"],
  ["directionsEn", "directionsEn"],
] as const;

export function MeetingPointCustomization({
  meeting,
  source,
  latest,
  onReapply,
  disabled,
}: {
  meeting?: Partial<DepartureMeeting> | null;
  source?: MeetingPointOption | null;
  latest?: MeetingPoint | null;
  onReapply?: (point: MeetingPoint) => void;
  disabled?: boolean;
}) {
  const t = useTranslations("departureMeeting");
  const points = useTranslations("meetingPoints");
  const catalogs = useTranslations("catalogs");
  const { container } = useDashboardLayout();
  const [comparing, setComparing] = useState(false);

  if (!meeting || !source) {
    return null;
  }

  const customized = pointFields.some(
    ([field, key]) => (meeting[field]?.trim() ?? "") !== source[key],
  );
  const current = latest?.id === source.id ? latest : undefined;
  const updated =
    current && pointFields.some(([, key]) => source[key] !== current[key]);

  return (
    <>
      {customized && <StatusBadge tone="info">{t("customized")}</StatusBadge>}
      {updated && <StatusBadge tone="warning">{t("updated")}</StatusBadge>}
      {current && !current.active && (
        <StatusBadge tone="neutral">{catalogs("inactive")}</StatusBadge>
      )}
      {current && (updated || customized) && onReapply && (
        <>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => setComparing(true)}
          >
            {t("compare")}
          </Button>
          {comparing && (
            <Dialog open onOpenChange={setComparing}>
              <DialogContent
                portalContainer={container}
                className="sm:max-w-lg"
                showCloseButton={false}
              >
                <DialogHeader>
                  <DialogTitle>{t("compare")}</DialogTitle>
                </DialogHeader>
                <div className="max-h-[55dvh] overflow-y-auto">
                  <table className="w-full table-fixed text-left">
                    <thead>
                      <tr>
                        <th scope="col">{t("onDeparture")}</th>
                        <th scope="col">{t("inCatalog")}</th>
                      </tr>
                    </thead>
                    {pointFields.map(([field, key]) => {
                      const value = meeting[field]?.trim() ?? "";
                      const changed = value !== current[key];

                      return (
                        <tbody
                          key={field}
                          className={changed ? "bg-muted" : undefined}
                        >
                          <tr>
                            <th
                              colSpan={2}
                              scope="rowgroup"
                              className="px-2 pt-2 text-xs font-medium text-muted-foreground"
                            >
                              {field === "directionsVi" ||
                              field === "directionsEn"
                                ? points(field)
                                : t(field)}
                            </th>
                          </tr>
                          <tr className="align-top whitespace-pre-wrap wrap-anywhere">
                            <td className="p-2">{value || "—"}</td>
                            <td className="p-2">{current[key] || "—"}</td>
                          </tr>
                        </tbody>
                      );
                    })}
                  </table>
                </div>
                <DialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setComparing(false)}
                  >
                    {t("cancel")}
                  </Button>
                  {current.active && (
                    <Button
                      type="button"
                      disabled={disabled}
                      onClick={() => {
                        onReapply(current);
                        setComparing(false);
                      }}
                    >
                      {t("reapply")}
                    </Button>
                  )}
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </>
      )}
    </>
  );
}

export function DepartureMeetingPoint({
  reader,
  disabled,
  canCreate,
  source,
  onSelect,
}: {
  reader: DepartureReader;
  disabled: boolean;
  canCreate: boolean;
  source?: MeetingPointOption | null;
  onSelect: (point?: MeetingPointOption) => void;
}) {
  const t = useTranslations("departureMeeting");
  const points = useTranslations("meetingPoints");
  const query = useMeetingPointOptions(reader);
  const { save } = useMeetingPoints(reader, false);
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const available = query.data ?? [];
  const choices = source
    ? [source, ...available.filter((point) => point.id !== source.id)]
    : available;
  const options = [
    { value: "", label: t("manual") },
    ...choices.map((point) => ({
      value: point.id,
      label: [point.nameVi, point.nameEn, point.address]
        .filter(Boolean)
        .join(" · "),
      disabled: point.id === source?.id,
    })),
  ];
  const term = normalizeSearch(search);

  return (
    <div className="grid min-w-0 gap-2 sm:col-span-2">
      <FormCombobox
        name="meetingPointId"
        label={t("point")}
        options={options}
        disabled={disabled}
        selection={{
          value: source?.id ?? "",
          onChange: (id) => {
            onSelect(available.find((point) => point.id === id));
            setSearch("");
          },
          onBlur: () => undefined,
          invalid: false,
        }}
        remoteSearch={{
          onChange: setSearch,
          placeholder: points("search"),
          results: options.filter((option) =>
            normalizeSearch(option.label).includes(term),
          ),
        }}
      />
      {query.isError && (
        <p role="alert" className="text-sm text-destructive">
          {points("loadFailed")}
        </p>
      )}
      {canCreate && (
        <Button
          variant="outline"
          type="button"
          size="sm"
          className="justify-self-start"
          disabled={disabled}
          onClick={() => setAdding(true)}
        >
          <Plus />
          {points("add")}
        </Button>
      )}
      {canCreate && adding && (
        <MeetingPointSheet
          editing
          quickCreate
          pending={save.isPending}
          onClose={() => setAdding(false)}
          onSave={async (values) => {
            const created = await save.mutateAsync({ values });

            onSelect(created);
            setAdding(false);
          }}
        />
      )}
    </div>
  );
}
