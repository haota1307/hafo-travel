import assert from "node:assert/strict";
import { test } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { RetreatPage } =
  await import("../features/public-site/pages/retreat-page.tsx");
const { blankTourPage } = await import("../features/tours/tours.schema.ts");

test("published tours show verified reviews before related journeys even when their language differs", () => {
  for (const locale of ["vi", "en"]) {
    const queryClient = new QueryClient();
    const tour = { slug: "trip", page: blankTourPage(), departures: [] };
    const related = [
      {
        slug: "other",
        title: ["Other journey"],
        properties: [],
        publicPath: "/retreats/other-1",
      },
    ];
    const render = (page, related) => {
      queryClient.setQueryData(
        ["tours", "public", "reviews", tour.slug, locale, { sort: "newest" }],
        { pages: [page], pageParams: [undefined] },
      );

      return renderOverview(
        RetreatPage,
        { tour, related, organizer: "Hội An Tours" },
        { locale, queryClient },
      );
    };
    const empty = render(
      { summary: { total: 0, distribution: [0, 0, 0, 0, 0] }, items: [] },
      [],
    );
    assert.ok(
      empty.includes(locale === "vi" ? "Chưa có đánh giá" : "No reviews yet"),
    );
    const review = {
      id: "42cbf713-6603-463c-a30b-8065b63d2240",
      authorName: "Nguyễn Văn H.",
      createdAt: "2029-12-01T03:00:00.000Z",
      rating: 5,
      comment: "Cảnh đẹp!",
      reply: "Cảm ơn quý khách!",
      images: [{ url: "https://example.com/mountain.png" }],
    };
    const html = render(
      {
        summary: { average: 4, total: 2, distribution: [0, 0, 1, 0, 1] },
        items: [review],
        nextCursor: review.id,
      },
      related,
    );
    assert.ok(html.includes("Nguyễn Văn H."));
    assert.ok(html.includes("Cảnh đẹp!"));
    assert.ok(
      html.includes(
        locale === "vi"
          ? "Phản hồi từ Hội An Tours"
          : "Reply from Hội An Tours",
      ),
    );
    assert.ok(html.indexOf("Cảnh đẹp!") < html.indexOf("Cảm ơn quý khách!"));
    assert.ok(
      html.indexOf("Cảm ơn quý khách!") < html.indexOf("Other journey"),
    );
    assert.ok(html.includes("https://example.com/mountain.png"));
    assert.ok(html.includes(locale === "vi" ? "Có hình ảnh" : "With photos"));
    assert.ok(
      html.includes(
        locale === "vi"
          ? 'aria-label="Xem ảnh 1"'
          : 'aria-label="Show photo 1"',
      ),
    );
    assert.ok(html.indexOf("Cảnh đẹp!") < html.indexOf("Other journey"));
    assert.ok(
      html.includes(
        locale === "vi" ? "Đơn đặt tour đã xác minh" : "Verified booking",
      ),
    );
    assert.ok(
      html.includes(
        locale === "vi" ? "Xem thêm đánh giá" : "Show more reviews",
      ),
    );
    assert.match(html, /4<[^>]*>\/5/);
    assert.ok(html.includes(locale === "vi" ? "2 đánh giá" : "2 reviews"));
    assert.equal(html.match(/<option /g)?.length, 9);
  }
});
