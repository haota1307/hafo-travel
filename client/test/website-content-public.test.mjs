import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import next from "next";

test("public pages render published edits, language variants and current link destinations", async (t) => {
  let destination;
  const path = "/pages/about";
  const block = {
    id: "intro",
    type: "text",
    hidden: false,
    title: "Published introduction",
    text: "Published copy",
    image: "",
    fields: {},
    items: [],
    links: [{ label: "Shared destination", href: "", pageId: "destination" }],
  };
  const builtins = {
    home: {
      path: "",
      type: "home-hero",
      title: "Edited homepage hero",
    },
    experiences: {
      path: "/experiences",
      type: "experiences-values",
      title: "Tiêu đề giá trị trải nghiệm đã sửa",
    },
  };
  const bff = createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    const locale = url.searchParams.get("locale");
    const reply = (statusCode, data) => {
      response.writeHead(statusCode, { "Content-Type": "application/json" });
      response.end(JSON.stringify({ statusCode, message: "OK", data }));
    };

    if (url.pathname === "/site-settings") {
      reply(200, null);

      return;
    }

    if (url.pathname === "/public/tours") {
      reply(200, { items: [] });

      return;
    }

    if (url.pathname === "/public/website-content/links") {
      reply(200, destination ? { destination } : {});

      return;
    }

    const key = url.pathname.split("/").at(-1);
    const builtin = url.searchParams.get("kind") === "builtin" && builtins[key];

    if (builtin) {
      reply(200, {
        id: key,
        key,
        locale,
        page: {
          title: key,
          description: "",
          slug: "",
          blocks: [
            { ...block, type: builtin.type, title: builtin.title, links: [] },
          ],
        },
        path: builtin.path,
        localizedPaths: { vi: builtin.path, en: builtin.path },
        redirect: false,
      });

      return;
    }

    if (
      locale === "vi" &&
      [
        "/public/website-content/pages/about",
        "/public/website-content/pages/old",
      ].includes(url.pathname)
    ) {
      reply(200, {
        id: "about",
        key: "about",
        locale,
        page: {
          title: "About",
          description: "A published page",
          slug: "about",
          blocks: [block],
        },
        path,
        localizedPaths: { vi: path },
        redirect: url.pathname.endsWith("/old"),
      });

      return;
    }

    reply(404, null);
  });

  async function listen(server) {
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => new Promise((resolve) => server.close(resolve)));

    return `http://127.0.0.1:${server.address().port}`;
  }

  process.env.API_URL = await listen(bff);
  const server = createServer();
  const origin = await listen(server);
  process.env.NEXT_PUBLIC_SITE_URL = origin;
  const app = next({
    dev: false,
    hostname: "127.0.0.1",
    port: server.address().port,
  });
  t.after(() => app.close());
  await app.prepare();
  server.on("request", app.getRequestHandler());

  for (const [route, title] of [
    ["/en", builtins.home.title],
    ["/vi/experiences", builtins.experiences.title],
  ]) {
    const page = await fetch(`${origin}${route}`);

    assert.equal(page.status, 200);
    assert.match(await page.text(), new RegExp(`>${title}<`));
  }

  const vi = await fetch(`${origin}/vi${path}`);
  assert.equal(vi.status, 200);
  const viHtml = await vi.text();
  assert.match(viHtml, /Published copy/);
  assert.match(viHtml, /<span>Shared destination<\/span>/);
  assert.doesNotMatch(viHtml, /hrefLang="en"/i);

  destination = "/pages/new-destination";
  const revised = await fetch(`${origin}/vi${path}`);
  assert.match(
    await revised.text(),
    /href="\/vi\/pages\/new-destination">Shared destination<\/a>/,
  );

  const en = await fetch(`${origin}/en${path}`);
  assert.equal(en.status, 404);

  const alias = await fetch(`${origin}/vi/pages/old`, { redirect: "manual" });
  assert.equal(alias.status, 308);
  assert.equal(
    new URL(alias.headers.get("location"), origin).pathname,
    `/vi${path}`,
  );
});
