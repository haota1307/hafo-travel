import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { toursApi } = await import("../features/tours/tours.api.ts");
const { authApiRequest } = await import("../features/auth/auth.api.ts");

const actor = "tour-staff-a";
const tour = {
  title: "Hành trình Đà Lạt",
  locationLabel: "Đà Lạt",
  durationDays: 2,
};
const created = {
  tour: {
    id: "3c103ba9-fbcd-4749-b212-94d3d63388de",
    slug: "hanh-trinh-da-lat",
    ...tour,
  },
  locale: "vi",
  version: 1,
};

function setup(t) {
  const values = new Map();
  const shared = new Map();
  let tab = values;
  const requests = [];
  const responses = [];
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");

  function loadTab() {
    Object.defineProperty(globalThis, "window", {
      value: {
        sessionStorage: {
          getItem: (key) => tab.get(key) ?? null,
          setItem: (key, value) => tab.set(key, value),
          removeItem: (key) => tab.delete(key),
        },
        localStorage: {
          getItem: (key) => shared.get(key) ?? null,
          setItem: (key, value) => shared.set(key, value),
        },
      },
      configurable: true,
    });
  }

  loadTab();
  t.after(() => {
    if (original) {
      Object.defineProperty(globalThis, "window", original);
    } else {
      delete globalThis.window;
    }
  });
  t.mock.method(globalThis, "fetch", async (path, options) => {
    requests.push({
      path,
      key: options.headers.get("Idempotency-Key"),
      body: options.body,
    });

    return responses.shift()();
  });

  function switchTab() {
    tab = new Map();

    return () => {
      tab = values;
    };
  }

  return { loadTab, switchTab, requests, responses, values };
}

function processing() {
  return Response.json({ message: "IDEMPOTENCY_IN_PROGRESS" }, { status: 409 });
}

test("tour creation retries once and reuses its key after reloading the tab", async (t) => {
  const { loadTab, requests, responses, values } = setup(t);
  responses.push(
    () => {
      throw new TypeError("Lost response");
    },
    () => Response.json({ message: "BACKEND_UNAVAILABLE" }, { status: 503 }),
  );

  await assert.rejects(toursApi.create(tour, actor));

  assert.equal(requests.length, 2);
  assert.equal(requests[0].path, "/api/backend/tours");
  assert.match(requests[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(requests[1], requests[0]);
  const stored = JSON.stringify([...values.values()]);

  assert.ok(stored.includes(requests[0].key));
  assert.doesNotMatch(stored, /Đà Lạt|locationLabel|tour-staff-a/);

  loadTab();
  responses.push(() => Response.json(created, { status: 201 }));
  const replay = await toursApi.create(tour, actor);

  assert.deepEqual(requests[2], requests[0]);
  assert.equal(replay.tour.id, created.tour.id);
  assert.equal(replay.tour.slug, created.tour.slug);
  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );
});

test("editing the request, discarding it, and changing accounts each use a fresh key", async (t) => {
  const { requests, responses, values } = setup(t);
  const changed = { ...tour, durationDays: 3 };
  responses.push(processing, processing, processing, processing);

  await assert.rejects(toursApi.create(tour, actor), { status: 409 });
  await assert.rejects(toursApi.create(changed, actor), { status: 409 });
  toursApi.resetCreate(actor);
  await assert.rejects(toursApi.create(changed, actor), { status: 409 });
  await assert.rejects(toursApi.create(changed, "tour-staff-b"), {
    status: 409,
  });

  assert.equal(requests.length, 4);
  assert.equal(new Set(requests.map(({ key }) => key)).size, 4);
  const stored = JSON.stringify([...values.values()]);

  assert.equal(stored.includes(requests[2].key), false);
  assert.ok(stored.includes(requests[3].key));
});

test("logout drops the pending tour key for the tab", async (t) => {
  const { requests, responses, values } = setup(t);
  responses.push(processing, () => Response.json({ message: "OK" }));

  await assert.rejects(toursApi.create(tour, actor), { status: 409 });
  await authApiRequest.logout();

  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );
});
test("an unreadable create response preserves the key until a valid replay", async (t) => {
  const { requests, responses, values } = setup(t);
  responses.push(
    () => Response.json({ tour: null }, { status: 201 }),
    () => Response.json(created, { status: 201 }),
  );

  await assert.rejects(toursApi.create(tour, actor));
  assert.ok(JSON.stringify([...values.values()]).includes(requests[0].key));

  assert.equal((await toursApi.create(tour, actor)).tour.id, created.tour.id);
  assert.equal(requests[1].key, requests[0].key);
  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );
});

test("a tab outside the dashboard discards its managed key after logout in another tab", async (t) => {
  const { switchTab, requests, responses } = setup(t);
  responses.push(
    processing,
    () => Response.json({ message: "OK" }),
    processing,
  );

  await assert.rejects(toursApi.create(tour, actor), { status: 409 });
  const returnToOriginalTab = switchTab();
  await authApiRequest.logout();
  returnToOriginalTab();
  await assert.rejects(toursApi.create(tour, actor), { status: 409 });

  assert.notEqual(requests[0].key, requests[2].key);
});
