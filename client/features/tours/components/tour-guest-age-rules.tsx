"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { usePortalContainer } from "@/components/shared/portal-container";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { toast } from "@/components/ui/toast";
import type { AgePolicy } from "@/features/catalogs/age-policies.schema";
import { AgePolicySheet } from "@/features/catalogs/components/age-policy-sheet";
import { useAgePolicies } from "@/features/catalogs/age-policies.queries";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { normalizeSearch } from "@/features/dashboard/sections";
import { usePagePermissions } from "@/features/dashboard/use-page-permissions";
import { useTourAgePolicies, type TourReader } from "../tours.queries";
import {
  GuestAgeRulesSchema,
  type GuestAgeRules,
  type AgePolicySource,
  type UpdateGuestAgeRules,
} from "../tours.schema";

type AgeDraft = {
  source?: AgePolicySource;
  rules: Partial<GuestAgeRules>;
  agePolicyId?: string | null;
};

export function useTourAgeDraft(
  reader: TourReader,
  editable: boolean,
  existing?: { rules?: GuestAgeRules; source?: AgePolicySource },
) {
  const query = useTourAgePolicies(reader, editable);
  const policies = query.data ?? [];
  const initial = policies.find((policy) => policy.isDefault);
  const [draft, setDraft] = useState<AgeDraft>();
  const baseline: AgeDraft = existing
    ? {
        source: existing.source,
        rules: existing.rules ?? {},
        agePolicyId: undefined,
      }
    : { source: initial, rules: initial ?? {}, agePolicyId: initial?.id };
  const selected = draft ?? baseline;
  const validation = GuestAgeRulesSchema.safeParse(selected.rules);
  const ready = Boolean(existing || initial);

  function select(source?: AgePolicySource) {
    setDraft({
      source,
      rules: source ?? selected.rules,
      agePolicyId: source?.id ?? null,
    });
  }

  return {
    dirty: Boolean(
      draft &&
      (draft.source?.id !== baseline.source?.id ||
        draft.rules.childMinAge !== baseline.rules.childMinAge ||
        draft.rules.adultMinAge !== baseline.rules.adultMinAge),
    ),
    ready,
    query,
    policies,
    selected,
    validation,
    select,
    setDraft,
    input:
      ready && validation.success
        ? { guestAgeRules: validation.data, agePolicyId: selected.agePolicyId }
        : undefined,
  };
}

