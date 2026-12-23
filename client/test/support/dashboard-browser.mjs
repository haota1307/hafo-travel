import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

export async function listen(server, t) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();

    return new Promise((resolve) => server.close(resolve));
  });

  return `http://127.0.0.1:${server.address().port}`;
}

export async function startNext(t, apiUrl) {
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const { port } = reservation.address();
  const origin = `http://127.0.0.1:${port}`;

  await new Promise((resolve) => reservation.close(resolve));

  const env = {
    ...process.env,
    API_URL: apiUrl,
    NEXT_PUBLIC_SITE_URL: origin,
    NEXT_TELEMETRY_DISABLED: "1",
    CI: "1",
  };

  if (process.platform === "win32") {
    delete env.JEST_WORKER_ID;
  }

  const next = spawn(
    process.execPath,
    [
      require.resolve("next/dist/bin/next"),
      "dev",
      "--webpack",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    {
      env,
      windowsHide: true,
    },
  );
  t.after(async () => {
    if (next.exitCode !== null) {
      return;
    }

    const exited = once(next, "exit");

    if (process.platform === "win32") {
      spawnSync("taskkill", ["/pid", String(next.pid), "/t", "/f"], {
        windowsHide: true,
      });
    } else {
      next.kill("SIGTERM");
    }

    await exited;
  });

  return new Promise((resolve, reject) => {
    let output = "";
    const timeout = setTimeout(() => reject(new Error(output)), 60_000);
    next.stdout.on("data", (chunk) => {
      output += chunk;

      if (output.includes(origin)) {
        clearTimeout(timeout);
        resolve(origin);
      }
    });
    next.stderr.on("data", (chunk) => {
      output += chunk;
    });
    next.once("exit", () => {
      clearTimeout(timeout);
      reject(new Error(output));
    });
  });
}
