import assert from "node:assert/strict";
import { register } from "node:module";
import { test } from "node:test";
import { NextRequest } from "next/server.js";

register("./support/dashboard-overview-loader.mjs", import.meta.url);

const { POST } = await import("../app/api/auth/[action]/route.ts");
const { authApiRequest } = await import("../features/auth/auth.api.ts");
const { getApiErrorCode } = await import("../lib/api-error.ts");
const { HttpError } = await import("../lib/http.ts");

test("Google confirmation keeps the inbox instruction through an outage and sets cookies after redemption", async (t) => {
  const origin = "https://site.example.test";
  const upstream = "https://backend.example.test";
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const environment = {
    API_URL: upstream,
    NEXT_PUBLIC_SITE_URL: origin,
  };

  for (const [key, value] of Object.entries(environment)) {
    const original = process.env[key];
    process.env[key] = value;
    t.after(() => {
      if (original === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original;
      }
    });
  }

  Object.defineProperty(globalThis, "window", {
    value: {
      sessionStorage: { getItem: () => null, setItem: () => {} },
    },
    configurable: true,
  });
  t.after(() => {
    if (originalWindow) {
      Object.defineProperty(globalThis, "window", originalWindow);
    } else {
      delete globalThis.window;
    }
  });

  const nextResponses = [];
  const upstreamRequests = [];
  let emailDelivered = false;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url === "/api/auth/google") {
      const headers = new Headers(options.headers);
      headers.set("Origin", origin);
      const response = await POST(
        new NextRequest(origin + url, { ...options, headers }),
        { params: Promise.resolve({ action: "google" }) },
      );
      nextResponses.push(response);

      return response;
    }

    assert.equal(url, upstream + "/auth/google");
    const body = JSON.parse(options.body);
    upstreamRequests.push(body);

    if (!body.emailToken) {
      return Response.json(
        { message: "GOOGLE_EMAIL_CONFIRMATION_REQUIRED" },
        { status: 403 },
      );
    }
    if (!emailDelivered || body.credential !== "correct-google-account") {
      return Response.json(
        { message: "Private upstream error" },
        { status: 400 },
      );
    }

    return Response.json({
      data: {
        accessToken: "header.access.signature",
        refreshToken: "header.refresh.signature",
        accessExpiresIn: 300,
        refreshExpiresIn: 3600,
      },
    });
  });

  const credentials = { credential: "correct-google-account", locale: "vi" };
  const instructions = (error) =>
    error instanceof HttpError &&
    error.status === 403 &&
    getApiErrorCode(error) === "GOOGLE_EMAIL_CONFIRMATION_REQUIRED";

  await assert.rejects(authApiRequest.google(credentials), instructions);
  await assert.rejects(authApiRequest.google(credentials), instructions);
  assert.deepEqual(upstreamRequests, [credentials, credentials]);
  assert.ok(
    nextResponses.every((response) => !response.headers.has("set-cookie")),
  );

  emailDelivered = true;
  const confirmation = { ...credentials, emailToken: "delivered-link-token" };
  await assert.rejects(
    authApiRequest.google({
      ...confirmation,
      credential: "other-google-account",
    }),
    (error) =>
      error instanceof HttpError &&
      error.status === 400 &&
      error.message === "AUTH_REQUEST_FAILED",
  );
  assert.equal(nextResponses[2].headers.has("set-cookie"), false);

  const success = await authApiRequest.google(confirmation);
  assert.deepEqual(success, { status: 200, payload: { message: "OK" } });
  assert.deepEqual(upstreamRequests[3], confirmation);
  const cookies = nextResponses[3].headers.getSetCookie();
  assert.equal(cookies.length, 2);
  assert.ok(cookies.every((cookie) => /; HttpOnly/i.test(cookie)));
});
