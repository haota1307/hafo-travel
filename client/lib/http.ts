import { getApiBaseUrl } from "./api-url";
import { withSessionLock } from "./browser-session";

const READ_BUDGET_HEADER = "x-read-retry-budget-ms";
const READ_TIMEOUT_MS = 10_000;
const READ_RETRY_DELAY_MS = 100;
const TRANSIENT_READ_STATUSES = [408, 502, 503, 504];

export type ApiEnvelope<T> = {
  statusCode: number;
  message: string | string[];
  data?: T;
  processId?: string;
  duration?: string;
  code?: string;
  error?: string;
};

export type HttpResponse<TPayload> = {
  status: number;
  payload: TPayload;
};

export type HttpOptions = Omit<RequestInit, "method" | "body"> & {
  baseUrl?: string;
};

type HttpBody = object | string | null;

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

type ResponseDecoder<T> = (response: Response) => Promise<T>;

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly payload: unknown,
    public readonly retryAt?: number,
  ) {
    super(
      isRecord(payload) && typeof payload.message === "string"
        ? payload.message
        : `HTTP ${status}`,
    );

    this.name = "HttpError";
  }
}

export class EntityError extends HttpError {
  constructor(status: number, payload: unknown) {
    super(status, payload);

    this.name = "EntityError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object";
}

function unwrapPayload(body: unknown): unknown {
  if (
    !isRecord(body) ||
    typeof body.statusCode !== "number" ||
    !(
      typeof body.message === "string" ||
      (Array.isArray(body.message) &&
        body.message.every((message) => typeof message === "string"))
    )
  ) {
    return body;
  }

  return body.data;
}

function getRequestUrl(path: string, configuredBaseUrl?: string) {
  if (/^https?:\/\//i.test(path)) {
    return path;
  }

  const baseUrl =
    configuredBaseUrl ??
    (typeof window === "undefined" ? getApiBaseUrl() : "/api/backend");
  const url = `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;

  if (typeof window === "undefined" && !/^https?:\/\//i.test(url)) {
    throw new Error("Server HTTP requests require an absolute baseUrl.");
  }

  return url;
}

function serializeBody(body: HttpBody | undefined): BodyInit | undefined {
  if (body == null) {
    return undefined;
  }
  if (
    typeof body === "string" ||
    body instanceof FormData ||
    body instanceof URLSearchParams ||
    body instanceof Blob
  ) {
    return body;
  }

  return JSON.stringify(body);
}

async function request<TPayload>(
  method: HttpMethod,
  path: string,
  body: HttpBody | undefined,
  options: HttpOptions = {},
  decode?: ResponseDecoder<TPayload>,
): Promise<HttpResponse<TPayload>> {
  const { baseUrl, headers: customHeaders, ...requestOptions } = options;
  const headers = new Headers(customHeaders);
  const serializedBody = serializeBody(body);

  if (!headers.has("Accept")) {
    headers.set("Accept", "application/json");
  }
  if (
    body != null &&
    typeof body === "object" &&
    !(body instanceof FormData) &&
    !(body instanceof URLSearchParams) &&
    !(body instanceof Blob) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(getRequestUrl(path, baseUrl), {
    cache: "no-store",
    ...requestOptions,
    method,
    headers,
    body: serializedBody,
  });

  if (response.ok && decode) {
    return { status: response.status, payload: await decode(response) };
  }

  const text = await response.text();
  const contentType = response.headers.get("Content-Type") ?? "";

  let payload: unknown = text || null;

  if (text && /\bjson\b/i.test(contentType)) {
    try {
      payload = JSON.parse(text);
    } catch (error) {
      if (response.ok) {
        throw error;
      }
    }
  }

  if (!response.ok) {
    const seconds = Number(response.headers.get("retry-after"));

    if (response.status === 429 && Number.isFinite(seconds) && seconds > 0) {
      throw new HttpError(
        response.status,
        payload,
        Date.now() + seconds * 1000,
      );
    }

    const ErrorClass = response.status === 422 ? EntityError : HttpError;
    throw new ErrorClass(response.status, payload);
  }

  return {
    status: response.status,
    payload: unwrapPayload(payload) as TPayload,
  };
}

const refreshWaiters = new Set<{ signal: AbortSignal; deadline: number }>();
let pendingRefresh: Promise<void> | undefined;

function remainingRefreshMs() {
  const now = performance.now();
  let remaining = 0;

  for (const { signal, deadline } of refreshWaiters) {
    if (!signal.aborted) {
      remaining = Math.max(remaining, deadline - now);
    }
  }

  return Math.ceil(remaining);
}

function recoverBrowserSession(signal: AbortSignal, deadline: number) {
  const waiter = { signal, deadline };
  const forget = () => {
    refreshWaiters.delete(waiter);
    signal.removeEventListener("abort", forget);
  };
  refreshWaiters.add(waiter);
  signal.addEventListener("abort", forget, { once: true });

  pendingRefresh ??= withSessionLock(async () => {
    const remaining = remainingRefreshMs();

    if (!remaining) {
      return;
    }

    try {
      await request("GET", "/user/me", undefined, {
        headers: { [READ_BUDGET_HEADER]: String(remaining) },
        signal: AbortSignal.timeout(remaining),
      });
    } catch (error) {
      if (!(error instanceof HttpError) || error.status !== 401) {
        throw error;
      }

      if (remainingRefreshMs()) {
        await request("POST", "/api/auth/refresh", null, { baseUrl: "" });
      }
    }
  }).finally(() => {
    pendingRefresh = undefined;
  });

  return pendingRefresh.finally(forget);
}

async function readFromBrowser<T>(
  path: string,
  options: HttpOptions = {},
  recoverSession = false,
  decode?: ResponseDecoder<T>,
): Promise<HttpResponse<T>> {
  const deadline = performance.now() + READ_TIMEOUT_MS;
  const deadlineSignal = AbortSignal.timeout(READ_TIMEOUT_MS);
  const signal = options.signal
    ? AbortSignal.any([options.signal, deadlineSignal])
    : deadlineSignal;
  signal.throwIfAborted();

  const headers = new Headers(options.headers);
  const read = async () => {
    let canRetry = true;

    while (true) {
      signal.throwIfAborted();
      const remaining = Math.ceil(deadline - performance.now());

      if (remaining <= 0) {
        throw new DOMException("Read request timed out", "TimeoutError");
      }

      headers.set(READ_BUDGET_HEADER, String(remaining));

      try {
        return await request<T>(
          "GET",
          path,
          undefined,
          { ...options, headers, signal },
          decode,
        );
      } catch (error) {
        signal.throwIfAborted();

        if (
          recoverSession &&
          error instanceof HttpError &&
          error.status === 401
        ) {
          recoverSession = false;
          await recoverBrowserSession(signal, deadline);
          continue;
        }

        const transient =
          error instanceof TypeError ||
          (error instanceof HttpError &&
            TRANSIENT_READ_STATUSES.includes(error.status));

        if (
          !canRetry ||
          !transient ||
          deadline - performance.now() <= READ_RETRY_DELAY_MS
        ) {
          throw error;
        }

        canRetry = false;
        await new Promise((resolve) =>
          setTimeout(resolve, READ_RETRY_DELAY_MS),
        );
      }
    }
  };

  let onAbort: () => void = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
  });

  try {
    return await Promise.race([read(), cancelled]);
  } finally {
    signal.removeEventListener("abort", onAbort);
  }
}

function authenticatedRead<T>(
  path: string,
  options?: Pick<HttpOptions, "signal">,
  decode?: ResponseDecoder<T>,
) {
  if (typeof window === "undefined" || !/^\/(?!\/)/.test(path)) {
    throw new Error(
      "Authenticated reads require a browser and a relative BFF path.",
    );
  }

  return readFromBrowser<T>(path, options, true, decode);
}

const http = {
  get<T>(path: string, options?: HttpOptions) {
    if (
      typeof window !== "undefined" &&
      options?.baseUrl === undefined &&
      !/^https?:\/\//i.test(path)
    ) {
      return readFromBrowser<T>(path, options);
    }

    return request<T>("GET", path, undefined, options);
  },
  async getAuthenticated<T>(
    path: string,
    options?: Pick<HttpOptions, "signal">,
  ) {
    return authenticatedRead<T>(path, options);
  },
  async getAuthenticatedFile(
    path: string,
    contentType: string,
    options?: Pick<HttpOptions, "signal">,
  ) {
    return authenticatedRead(path, options, async (response) => {
      const disposition = response.headers.get("Content-Disposition");
      const filename = disposition?.match(/\bfilename="([^"]+)"/i)?.[1];

      if (response.headers.get("Content-Type") !== contentType || !filename) {
        throw new HttpError(response.status, "Invalid file response");
      }

      return { filename, blob: await response.blob() };
    });
  },
  post: <T>(
    path: string,
    body?: HttpBody,
    options?: HttpOptions,
    decode?: ResponseDecoder<T>,
  ) => request<T>("POST", path, body, options, decode),
  put: <T>(path: string, body?: HttpBody, options?: HttpOptions) =>
    request<T>("PUT", path, body, options),
  patch: <T>(path: string, body?: HttpBody, options?: HttpOptions) =>
    request<T>("PATCH", path, body, options),
  delete: <T>(path: string, options?: HttpOptions) =>
    request<T>("DELETE", path, undefined, options),
};

export default http;
