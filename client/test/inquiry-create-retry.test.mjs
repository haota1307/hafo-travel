import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
import { test } from "node:test";
import ts from "typescript";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { inquiriesApiRequest } =
  await import("../features/inquiries/inquiries.api.ts");
const { authApiRequest } = await import("../features/auth/auth.api.ts");
const { idempotentPost } = await import("../lib/create-idempotency.ts");

function setup(t) {
  const values = new Map();
  const requests = [];
  const actions = [];
  const window = {
    sessionStorage: {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => values.set(key, value),
      removeItem: (key) => values.delete(key),
    },
  };
  const original = Object.getOwnPropertyDescriptor(globalThis, "window");

  Object.defineProperty(globalThis, "window", {
    value: window,
    configurable: true,
  });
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

    return actions.shift()();
  });

  return { actions, requests, values };
}

const contact = { name: "Guest Name", email: "guest@example.test" };
const actorId = "private-staff-identifier";
const created = {
  id: "3c103ba9-fbcd-4749-b212-94d3d63388de",
  ...contact,
  status: "new",
  createdAt: "2026-12-12T02:15:00.000Z",
};

function success() {
  return Response.json(created, { status: 201 });
}

function processing() {
  return Response.json({ message: "IDEMPOTENCY_IN_PROGRESS" }, { status: 409 });
}

test("tour creation refreshes an expired session and reuses the same key", async (t) => {
  const { actions, requests } = setup(t);
  const unauthorized = () => new Response(null, { status: 401 });

  actions.push(
    unauthorized,
    unauthorized,
    unauthorized,
    () => new Response(null, { status: 204 }),
    () => Response.json({ user: { userId: actorId } }),
    success,
  );

  await idempotentPost("/tours", { title: "Đà Lạt" }, (data) => data, {
    actorId,
  });

  assert.deepEqual(
    requests.map(({ path }) => path),
    [
      "/api/backend/tours",
      "/api/backend/user/me",
      "/api/backend/user/me",
      "/api/auth/refresh",
      "/api/backend/user/me",
      "/api/backend/tours",
    ],
  );
  assert.deepEqual(requests.at(-1), requests[0]);
});

test("a create cannot be replayed as a different user", async (t) => {
  const { actions, requests } = setup(t);

  actions.push(
    () => new Response(null, { status: 401 }),
    () => Response.json({ user: { userId: "other" } }),
  );

  await assert.rejects(
    idempotentPost("/tours", {}, (data) => data, { actorId }),
    { status: 401 },
  );
  assert.equal(requests.length, 2);
});

test("an inconclusive inquiry create retries once with one key and retains no form data", async (t) => {
  const { actions, requests, values } = setup(t);

  actions.push(
    () => {
      throw new TypeError("Failed to fetch");
    },
    () => Response.json({ message: "BACKEND_UNAVAILABLE" }, { status: 502 }),
  );
  await assert.rejects(inquiriesApiRequest.create(contact, actorId));
  assert.equal(requests.length, 2);
  assert.match(requests[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(requests[1], requests[0]);

  const stored = JSON.stringify([...values.values()]);
  assert.ok(stored.includes(requests[0].key));
  assert.doesNotMatch(
    stored,
    /Guest Name|guest@example\.test|private-staff-identifier/,
  );

  actions.push(success);
  await inquiriesApiRequest.create(contact, actorId);
  assert.deepEqual(requests[2], requests[0]);
  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );
});

test("after a reload the same payload reuses the stored key and changed data gets a fresh key", async (t) => {
  const { actions, requests } = setup(t);
  const source = readFileSync(
    new URL("../lib/create-idempotency.ts", import.meta.url),
    "utf8",
  );
  const httpUrl = new URL("../lib/http.ts", import.meta.url);
  const { outputText } = ts.transpileModule(
    source.replace('"@/lib/http"', JSON.stringify(httpUrl.href)),
    {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.ESNext,
      },
    },
  );

  actions.push(processing);
  await assert.rejects(inquiriesApiRequest.create(contact, actorId), {
    status: 409,
  });

  const reloaded = await import(
    `data:text/javascript;base64,${Buffer.from(outputText).toString("base64")}`
  );
  actions.push(processing, success);
  await assert.rejects(
    reloaded.idempotentPost(
      "/inquiries/manage",
      {
        email: contact.email,
        name: contact.name,
      },
      (payload) => payload,
      { actorId },
    ),
    { status: 409 },
  );
  await reloaded.idempotentPost(
    "/inquiries/manage",
    { ...contact, name: "Edited" },
    (payload) => payload,
    { actorId },
  );

  assert.equal(requests.length, 3);
  assert.equal(requests[1].key, requests[0].key);
  assert.notEqual(requests[2].key, requests[0].key);
});

