"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, Upload } from "lucide-react";
import { useTranslations } from "next-intl";
import { IntegerInput } from "@/components/shared/integer-input";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import { FormCombobox } from "@/features/dashboard/components/form-combobox";
import { MediaConfirmationError } from "@/features/media/media.api";
import { useUploadMedia } from "@/features/media/media.queries";
import { mediaUploadMaxBytes } from "@/features/media/media-file";
import { PublicImage } from "@/features/public-site/components/public-image";
import type { TourImage } from "../tours.schema";

export function TourTextField({
  label,
  labelActions,
  value,
  onChange,
  multiline = false,
  maxLength = multiline ? 4000 : 256,
  required = false,
}: {
  label: string;
  labelActions?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  maxLength?: number;
  required?: boolean;
}) {
  const id = useId();
  const Control = multiline ? Textarea : Input;

  return (
    <Field
      className={
        labelActions
          ? "grid grid-cols-[minmax(0,1fr)_auto] items-center"
          : undefined
      }
    >
      <FieldLabel htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </FieldLabel>
      <Control
        className={labelActions ? "col-span-2" : undefined}
        id={id}
        maxLength={maxLength}
        value={value}
        onChange={(event) => onChange(event.currentTarget.value)}
      />
      {labelActions && (
        <div className="col-start-2 row-start-1">{labelActions}</div>
      )}
    </Field>
  );
}

export function TourNumberField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: number;
  onChange: (value: number | undefined) => void;
}) {
  const id = useId();

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <IntegerInput id={id} value={value} onValueChange={onChange} />
    </Field>
  );
}

export function TourItemList<T>({
  label,
  items,
  onChange,
  addItem,
  render,
  children,
  max = 100,
}: {
  label?: string;
  items: readonly T[];
  onChange: (items: T[]) => void;
  addItem?: { label: string; create: () => T };
  render: (
    item: T,
    change: (item: T) => void,
    index: number,
    actions: ReactNode,
  ) => ReactNode;
  children?: ReactNode;
  max?: number;
}) {
  const t = useTranslations("tourManagement");

  function move(from: number, to: number) {
    const next = items.slice();
    [next[from], next[to]] = [next[to], next[from]];
    onChange(next);
  }

  return (
    <section className="grid gap-3">
      {label && <h3 className="text-sm font-medium">{label}</h3>}
      {items.map((item, index) => {
        const change = (value: T) =>
          onChange(
            items.map((current, position) =>
              position === index ? value : current,
            ),
          );
        const actions = (
          <div className="flex shrink-0 justify-end gap-1">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={index === 0}
              aria-label={t("moveUp")}
              onClick={() => move(index, index - 1)}
            >
              <ArrowUp />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              disabled={index === items.length - 1}
              aria-label={t("moveDown")}
              onClick={() => move(index, index + 1)}
            >
              <ArrowDown />
            </Button>
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              aria-label={t("remove")}
              onClick={() =>
                onChange(items.filter((_, position) => position !== index))
              }
            >
              <Trash2 />
            </Button>
          </div>
        );

        return (
          <div key={index} className="grid min-w-0 gap-2">
            {render(item, change, index, actions)}
          </div>
        );
      })}
      {items.length < max && (
        <>
          {children}
          {addItem && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="justify-self-start"
              onClick={() => onChange([...items, addItem.create()])}
            >
              <Plus /> {addItem.label}
            </Button>
          )}
        </>
      )}
    </section>
  );
}

export function TourTextList({
  label,
  addLabel,
  hideHeading = false,
  items,
  onChange,
  multiline = false,
  maxLength = 4000,
}: {
  label: string;
  addLabel: string;
  hideHeading?: boolean;
  items: string[];
  onChange: (items: string[]) => void;
  multiline?: boolean;
  maxLength?: number;
}) {
  return (
    <TourItemList
      label={hideHeading ? undefined : label}
      items={items}
      onChange={onChange}
      addItem={{ label: addLabel, create: () => "" }}
      render={(item, change, index, actions) => (
        <TourTextField
          label={`${label} ${index + 1}`}
          labelActions={actions}
          value={item}
          onChange={change}
          multiline={multiline}
          maxLength={maxLength}
        />
      )}
    />
  );
}

