"use client";

import { createContext, useContext, type ReactNode } from "react";

type ContentTextField = "title" | "text";

export function ResponsiveLineBreak() {
  return (
    <>
      {" "}
      <br />
    </>
  );
}

export const PublicContentTextContext = createContext<
  ((field: ContentTextField, content: ReactNode) => ReactNode) | null
>(null);

export function PublicContentText({
  field,
  children,
}: {
  field: ContentTextField;
  children: ReactNode;
}) {
  const render = useContext(PublicContentTextContext);

  return render ? render(field, children) : children;
}
