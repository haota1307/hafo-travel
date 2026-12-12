import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { websiteContentApi } =
  await import("../features/website-content/website-content.api.ts");

test("a lost page response retries once and a same-tab reload can recover the draft ID", async (t) => {
  const title = "Private journal draft";
  const actorId = "private-editor";
  const id = "67345ff9-0965-4e1a-8305-c2e5ec54cc39";
  const result = {
    summary: {
      id,
      key: id,
      kind: "page",
      title,
      path: "/pages/private-journal-draft",
      ownerId: null,
      ownerName: null,
      archived: false,
      locales: [{ locale: "vi", version: 1, publishedVersion: null }],
      updatedAt: "2026-12-12T00:00:00.000Z",
    },
    locale: "vi",
    version: 1,
    page: {
      title,
      slug: "private-journal-draft",
      description: "",
      blocks: [],
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");
  let stored = new Map();
  const loadTab = () =>
    Object.defineProperty(globalThis, "window", {
      value: {
        sessionStorage: {
          getItem: (name) => stored.get(name) ?? null,
          setItem: (name, value) => stored.set(name, value),
          removeItem: (name) => stored.delete(name),
        },
      },
      configurable: true,
    });

  loadTab();
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, "window", original);
    } else {
      delete globalThis.window;
    }
  });

  const requests = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    requests.push({
      path,
      key: options.headers.get("Idempotency-Key"),
      body: JSON.parse(options.body),
    });

    if (requests.length <= 2) {
      throw new TypeError("Response lost");
    }

    return Response.json(result, { status: 201 });
  });

  await assert.rejects(websiteContentApi.create(title, actorId), TypeError);
  assert.equal(requests.length, 2);
  assert.match(requests[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(requests[0].body, { title });
  assert.deepEqual(requests[1], requests[0]);

  const tabSnapshot = JSON.stringify([...stored]);
  assert.ok(tabSnapshot.includes(requests[0].key));
  assert.doesNotMatch(tabSnapshot, /Private journal draft|private-editor/);

  stored = new Map(JSON.parse(tabSnapshot));
  loadTab();

  assert.equal((await websiteContentApi.create(title, actorId)).summary.id, id);
  assert.deepEqual(requests[2], requests[0]);
  assert.equal(JSON.stringify([...stored]).includes(requests[0].key), false);
});
