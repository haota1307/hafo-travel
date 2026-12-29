import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { ReviewsScreen } =
  await import("../features/reviews/components/reviews-screen.tsx");

test("the review dashboard shows all matching reviews and only public ratings to authorized readers", () => {
  const reader = { actorId: "agent", roleId: "staff" };
  const permissions = ["UI:dashboard/reviews", "review.get_all"];

  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    const options = { locale, queryClient };
    const review = {
      authorName: "Nguyễn Văn Hải",
      rating: 5,
      tourTitle: "Hội An",
      comment: "Beautiful tour",
      createdAt: "2029-12-01T03:00:00.000Z",
      images: [],
    };

    queryClient.setQueryData(
      ["reviews", reader, { locale, page: 1, limit: 10, search: "" }],
      {
        total: 2,
        summary: { average: 5, total: 1, distribution: [0, 0, 0, 0, 1] },
        tours: [{ id: "tour", title: "Hội An" }],
        items: [
          { ...review, id: "first", status: "public" },
          {
            ...review,
            id: "second",
            rating: 1,
            status: "suspended",
            comment: "Not for me",
          },
        ],
      },
    );

    const html = renderOverview(
      ReviewsScreen,
      { reader, permissions },
      options,
    );

    for (const value of [
      "Nguyễn Văn Hải",
      "Hội An",
      "Beautiful tour",
      "Not for me",
      locale === "vi" ? "1 bài công khai" : "1 public review",
      locale === "vi" ? "Tạm ẩn" : "Temporarily hidden",
    ]) {
      assert.ok(html.includes(value), value);
    }

    const forbidden = renderOverview(
      ReviewsScreen,
      { reader, permissions: permissions.slice(0, 1) },
      options,
    );
    assert.ok(!forbidden.includes("Beautiful tour"));
  }
});
