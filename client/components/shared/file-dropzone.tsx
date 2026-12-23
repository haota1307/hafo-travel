"use client";

import { ImageIcon, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FileDropzone({
  id,
  accept,
  multiple,
  required,
  disabled,
  title,
  description,
  selectLabel,
  onFiles,
}: {
  id: string;
  accept: string;
  multiple?: boolean;
  required?: boolean;
  disabled?: boolean;
  title: string;
  description: string;
  selectLabel: string;
  onFiles: (files: File[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function select(files: FileList | null) {
    if (!disabled && files?.length) {
      onFiles(multiple ? Array.from(files) : [files[0]]);
    }
  }

  return (
    <div
      className={cn(
        "flex flex-col items-center rounded-xl border border-dashed px-4 py-8 text-center text-sm transition-colors",
        disabled && "opacity-50",
        dragging && !disabled && "border-primary bg-primary/5",
      )}
      onDragOver={(event) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        setDragging(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setDragging(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        select(event.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        hidden
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        aria-required={required}
        onChange={(event) => {
          select(event.currentTarget.files);
          event.currentTarget.value = "";
        }}
      />
      <span className="mb-4 flex size-14 items-center justify-center rounded-full border text-muted-foreground">
        <ImageIcon className="size-5" aria-hidden />
      </span>
      <p className="font-medium">{title}</p>
      <p id={`${id}-description`} className="mt-1 text-muted-foreground">
        {description}
      </p>
      <Button
        type="button"
        className="mt-4"
        variant="outline"
        aria-describedby={`${id}-description`}
        disabled={disabled}
        onClick={() => input.current?.click()}
      >
        <Upload aria-hidden />
        {selectLabel}
      </Button>
    </div>
  );
}
