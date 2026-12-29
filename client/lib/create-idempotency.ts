import http, { HttpError } from "@/lib/http";

const storageKey = "pending-creates";
const sessionChannel = "managed-create-session";
const sessionEpochKey = "managed-create-session-epoch";
const keyLifetimeMs = 24 * 60 * 60 * 1000;
const attemptTimeoutMs = 11_000;
const temporaryStatuses = new Set([408, 502, 503, 504]);

type PendingCreate = {
  key: string;
  fingerprint: string;
  expiresAt: number;
};

type CreateState = {
  actor?: string;
  epoch?: string;
  pending: Record<string, PendingCreate>;
};

let memoryState: CreateState = { pending: {} };
let memoryOnly = false;
let activeActor:
  { id: string; epoch?: string; fingerprint: Promise<string> } | undefined;

function readSessionEpoch() {
  try {
    return window.localStorage.getItem(sessionEpochKey) ?? undefined;
  } catch {
    return undefined;
  }
}

function readState(): CreateState {
  if (memoryOnly) {
    return memoryState;
  }

  try {
    const value = window.sessionStorage.getItem(storageKey);
    const state: CreateState | null = value ? JSON.parse(value) : null;

    return state?.pending ? state : { pending: {} };
  } catch {
    memoryOnly = true;

    return memoryState;
  }
}

function writeState(state: CreateState) {
  memoryState = state;

  try {
    if (state.actor || Object.keys(state.pending).length) {
      window.sessionStorage.setItem(storageKey, JSON.stringify(state));
    } else {
      window.sessionStorage.removeItem(storageKey);
    }
  } catch {
    memoryOnly = true;
  }
}

async function digest(value: string) {
  const buffer = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );

  return Array.from(new Uint8Array(buffer), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function fingerprintInput(value: string) {
  const canonical = JSON.stringify(JSON.parse(value), (_key, item: unknown) => {
    if (item === null || typeof item !== "object" || Array.isArray(item)) {
      return item;
    }

    const record = item as Record<string, unknown>;

    return Object.fromEntries(
      Object.keys(record)
        .sort()
        .map((key) => [key, record[key]]),
    );
  });

  return digest(canonical);
}

function createSlot(path: string, actorId?: string) {
  return `${actorId ? "managed" : "public"}:${path}`;
}

function publicKeys(state: CreateState) {
  return Object.fromEntries(
    Object.entries(state.pending).filter(
      ([slot, value]) =>
        slot.startsWith("public:") && value.expiresAt > Date.now(),
    ),
  );
}

export function clearManagedCreateKeys(notifyOtherTabs = false) {
  if (typeof window === "undefined") {
    return;
  }

  activeActor = undefined;
  writeState({ pending: publicKeys(readState()) });

  if (!notifyOtherTabs) {
    return;
  }

  try {
    window.localStorage.setItem(sessionEpochKey, crypto.randomUUID());

    return;
  } catch {
    if (typeof BroadcastChannel !== "function") {
      return;
    }

    const channel = new BroadcastChannel(sessionChannel);

    channel.postMessage(null);
    channel.close();
  }
}

export function watchManagedCreateSession(onSessionChange?: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === sessionEpochKey || event.key === null) {
      if (readState().epoch !== readSessionEpoch()) {
        clearManagedCreateKeys();
      }

      onSessionChange?.();
    }
  };
  window.addEventListener("storage", onStorage);

  const channel =
    typeof BroadcastChannel === "function"
      ? new BroadcastChannel(sessionChannel)
      : undefined;

  if (channel) {
    channel.onmessage = () => {
      clearManagedCreateKeys();
      onSessionChange?.();
    };
  }

  return () => {
    window.removeEventListener("storage", onStorage);
    channel?.close();
  };
}