export function TourAgePolicyStatus({
  source,
  current,
  rules,
  onReapply,
}: {
  source: AgePolicySource;
  current?: AgePolicy;
  rules: Partial<GuestAgeRules>;
  onReapply?: (policy: AgePolicy) => void;
}) {
  const t = useTranslations("tourManagement.guestAgeRules");
  const catalog = useTranslations("agePolicies");
  const dashboard = useTranslations("dashboard");
  const workspace = useTranslations("tourManagement.workspace");
  const container = usePortalContainer();
  const [comparing, setComparing] = useState(false);
  const customized =
    rules.childMinAge !== source.childMinAge ||
    rules.adultMinAge !== source.adultMinAge;
  const updated =
    current &&
    (current.childMinAge !== source.childMinAge ||
      current.adultMinAge !== source.adultMinAge ||
      current.name !== source.name);

  if (!customized && !updated && current?.active !== false) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {customized && <StatusBadge tone="info">{t("customized")}</StatusBadge>}
      {updated && <StatusBadge tone="warning">{t("updated")}</StatusBadge>}
      {current?.active === false && (
        <StatusBadge tone="neutral">{catalog("inactive")}</StatusBadge>
      )}
      {current && (customized || updated) && (
        <Dialog open={comparing} onOpenChange={setComparing}>
          <DialogTrigger
            render={<Button type="button" size="sm" variant="outline" />}
          >
            {t("compare")}
          </DialogTrigger>
          <DialogContent portalContainer={container}>
            <DialogHeader>
              <DialogTitle>{t("compare")}</DialogTitle>
              <DialogDescription>{current.name}</DialogDescription>
            </DialogHeader>
            <dl className="grid gap-3">
              <div>
                <dt className="text-muted-foreground">{t("applied")}</dt>
                <dd>
                  {t("thresholds", {
                    child: rules.childMinAge ?? "—",
                    adult: rules.adultMinAge ?? "—",
                  })}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">{t("catalog")}</dt>
                <dd>
                  {t("thresholds", {
                    child: current.childMinAge,
                    adult: current.adultMinAge,
                  })}
                </dd>
              </div>
            </dl>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" />}>
                {current.active && onReapply
                  ? dashboard("cancelEdit")
                  : workspace("close")}
              </DialogClose>
              {current.active && onReapply && (
                <Button
                  type="button"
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
    </div>
  );
}

export function TourAgeFields({
  currentAgePolicy,
  reader,
  permissions,
  ages,
  editable,
  submitted,
  pending,
}: {
  reader: TourReader;
  permissions: string[];
  ages: ReturnType<typeof useTourAgeDraft>;
  currentAgePolicy?: AgePolicy;
  editable: boolean;
  submitted: boolean;
  pending: boolean;
}) {
  const t = useTranslations("tourManagement.guestAgeRules");
  const catalog = useTranslations("agePolicies");
  const common = useTranslations("catalogs");
  const id = useId();
  const { canCreate } = usePagePermissions(
    "catalogs",
    permissions,
    "agePolicies",
  );
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState("");
  const { save } = useAgePolicies(reader, false);
  const { query, policies, selected, validation, select, setDraft } = ages;
  const { source, rules } = selected;
  const current =
    policies.find((policy) => policy.id === source?.id) ??
    (source?.id === currentAgePolicy?.id ? currentAgePolicy : undefined);
  const disabled = pending || !editable;
  const options = [
    { value: "custom", label: t("custom") },
    ...policies.map(({ id, name }) => ({ value: id, label: name })),
  ];

  const term = normalizeSearch(search);
  const matches = options.filter(({ label }) =>
    normalizeSearch(label).includes(term),
  );
  const suggestion = canCreate && term && !matches.length ? search.trim() : "";

  return (
    <div className="grid min-w-0 gap-4">
      {editable ? (
        query.isError ? (
          <FieldError>{catalog("loadFailed")}</FieldError>
        ) : query.isPending ? (
          <p className="text-sm text-muted-foreground">{catalog("loading")}</p>
        ) : (
          <FormCombobox
            name="agePolicyId"
            label={common("tabs.agePolicies")}
            placeholder={source?.name}
            disabled={disabled || query.isFetching}
            options={options}
            remoteSearch={{
              placeholder: catalog("search"),
              maxLength: 160,
              onChange: setSearch,
              results: suggestion
                ? [
                    {
                      value: "create",
                      label: common("suggestAdd", { name: suggestion }),
                      icon: <Plus />,
                    },
                  ]
                : matches,
            }}
            selection={{
              value: source?.id ?? "custom",
              onChange: (value) => {
                setSearch("");

                if (value === "create") {
                  setCreating(suggestion);

                  return;
                }

                select(policies.find((policy) => policy.id === value));
              },
              onBlur: () => {},
              invalid: false,
            }}
          />
        )
      ) : (
        <p className="text-sm font-medium">{source?.name ?? t("custom")}</p>
      )}
      {source && (
        <TourAgePolicyStatus
          source={source}
          current={current}
          rules={rules}
          onReapply={disabled || query.isFetching ? undefined : select}
        />
      )}
      <div className="grid grid-cols-2 gap-x-4 gap-y-2">
        {(["childMinAge", "adultMinAge"] as const).map((field) => {
          const inputId = `${id}-${field}`;
          const invalid =
            submitted &&
            !validation.success &&
            validation.error.issues.some(({ path }) => path[0] === field);

          return (
            <Field
              key={field}
              data-invalid={invalid}
              className="row-span-2 grid min-w-0 grid-rows-subgrid"
            >
              <FieldLabel htmlFor={inputId}>
                {t(field)}
                {editable && !source && (
                  <span aria-hidden="true" className="text-destructive">
                    *
                  </span>
                )}
              </FieldLabel>
              <IntegerInput
                id={inputId}
                value={rules[field]}
                disabled={disabled || !ages.ready || Boolean(source)}
                required={editable && !source}
                aria-invalid={invalid}
                aria-describedby={invalid ? `${id}-error` : undefined}
                onValueChange={(value) =>
                  setDraft({ ...selected, rules: { ...rules, [field]: value } })
                }
              />
            </Field>
          );
        })}
        {submitted && !validation.success && (
          <FieldError id={`${id}-error`} className="col-span-2">
            {t("invalid")}
          </FieldError>
        )}
      </div>
      {editable && canCreate && creating && (
        <AgePolicySheet
          editing
          quickCreate
          initialName={creating}
          pending={save.isPending}
          onClose={() => setCreating("")}
          onSave={async (values, confirmDuplicateAges) => {
            const policy = await save.mutateAsync({
              values,
              confirmDuplicateAges,
            });

            select(policy);
            setCreating("");
            toast.add({ type: "success", title: catalog("saved") });
          }}
        />
      )}
    </div>
  );
}

export function TourGuestAgeRules({
  reader,
  permissions,
  ages,
  currentAgePolicy,
  onSave,
  pending,
}: {
  reader: TourReader;
  permissions: string[];
  ages: ReturnType<typeof useTourAgeDraft>;
  currentAgePolicy?: AgePolicy;
  onSave?: (rules: UpdateGuestAgeRules) => void;
  pending: boolean;
}) {
  const t = useTranslations("tourManagement.guestAgeRules");
  const [submitted, setSubmitted] = useState(false);

  return (
    <form
      noValidate
      className="grid gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        setSubmitted(true);

        if (ages.input && !pending) {
          onSave?.(ages.input);
        }
      }}
    >
      <TourAgeFields
        reader={reader}
        permissions={permissions}
        ages={ages}
        currentAgePolicy={currentAgePolicy}
        editable={Boolean(onSave)}
        submitted={submitted}
        pending={pending}
      />
      {onSave && (
        <Button type="submit" disabled={pending || ages.query.isFetching}>
          {t("save")}
        </Button>
      )}
    </form>
  );
}
