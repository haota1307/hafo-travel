import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { TourDestinationField } =
  await import("../features/tours/components/tour-destination-field.tsx");

test("tour editors see all selected destinations in order across locales, including inactive links", () => {
  const queryClient = new QueryClient();
  const reader = { actorId: "editor", roleId: "staff" };
  const options = [
    { id: "a", nameVi: "Huế", nameEn: "Hue City", active: false },
    { id: "b", nameVi: "Đà Nẵng", nameEn: "Da Nang", active: true },
    { id: "c", nameVi: "Hội An", nameEn: "Hoi An", active: true },
  ];
  queryClient.setQueryData(["destinations", reader, "tours"], options);

  for (const locale of ["vi", "en"]) {
    const html = renderOverview(
      TourDestinationField,
      { reader, value: ["b", "c", "a"], onChange: () => {} },
      { locale, queryClient },
    );

    assert.match(
      html,
      locale === "vi"
        ? /Đà Nẵng.*Hội An.*Huế.*Đã ngừng sử dụng/
        : /Da Nang.*Hoi An.*Hue City.*Inactive/,
    );
    assert.match(html, /role="combobox"/);
  }
});
