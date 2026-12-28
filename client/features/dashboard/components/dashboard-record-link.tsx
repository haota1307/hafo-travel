import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

export function DashboardRecordLink({
  href,
  label,
  children,
}: {
  href?: string;
  label?: string;
  children: ReactNode;
}) {
  if (!href) {
    return children;
  }

  return (
    <Link
      href={href}
      aria-label={label}
      className="font-medium hover:text-table-action focus-visible:text-table-action"
    >
      {children}
    </Link>
  );
}
