import type { Inquiry } from "@/features/inquiries/inquiries.schema";

export function InquiryIdentity({ row }: { row: Inquiry }) {
  const initials = row.name
    .split(" ")
    .filter(Boolean)
    .slice(-2)
    .map((part) => part[0])
    .join("");
  const contact = [row.phoneNumber, row.email].filter(Boolean).join(" · ");

  return (
    <span className="flex items-center gap-3 text-start">
      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-foreground">
        {initials}
      </span>
      <span className="min-w-0 @max-lg:wrap-anywhere">
        <span className="block font-medium">{row.name}</span>
        {contact && (
          <span className="block wrap-break-word text-xs leading-5 text-muted-foreground">
            {contact}
          </span>
        )}
      </span>
    </span>
  );
}