export function TourIconSelect({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const t = useTranslations("tourManagement.icons");
  const icons = [
    "check",
    "accomodation",
    "meals",
    "tea",
    "meditation",
    "workshops",
    "integration-icon",
    "optional",
    "integration",
    "support",
    "wifi",
  ] as const;

  return (
    <FormCombobox
      name="icon"
      label={label}
      options={icons.map((icon) => ({ value: icon, label: t(icon) }))}
      selection={{
        value: value || "check",
        onChange: (icon) => {
          if (icon) {
            onChange(icon);
          }
        },
        onBlur: () => {},
        invalid: false,
      }}
    />
  );
}

type UploadProps = {
  onBusy: (busy: boolean) => void;
  canUpload: boolean;
};

const acceptedImages = "image/jpeg,image/png,image/webp,image/svg+xml";

function TourImageUpload({
  onChange,
  onBusy,
}: {
  onChange: (image: TourImage) => void;
  onBusy: (busy: boolean) => void;
}) {
  const t = useTranslations("tourManagement");
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadMedia();
  const [retryId, setRetryId] = useState<string>();

  async function select(source: File | string) {
    if (
      typeof source !== "string" &&
      (source.size > mediaUploadMaxBytes ||
        !acceptedImages.split(",").includes(source.type))
    ) {
      toast.add({ type: "error", title: t("uploadFailed") });

      return;
    }

    setRetryId(undefined);
    onBusy(true);

    try {
      onChange(await upload.mutateAsync(source));
    } catch (error) {
      if (error instanceof MediaConfirmationError) {
        setRetryId(error.mediaId);
      }

      toast.add({ type: "error", title: t("uploadFailed") });
    } finally {
      onBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <input
        ref={input}
        type="file"
        accept={acceptedImages}
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";

          if (file) {
            void select(file);
          }
        }}
      />
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={upload.isPending}
        onClick={() => input.current?.click()}
      >
        <Upload /> {t(upload.isPending ? "uploading" : "upload")}
      </Button>
      {retryId && (
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => void select(retryId)}
        >
          {t("retryConfirmation")}
        </Button>
      )}
    </div>
  );
}

export function TourImageField({
  label,
  image,
  onChange,
  canUpload,
  onBusy,
  required,
  children,
}: UploadProps & {
  label: string;
  image?: TourImage;
  onChange: (image: TourImage | undefined) => void;
  required?: boolean;
  children?: ReactNode;
}) {
  const t = useTranslations("tourManagement");

  return (
    <section className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">
          {label}
          {required && (
            <span aria-hidden="true" className="ms-1 text-destructive">
              *
            </span>
          )}
        </h3>
        {image && (
          <Button
            type="button"
            size="icon-xs"
            variant="ghost"
            aria-label={t("remove")}
            onClick={() => onChange(undefined)}
          >
            <Trash2 />
          </Button>
        )}
      </div>
      {image && (
        <PublicImage
          src={image}
          alt={label}
          className="aspect-video w-full rounded-md object-cover"
        />
      )}
      {canUpload && <TourImageUpload onChange={onChange} onBusy={onBusy} />}
      {children}
    </section>
  );
}

export function TourImageList({
  label,
  images,
  onChange,
  canUpload,
  onBusy,
  max,
}: UploadProps & {
  label: string;
  images: TourImage[];
  onChange: (images: TourImage[]) => void;
  max?: number;
}) {
  const t = useTranslations("tourManagement");

  return (
    <TourItemList
      label={label}
      items={images}
      onChange={onChange}
      max={max}
      render={(image, _, index, actions) => (
        <>
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">
              {t("image")} {index + 1}
            </span>
            {actions}
          </div>
          <PublicImage
            src={image}
            alt={`${label} ${index + 1}`}
            className="aspect-video w-full rounded-md object-cover"
          />
        </>
      )}
    >
      {canUpload && (
        <TourImageUpload
          onChange={(image) => onChange([...images, image])}
          onBusy={onBusy}
        />
      )}
    </TourItemList>
  );
}