test("an explicit new inquiry, an expired key, and a changed account each use a new key", async (t) => {
  const { actions, requests } = setup(t);
  t.mock.timers.enable({ apis: ["Date"] });
  actions.push(processing, processing, processing, success);

  await assert.rejects(inquiriesApiRequest.create(contact, actorId), {
    status: 409,
  });
  inquiriesApiRequest.resetCreate(actorId);
  await assert.rejects(inquiriesApiRequest.create(contact, actorId), {
    status: 409,
  });
  t.mock.timers.tick(24 * 60 * 60 * 1000);
  await assert.rejects(inquiriesApiRequest.create(contact, actorId), {
    status: 409,
  });
  await inquiriesApiRequest.create(contact, "other-staff");

  assert.equal(new Set(requests.map(({ key }) => key)).size, 4);
});

test("logout removes the managed key and preserves a pending public create in the tab", async (t) => {
  const { actions, requests, values } = setup(t);
  actions.push(processing, processing, () => Response.json({ message: "OK" }));

  await assert.rejects(inquiriesApiRequest.create(contact, actorId), {
    status: 409,
  });
  await assert.rejects(
    idempotentPost("/inquiries", contact, (payload) => payload),
    { status: 409 },
  );
  await authApiRequest.logout();

  const stored = JSON.stringify([...values.values()]);

  assert.equal(stored.includes(requests[0].key), false);
  assert.ok(stored.includes(requests[1].key));
});

test("the public inquiry retries once and retains only its pending key and fingerprint", async (t) => {
  const { actions, requests, values } = setup(t);

  actions.push(
    () => {
      throw new TypeError("Failed to fetch");
    },
    () => Response.json({ message: "BACKEND_UNAVAILABLE" }, { status: 503 }),
  );
  await assert.rejects(inquiriesApiRequest.submit(contact), { status: 503 });

  assert.equal(requests.length, 2);
  assert.match(requests[0].key, /^[a-f0-9-]{36}$/);
  assert.deepEqual(requests[1], requests[0]);

  const stored = JSON.stringify([...values.values()]);

  assert.ok(stored.includes(requests[0].key));
  assert.doesNotMatch(stored, /Guest Name|guest@example\.test/);

  actions.push(() => Response.json({ id: created.id }, { status: 201 }));
  assert.deepEqual(await inquiriesApiRequest.submit(contact), {
    id: created.id,
  });
  assert.deepEqual(requests[2], requests[0]);
  assert.equal(
    JSON.stringify([...values.values()]).includes(requests[0].key),
    false,
  );
});

test("a new choice of departure or an explicit restart uses a new pending key", async (t) => {
  const { actions, requests } = setup(t);
  const selection = {
    ...contact,
    retreatSlug: "test-tour",
    departureSelection: {
      departureId: crypto.randomUUID(),
      departureDate: "2027-01-02",
      locale: "vi",
      adultCount: 2,
      childCount: 1,
      infantCount: 0,
    },
  };
  const replacement = {
    ...selection,
    departureSelection: {
      ...selection.departureSelection,
      departureId: crypto.randomUUID(),
      departureDate: "2027-01-03",
    },
  };

  actions.push(
    () => Response.json({ message: "DEPARTURE_UNAVAILABLE" }, { status: 409 }),
    processing,
    processing,
  );
  await assert.rejects(inquiriesApiRequest.submit(selection), { status: 409 });
  await assert.rejects(inquiriesApiRequest.submit(replacement), {
    status: 409,
  });
  inquiriesApiRequest.resetSubmit();
  await assert.rejects(inquiriesApiRequest.submit(replacement), {
    status: 409,
  });

  assert.equal(new Set(requests.map(({ key }) => key)).size, 3);
  assert.deepEqual(
    JSON.parse(requests[2].body).departureSelection,
    replacement.departureSelection,
  );
});

test("the Next proxy forwards the keyed POST to the BFF once", async (t) => {
  const origin = "http://localhost:3108";
  const upstream = "http://127.0.0.1:8108/api";
  const key = crypto.randomUUID();
  const calls = [];
  const { NextRequest } = await import("next/server.js");
  const { POST } = await import("../app/api/backend/[[...path]]/route.ts");
  const apiUrl = process.env.API_URL;
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL;

  process.env.API_URL = upstream;
  process.env.NEXT_PUBLIC_SITE_URL = origin;
  t.after(() => {
    for (const [name, value] of [
      ["API_URL", apiUrl],
      ["NEXT_PUBLIC_SITE_URL", siteUrl],
    ]) {
      if (value === undefined) {
        delete process.env[name];
      } else {
        process.env[name] = value;
      }
    }
  });
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, key: options.headers.get("Idempotency-Key") });

    return Response.json({ message: "Unavailable" }, { status: 503 });
  });
  const request = new NextRequest(`${origin}/api/backend/inquiries/manage`, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "Idempotency-Key": key,
    },
    body: JSON.stringify(contact),
  });
  const response = await POST(request, {
    params: Promise.resolve({ path: ["inquiries", "manage"] }),
  });

  assert.equal(response.status, 503);
  assert.deepEqual(calls, [{ url: `${upstream}/inquiries/manage`, key }]);
});