export async function syncCreateActor(actorId: string) {
  if (typeof window === "undefined" || !globalThis.crypto?.subtle) {
    return;
  }

  let epoch = readSessionEpoch();

  if (activeActor && activeActor.epoch !== epoch) {
    clearManagedCreateKeys();
  }
  if (activeActor && activeActor.id !== actorId) {
    clearManagedCreateKeys(true);
    epoch = readSessionEpoch();
  }

  activeActor ??= { id: actorId, epoch, fingerprint: digest(actorId) };
  const actor = activeActor;
  const fingerprint = await actor.fingerprint;

  if (activeActor !== actor || epoch !== readSessionEpoch()) {
    return;
  }

  const state = readState();

  if (state.actor && state.actor !== fingerprint && state.epoch === epoch) {
    clearManagedCreateKeys(true);
    epoch = readSessionEpoch();
    activeActor = { ...actor, epoch };
  }

  if (state.actor !== fingerprint || state.epoch !== epoch) {
    writeState({ actor: fingerprint, epoch, pending: publicKeys(state) });
  }
}

export function resetCreateKey(path: string, actorId?: string) {
  if (
    typeof window === "undefined" ||
    (actorId && activeActor && activeActor.id !== actorId)
  ) {
    return;
  }

  const state = readState();

  delete state.pending[createSlot(path, actorId)];
  writeState(state);
}

export function isCreateInProgress(error: unknown) {
  return (
    error instanceof HttpError &&
    error.status === 409 &&
    error.message === "IDEMPOTENCY_IN_PROGRESS"
  );
}

function isTemporary(error: unknown) {
  if (error instanceof HttpError) {
    return temporaryStatuses.has(error.status);
  }

  return (
    error instanceof TypeError ||
    (error instanceof DOMException &&
      (error.name === "TimeoutError" || error.name === "AbortError"))
  );
}

export async function idempotentPost<T>(
  path: string,
  input: object,
  parse: (payload: unknown) => T,
  { actorId }: { actorId?: string } = {},
) {
  if (typeof window === "undefined" || !globalThis.crypto?.subtle) {
    const { payload } = await http.post(path, input);

    return parse(payload);
  }
  if (actorId) {
    await syncCreateActor(actorId);
  }

  const actor = activeActor;
  const body = JSON.stringify(input);
  const fingerprint = await fingerprintInput(body);

  const sameSession = () =>
    !actorId ||
    (actor?.id === actorId &&
      actor === activeActor &&
      actor.epoch === readSessionEpoch());

  if (!sameSession()) {
    throw new DOMException("Account session changed", "AbortError");
  }

  const slot = createSlot(path, actorId);
  const state = readState();
  const now = Date.now();

  for (const [name, value] of Object.entries(state.pending)) {
    if (value.expiresAt <= now) {
      delete state.pending[name];
    }
  }

  const previous = state.pending[slot];
  const reusing = previous?.fingerprint === fingerprint;
  const current = reusing
    ? previous
    : {
        key: crypto.randomUUID(),
        fingerprint,
        expiresAt: now + keyLifetimeMs,
      };

  state.pending[slot] = current;
  writeState(state);

  const deadline = performance.now() + 2 * attemptTimeoutMs;
  const request = () =>
    http.post(path, body, {
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": current.key,
      },
      signal: AbortSignal.timeout(
        Math.min(
          attemptTimeoutMs,
          Math.max(1, Math.ceil(deadline - performance.now())),
        ),
      ),
    });
  const keyIsCurrent = () =>
    sameSession() && readState().pending[slot]?.key === current.key;
  let retried = false;
  let response;

  try {
    response = await request().catch(async (error: unknown) => {
      if (performance.now() >= deadline || !keyIsCurrent()) {
        throw error;
      }

      if (actorId && error instanceof HttpError && error.status === 401) {
        const { payload } = await http.getAuthenticated<{
          user: { userId: string };
        }>("/user/me");

        if (
          payload?.user?.userId !== actorId ||
          performance.now() >= deadline ||
          !keyIsCurrent()
        ) {
          throw error;
        }
      } else if (!isTemporary(error)) {
        throw error;
      }

      retried = true;

      return request();
    });
  } catch (error) {
    if (
      !reusing &&
      !retried &&
      error instanceof HttpError &&
      [400, 401, 403, 404, 409, 422, 429].includes(error.status) &&
      !isCreateInProgress(error) &&
      error.message !== "IDEMPOTENCY_CONFLICT" &&
      keyIsCurrent()
    ) {
      resetCreateKey(path, actorId);
    }

    throw error;
  }

  if (!sameSession()) {
    throw new DOMException("Account session changed", "AbortError");
  }

  const result = parse(response.payload);

  if (keyIsCurrent()) {
    resetCreateKey(path, actorId);
  }

  return result;
}
