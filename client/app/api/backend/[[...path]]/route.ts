import { revalidateTag } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

import {
  siteSettingsCacheTag,
  siteSettingsPath,
} from "@/features/site-settings/site-settings.api";
import { getApiBaseUrl } from "@/lib/api-url";
import { clientAddressHeaders } from "@/lib/request-address";
import {
  accessCookie,
  jwtPattern,
  sameOriginWrite,
} from "@/lib/session-cookies";

type Context = { params: Promise<{ path?: string[] }> };

async function proxyRequest(request: NextRequest, context: Context) {
  let baseUrl: string;

  try {
    baseUrl = getApiBaseUrl();
  } catch {
    return NextResponse.json(
      { success: false, message: "BACKEND_NOT_CONFIGURED" },
      { status: 500 },
    );
  }

  const { path = [] } = await context.params;

  if (path[0]?.toLowerCase() === "auth") {
    return NextResponse.json({ message: "NOT_FOUND" }, { status: 404 });
  }
  if (
    !["GET", "HEAD", "OPTIONS"].includes(request.method) &&
    !sameOriginWrite(request)
  ) {
    return NextResponse.json({ message: "ORIGIN_DENIED" }, { status: 403 });
  }

  // Do not let URL normalization escape the configured backend prefix.
  if (
    path.some(
      (segment) => segment === "." || segment === ".." || /[\\/]/.test(segment),
    )
  ) {
    return NextResponse.json(
      { success: false, message: "INVALID_BACKEND_PATH" },
      { status: 400 },
    );
  }

  const url = `${baseUrl}${path.length ? `/${path.map(encodeURIComponent).join("/")}` : ""}${request.nextUrl.search}`;
  const headers = new Headers(clientAddressHeaders());
  const guestChat =
    request.method === "POST" && path.join("/") === "public/assistant/messages";
  const guestId = guestChat
    ? request.cookies.get("assistant_guest")?.value || crypto.randomUUID()
    : undefined;

  if (guestId) {
    headers.set("x-guest-id", guestId);
    const verification = request.headers.get("x-turnstile-token");

    if (verification) {
      headers.set("x-turnstile-token", verification);
    }
  }

  const token = request.cookies.get(accessCookie)?.value;

  if (token && jwtPattern.test(token)) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  for (const name of ["accept", "content-type", "idempotency-key"]) {
    const value = request.headers.get(name);

    if (value) {
      headers.set(name, value);
    }
  }

  const refundAttachmentUpload =
    request.method === "POST" &&
    (/^payments\/refunds\/[^/]+\/attachments\/upload$/.test(path.join("/")) ||
      path.join("/") === "payments/refunds/attachments");
  const filename = request.headers.get("x-filename");

  if (refundAttachmentUpload && filename) {
    headers.set("x-filename", filename);
  }

  const readBudget = request.headers.get("x-read-retry-budget-ms");

  if (request.method === "GET" && readBudget !== null) {
    headers.set("x-read-retry-budget-ms", readBudget);
  }

  try {
    const body = refundAttachmentUpload
      ? request.body
      : ["GET", "HEAD"].includes(request.method)
        ? undefined
        : await request.arrayBuffer();
    const options: RequestInit & { duplex?: "half" } = {
      method: request.method,
      headers,
      body:
        body instanceof ArrayBuffer && body.byteLength === 0 ? undefined : body,
      cache: "no-store",
      redirect: "manual",
      signal: request.signal,
      ...(refundAttachmentUpload && { duplex: "half" }),
    };
    const response = await fetch(url, options);

    if (
      response.ok &&
      request.method === "PUT" &&
      `/${path.join("/")}` === siteSettingsPath
    ) {
      revalidateTag(siteSettingsCacheTag, { expire: 0 });
    }

    const responseHeaders = new Headers({ "Cache-Control": "no-store" });

    for (const name of [
      "content-type",
      "content-disposition",
      "content-security-policy",
      "x-content-type-options",
      "retry-after",
      "allow",
    ]) {
      const value = response.headers.get(name);

      if (value) {
        responseHeaders.set(name, value);
      }
    }

    if (response.headers.get("content-type")?.startsWith("text/event-stream")) {
      responseHeaders.set("Cache-Control", "no-store, no-transform");
      responseHeaders.set("X-Accel-Buffering", "no");
    }

    const result = new NextResponse(
      request.method === "HEAD" || [204, 205, 304].includes(response.status)
        ? null
        : response.body,
      { status: response.status, headers: responseHeaders },
    );

    if (guestId) {
      result.cookies.set("assistant_guest", guestId, {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/api/backend/public/assistant",
        maxAge: 86400 * 30,
      });
    }

    return result;
  } catch {
    return NextResponse.json(
      { success: false, message: "BACKEND_UNAVAILABLE" },
      { status: 502 },
    );
  }
}

export {
  proxyRequest as GET,
  proxyRequest as HEAD,
  proxyRequest as POST,
  proxyRequest as PUT,
  proxyRequest as PATCH,
  proxyRequest as DELETE,
  proxyRequest as OPTIONS,
};
