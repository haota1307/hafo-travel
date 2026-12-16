import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { departuresApiRequest } =
  await import("../features/departures/departures.api.ts");
const { authApiRequest } = await import("../features/auth/auth.api.ts");

const actor = "departure-staff-a";
const input = {
  tourId: "1a70f85f-f8a7-4bc9-bdd9-bc6204062a77",
  departureDate: "2030-01-12",
  capacity: 16,
  priceVnd: 2_900_000,
  childPriceVnd: 0,
  status: "open",
};
const created = {
  ...input,
  id: "9914ab5b-fcd3-4779-a0cb-db2788e46b10",
  code: "KH-001",
  tourTitle: "Mountain tour",
  tourDeleted: false,
  heldSeats: 0,
  confirmedSeats: 0,
  remainingSeats: 16,
};

function setup(t) {
  const values = new Map();
  const requests = [];
  const responses = [];
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");

  function loadTab() {
    Object.defineProperty(globalThis, "window", {
      value: {
        sessionStorage: {
          getItem: (key) => values.get(key) ?? null,
          setItem: (key, value) => values.set(key, value),
          removeItem: (key) => values.delete(key),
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
      method: options.method,
      key: options.headers.get("Idempotency-Key"),
      body: options.body,
    });

    return responses.shift()();
  });

  return { loadTab, requests, responses, values };
}

function processing() {
  return Response.json({ message: "IDEMPOTENCY_IN_PROGRESS" }, { status: 409 });
}

test("retries departure creation once and reuses the same key after reloading the tab", async (t) => {
  const { loadTab, requests, responses, values } = setup(t);
  responses.push(
    () => {
      throw new TypeError("Lost response");
    },
    () => Response.json({ message: "BACKEND_UNAVAILABLE" }, { status: 503 }),
  );

  await assert.rejects(departuresApiRequest.create(input, "vi", actor));

  assert.equal(requests.length, 2);
  assert.equal(requests[0].path, "/api/backend/departures?locale=vi");
  assert.match(requests[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(requests[1], requests[0]);
  const stored = JSON.stringify([...values.values()]);

  assert.ok(stored.includes(requests[0].key));
  assert.doesNotMatch(stored, /tourId|2030-01-12|2900000|departure-staff-a/);

  loadTab();
  responses.push(() => Response.json(created, { status: 201 }));
  const replay = await departuresApiRequest.create(input, "vi", actor);

  assert.deepEqual(requests[2], requests[0]);
  assert.deepEqual(replay, created);
  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );

  const independent = {
    ...created,
    id: "d1dcc805-5334-4ad1-b84a-9e8dcd8682df",
    code: "KH-002",
  };
  responses.push(() => Response.json(independent, { status: 201 }));

  assert.deepEqual(
    await departuresApiRequest.create(input, "vi", actor),
    independent,
  );
  assert.notEqual(requests[3].key, requests[0].key);
  assert.equal(requests[3].body, requests[0].body);
});

test("editing, discarding, changing accounts and signing out clear the previous key", async (t) => {
  const { requests, responses, values } = setup(t);
  const changed = { ...input, capacity: 24 };
  responses.push(processing, processing, processing, processing, () =>
    Response.json({ message: "OK" }),
  );

  await assert.rejects(departuresApiRequest.create(input, "vi", actor), {
    status: 409,
  });
  await assert.rejects(departuresApiRequest.create(changed, "vi", actor), {
    status: 409,
  });
  departuresApiRequest.resetCreate("vi", actor);
  await assert.rejects(departuresApiRequest.create(changed, "vi", actor), {
    status: 409,
  });
  await assert.rejects(
    departuresApiRequest.create(changed, "vi", "departure-staff-b"),
    { status: 409 },
  );

  assert.equal(requests.length, 4);
  assert.equal(new Set(requests.map(({ key }) => key)).size, 4);
  const stored = JSON.stringify([...values.values()]);

  assert.equal(stored.includes(requests[2].key), false);
  assert.ok(stored.includes(requests[3].key));

  await authApiRequest.logout();

  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[3].key),
    false,
  );
});

test("editing a saved departure uses the existing unkeyed update request", async (t) => {
  const { requests, responses } = setup(t);
  const changed = { ...input, capacity: 24 };
  const updated = { ...created, capacity: 24, remainingSeats: 24 };
  responses.push(() => Response.json(updated));

  assert.deepEqual(
    await departuresApiRequest.update(created.id, changed, "vi"),
    updated,
  );
  assert.deepEqual(requests, [
    {
      path: `/api/backend/departures/${created.id}?locale=vi`,
      method: "PATCH",
      key: null,
      body: JSON.stringify(changed),
    },
  ]);
});
