import assert from "node:assert/strict";
import { test } from "node:test";
import { renderOverview } from "./support/dashboard-overview-render.mjs";

const { WebsiteContentView } =
  await import("../features/website-content/components/website-content-view.tsx");
const { WebsiteContentProperties } =
  await import("../features/website-content/components/website-content-properties.tsx");
const tours = [
  "hue",
  "da-lat",
  "ha-noi",
  "sa-pa",
  "hoi-an",
  "ha-long",
  "phu-quoc",
].map((slug) => ({
  slug,
  averageRating: slug === "hue" ? 4.5 : undefined,
  reviewCount: slug === "hue" ? 2 : 0,
  title: [slug],
  properties: [],
  publicPath: `/retreats/${slug}-1`,
}));
const featured = {
  type: "featured-retreats",
  id: "featured-retreats",
  title: "Journeys",
  text: "Find a trip",
  fields: { seeAll: "Xem bộ sưu tập" },
  items: [{ slug: "sa-pa" }, { slug: "hidden" }, { slug: "hue" }],
  links: [],
};

test("the homepage preserves featured order, fills gaps once and counts every published journey", () => {
  for (const locale of ["vi", "en"]) {
    const content = {
      key: "home",
      locale,
      page: {
        blocks: [{ ...featured, type: "home-about", id: "about" }, featured],
      },
    };
    const render = (items) =>
      renderOverview(
        WebsiteContentView,
        { content, links: {}, tours: items },
        { locale },
      );
    const paths = (html) =>
      [...html.matchAll(/href="[^"]*\/retreats\/([^"]+)"/g)].map(
        (match) => match[1],
      );
    const html = render(tours);

    assert.deepEqual(paths(html), [
      "sa-pa-1",
      "hue-1",
      "da-lat-1",
      "ha-noi-1",
      "hoi-an-1",
      "ha-long-1",
    ]);
    assert.ok(html.includes(locale === "vi" ? "4,5" : "4.5"));
    assert.ok(html.includes(locale === "vi" ? "2 đánh giá" : "2 reviews"));
    assert.ok(
      html.includes(locale === "vi" ? "Chưa có đánh giá" : "No reviews yet"),
    );
    assert.match(html, /about-item-head-2"[^>]*>07</);
    assert.ok(html.includes(`href="/${locale}/retreats"`));
    assert.ok(
      html.includes(
        locale === "vi" ? "Xem tất cả hành trình" : "View all journeys",
      ),
    );
    assert.deepEqual(paths(render(tours.slice(0, 2))), ["hue-1", "da-lat-1"]);
  }
});

test("editors see the ordered selection, missing journeys and the six-journey limit in both languages", () => {
  for (const locale of ["vi", "en"]) {
    const render = (items) =>
      renderOverview(
        WebsiteContentProperties,
        {
          block: { ...featured, items },
          tours,
          links: {},
          options: [],
        },
        { locale },
      );
    const selection = [
      ...featured.items,
      { slug: "da-lat" },
      { slug: "ha-noi" },
      { slug: "hoi-an" },
    ];
    const full = render(selection);

    assert.match(full, /sa-pa.*hidden.*hue/);
    assert.equal(full.match(/draggable="true"/g)?.length, 6);
    assert.ok(
      full.includes(
        locale === "vi" ? "Không còn công khai" : "No longer public",
      ),
    );
    assert.doesNotMatch(full, /role="combobox"/);
    assert.match(render(selection.slice(1)), /role="combobox"/);
  }
});
