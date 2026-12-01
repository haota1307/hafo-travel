import { AsyncLocalStorage } from "node:async_hooks";
import { subscribe } from "node:diagnostics_channel";
import type { IncomingMessage } from "node:http";
import { BlockList, isIP } from "node:net";
import process from "node:process";

const storageKey = Symbol.for("http.request.clientAddress");
const runtime = process as NodeJS.Process & {
  [storageKey]?: AsyncLocalStorage<string | undefined>;
};

export function registerRequestAddress() {
  if (runtime[storageKey]) {
    return;
  }

  const proxies = new BlockList();
  const configured = process.env.TRUSTED_INGRESS_IPS ?? "";

  for (const ip of configured
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean)) {
    proxies.addAddress(ip, isIP(ip) === 6 ? "ipv6" : "ipv4");
  }

  const addresses = new AsyncLocalStorage<string | undefined>();
  runtime[storageKey] = addresses;

  subscribe("http.server.request.start", (event) => {
    const { request } = event as { request: IncomingMessage };
    const peer = request.socket.remoteAddress;
    let address = peer;
    const forwarded = request.headers["x-forwarded-for"];

    if (peer && typeof forwarded === "string") {
      for (const part of forwarded.split(",").reverse()) {
        if (
          !address ||
          !proxies.check(address, isIP(address) === 6 ? "ipv6" : "ipv4")
        ) {
          break;
        }

        const ip = part.trim();

        if (!isIP(ip)) {
          address = peer;
          break;
        }

        address = ip;
      }
    }

    addresses.enterWith(address);
  });
}

export function clientAddressHeaders(): Record<string, string> {
  const address = runtime[storageKey]?.getStore();

  return address ? { "X-Forwarded-For": address } : {};
}
