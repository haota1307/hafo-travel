import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";

const require = createRequire(import.meta.url);
const playwrightModule = process.env.PLAYWRIGHT_MODULE;
const timestamp = "2026-12-12T00:00:00.000Z";
const role = { id: "68a3f2f1b3e811435a8ad006", name: "operator" };
const permissionByList = {
  internal: ["UI:dashboard/users", "user.get_all", "user.get_by_id"],
  customers: ["UI:dashboard/customers", "customer.get_all"],
};

function account(userId, fullName, invitationDelivery, status = "pending") {
  return {
    userId,
    fullName,
    email: userId + "@example.test",
    role,
    status,
    invitationDelivery,
    invitationResendAt: invitationDelivery ? timestamp : undefined,
    accessProtected: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}

async function listen(server, t) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => {
    server.closeAllConnections();

    return new Promise((resolve) => server.close(resolve));
  });

  return `http://127.0.0.1:${server.address().port}`;
}

async function startNext(t, apiUrl) {
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const { port } = reservation.address();
  const origin = `http://127.0.0.1:${port}`;

  await new Promise((resolve) => reservation.close(resolve));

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
      env: {
        ...process.env,
        API_URL: apiUrl,
        NEXT_PUBLIC_SITE_URL: origin,
        NEXT_TELEMETRY_DISABLED: "1",
        CI: "1",
      },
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

async function setup(t) {
  const state = {
    permissions: ["UI:dashboard", ...Object.values(permissionByList).flat()],
    accounts: [
      account("sending", "Sending account", "pending"),
      account("sent", "Sent account", "sent"),
      account("failed", "Failed account", "failed"),
      account("active", "Active account", "sent", "active"),
      account("legacy", "Legacy account"),
    ],
    lists: [],
    heldLists: [],
    failedLists: [],
    resends: [],
    emailActions: [],
  };
  const bff = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    let statusCode = 200;
    let data = null;
    let hold;

    switch (url.pathname) {
      case "/site-settings":
        break;
      case "/user/me":
        data = {
          permissions: state.permissions,
          user: {
            userId: "operator",
            email: "operator@example.test",
            fullName: "Test operator",
            roles: [role],
          },
        };
        break;
      case "/auth/register":
      case "/auth/forgot-password": {
        let body = "";

        for await (const chunk of request) {
          body += chunk;
        }

        state.emailActions.push({ path: url.pathname, ...JSON.parse(body) });
        break;
      }
      case "/user/internal": {
        state.lists.push(url);
        const ids = url.searchParams.getAll("userIds");
        data = ids.length
          ? state.accounts.filter(({ userId }) => ids.includes(userId))
          : state.accounts;
        hold = state.heldLists.shift();
        statusCode = state.failedLists.shift() ?? statusCode;
        break;
      }
      case "/user/customers": {
        state.lists.push(url);
        const page = Number(url.searchParams.get("page"));
        const limit = Number(url.searchParams.get("limit"));
        const statuses = url.searchParams.getAll("status");
        const search = url.searchParams.get("search") ?? "";
        const filtered = state.accounts.filter(
          (row) =>
            (!statuses.length || statuses.includes(row.status)) &&
            row.fullName.toLowerCase().includes(search.toLowerCase()),
        );
        data = {
          customers: filtered.slice((page - 1) * limit, page * limit),
          total: filtered.length,
        };
        hold = state.heldLists.shift();
        statusCode = state.failedLists.shift() ?? statusCode;
        break;
      }
      case "/user/internal/sent/invitation":
      case "/user/customers/sent/invitation": {
        request.resume();
        state.resends.push(url.pathname);
        const previous = state.accounts.find(({ userId }) => userId === "sent");
        const user = {
          ...previous,
          invitationDelivery: "pending",
          invitationResendAt: new Date(
            Date.parse(timestamp) + 120_000,
          ).toISOString(),
        };
        state.accounts = state.accounts.map((row) =>
          row === previous ? user : row,
        );
        data = { user, invitationDelivery: "pending" };
        break;
      }
      default:
        statusCode = 404;
    }

    const body = JSON.stringify({ statusCode, message: "OK", data });

    if (hold) {
      hold.started.resolve();
      await hold.response.promise;
    }

    response.writeHead(statusCode, { "Content-Type": "application/json" });
    response.end(body);
  });
  const origin = await startNext(t, await listen(bff, t));

  const { chromium } = require(playwrightModule);
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());

  async function open(subtest, section, { locale = "en", time } = {}) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    subtest.after(() => context.close());
    await context.addCookies([
      { name: "session_access", value: "test.access.token", url: origin },
    ]);

    const page = await context.newPage();

    if (time) {
      await page.clock.install({ time });
    }

    await page.goto(`${origin}/${locale}/dashboard/${section}`, {
      timeout: 120_000,
      waitUntil: "domcontentloaded",
    });
    await page
      .getByRole("row")
      .filter({ hasText: "Sending account" })
      .waitFor({ timeout: 30_000 })
      .catch(async (error) => {
        throw new Error(await page.locator("body").innerText(), {
          cause: error,
        });
      });

    return page;
  }

  return { state, open, browser, origin };
}

test(
  "account invitation delivery on both dashboard lists",
  {
    skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome",
    timeout: 300_000,
  },
  async (t) => {
    const { state, open, origin } = await setup(t);
    const proxy = await fetch(new URL("/api/backend/site-settings", origin), {
      signal: AbortSignal.timeout(120_000),
    });
    assert.equal(proxy.status, 200, await proxy.text());

    await t.test(
      "shows delivery alongside activation and hides delivery for active accounts",
      async (subtest) => {
        for (const [section, locale, labels] of [
          [
            "users",
            "vi",
            ["Chờ kích hoạt", "Đang gửi", "Đã gửi", "Gửi thất bại"],
          ],
          [
            "customers",
            "en",
            ["Pending activation", "Sending", "Sent", "Send failed"],
          ],
        ]) {
          const page = await open(subtest, section, { locale });
          const row = (name) => page.getByRole("row").filter({ hasText: name });
          const [activation, pending, sent, failed] = labels;

          assert.equal(
            await row("Sending account")
              .getByText(activation, { exact: true })
              .count(),
            1,
          );
          assert.equal(
            await row("Sending account")
              .getByText(pending, { exact: true })
              .count(),
            1,
          );
          assert.equal(
            await row("Sent account").getByText(sent, { exact: true }).count(),
            1,
          );
          assert.equal(
            await row("Failed account")
              .getByText(failed, { exact: true })
              .count(),
            1,
          );
          assert.equal(
            await row("Active account")
              .getByText(sent, { exact: true })
              .count(),
            0,
          );
          assert.equal(
            await row("Legacy account")
              .getByText(activation, { exact: true })
              .count(),
            1,
          );
          await page.context().close();
        }
      },
    );

    await t.test(
      "honors resend permissions, completion and the cooldown on both lists",
      async (subtest) => {
        const initialPermissions = state.permissions.slice();
        const start = new Date(Date.parse(timestamp) - 60_000);
        state.accounts[1].invitationResendAt = new Date(
          start - 1000,
        ).toISOString();
        state.accounts[0].invitationResendAt =
          state.accounts[1].invitationResendAt;

        for (const [section, permissions] of [
          ["users", ["user.create", "user.assign_roles"]],
          ["customers", ["customer.create"]],
        ]) {
          state.permissions = [...initialPermissions, ...permissions];
          const page = await open(subtest, section, { time: start });
          const menu = (name) =>
            page.getByRole("button", { name: "Actions for " + name });
          const resend = page.getByRole("menuitem", {
            name: /^Resend invitation/,
          });

          await menu("Sending account").click();
          assert.equal(await resend.isDisabled(), true);
          await page.keyboard.press("Escape");
          await resend.waitFor({ state: "hidden" });

          await menu("Sent account").click();
          assert.equal(
            await resend.isEnabled(),
            true,
            await resend.innerText(),
          );
          await page.keyboard.press("Escape");
          await resend.waitFor({ state: "hidden" });

          await menu("Failed account").click();
          assert.equal(await resend.isDisabled(), true);
          assert.match(await resend.innerText(), /after/);
          await page.clock.fastForward(60_000);
          await page
            .getByRole("menuitem", { name: "Resend invitation", exact: true })
            .waitFor();
          assert.equal(await resend.isEnabled(), true);
          await page.keyboard.press("Escape");
          await resend.waitFor({ state: "hidden" });

          await menu("Active account").click();
          assert.equal(await resend.count(), 0);
          await page.context().close();

          state.permissions = initialPermissions;
          const reader = await open(subtest, section);
          await reader
            .getByRole("button", { name: "Actions for Sent account" })
            .click();
          assert.equal(
            await reader
              .getByRole("menuitem", { name: /^Resend invitation/ })
              .count(),
            0,
          );
          await reader.context().close();
        }

        state.accounts[0].invitationResendAt = timestamp;
        state.accounts[1].invitationResendAt = timestamp;
      },
    );

    await t.test(
      "polls once per cycle for pending invitations on the visible page",
      async (subtest) => {
        const initialAccounts = state.accounts;

        for (const section of ["users", "customers"]) {
          state.accounts = [
            ...initialAccounts,
            account("sending-2", "Another pending", "pending"),
            ...Array.from({ length: 5 }, (_, index) =>
              account(`settled-${index}`, `Settled account ${index}`, "sent"),
            ),
          ];
          const page = await open(subtest, section, {
            time: new Date(timestamp),
          });
          const path = "/user/" + (section === "users" ? "internal" : section);
          const listCalls = () =>
            state.lists.filter((url) => url.pathname === path);
          const listResult = () =>
            page.waitForResponse(
              (response) =>
                new URL(response.url()).pathname === "/api/backend" + path,
              { timeout: 4000 },
            );
          const setVisibility = (visibility) =>
            page.evaluate((value) => {
              Object.defineProperty(document, "visibilityState", {
                configurable: true,
                value,
              });
              document.dispatchEvent(
                new Event("visibilitychange", { bubbles: true }),
              );
            }, visibility);
          const nextCycle = async () => {
            const before = listCalls().length;
            const [response] = await Promise.all([
              listResult(),
              page.clock.runFor(5100),
            ]);
            assert.equal(response.ok(), true);
            assert.equal(listCalls().length - before, 1);
          };
          const expectIdle = async () => {
            const before = listCalls().length;
            await page.clock.runFor(15_100);
            await delay(100);
            assert.equal(listCalls().length, before);
          };

          await nextCycle();

          if (section === "users") {
            assert.deepEqual(
              listCalls().at(-1).searchParams.getAll("userIds").sort(),
              state.accounts
                .slice(0, 10)
                .map(({ userId }) => userId)
                .sort(),
            );
          }

          state.failedLists.push(503, 503);
          const [unavailable] = await Promise.all([
            listResult(),
            page.clock.runFor(5100),
          ]);
          assert.equal(unavailable.status(), 503);
          const [retried] = await Promise.all([
            listResult(),
            page.clock.runFor(200),
          ]);
          assert.equal(retried.status(), 503);

          await nextCycle();
          await setVisibility("hidden");
          await expectIdle();
          await setVisibility("visible");
          await nextCycle();

          await page.getByRole("button", { name: "Go to next page" }).click();
          await page
            .getByRole("row")
            .filter({ hasText: "Settled account 4" })
            .waitFor();

          if (section === "customers") {
            assert.equal(listCalls().at(-1).searchParams.get("page"), "2");
          }

          await expectIdle();
          const search = page.getByRole("textbox", {
            name: "Search this list…",
          });
          await search.fill("Failed account");
          await page
            .getByRole("row")
            .filter({ hasText: "Failed account" })
            .waitFor();

          if (section === "customers") {
            assert.equal(listCalls().at(-1).searchParams.get("page"), "1");
            assert.equal(
              listCalls().at(-1).searchParams.get("search"),
              "Failed account",
            );
          }

          await expectIdle();
          await search.clear();
          const sending = page
            .getByRole("row")
            .filter({ hasText: "Sending account" });
          await sending.waitFor();

          state.accounts = state.accounts.map((row) =>
            row.userId === "sending" || row.userId === "sending-2"
              ? { ...row, status: "active", invitationDelivery: undefined }
              : row,
          );

          await nextCycle();
          await sending.getByText("Active", { exact: true }).waitFor();
          assert.equal(
            await sending.getByText("Sending", { exact: true }).count(),
            0,
          );
          await setVisibility("hidden");
          await expectIdle();
          await setVisibility("visible");
          await expectIdle();
          await page.context().close();
        }

        state.accounts = initialAccounts;
      },
    );

    await t.test(
      "follows the new resend while an older list read finishes late",
      async (subtest) => {
        const initialAccounts = state.accounts;
        state.permissions.push(
          "user.create",
          "user.assign_roles",
          "customer.create",
        );

        function holdList(label) {
          const started = Promise.withResolvers();
          const response = Promise.withResolvers();
          state.heldLists.push({ started, response });

          return {
            started: () =>
              Promise.race([
                started.promise,
                delay(10_000, undefined, { ref: false }).then(() => {
                  throw new Error(`Expected the ${label} list request`);
                }),
              ]),
            release: response.resolve,
          };
        }

        for (const section of ["users", "customers"]) {
          state.accounts = initialAccounts;
          const page = await open(subtest, section, {
            time: new Date(Date.parse(timestamp) + 1000),
          });
          const sent = page
            .getByRole("row")
            .filter({ hasText: "Sent account" });
          const stale = holdList("pre-resend");
          let current;

          try {
            await page.clock.runFor(5100);
            await stale.started();
            current = holdList("post-resend");

            await sent
              .getByRole("button", { name: "Actions for Sent account" })
              .click();
            const [result] = await Promise.all([
              page.waitForResponse(
                (response) =>
                  response.request().method() === "POST" &&
                  new URL(response.url()).pathname.endsWith("/sent/invitation"),
                { timeout: 12_000 },
              ),
              page
                .getByRole("menuitem", {
                  name: "Resend invitation",
                  exact: true,
                })
                .click(),
            ]);
            assert.equal(result.status(), 200, await result.text());
            await current.started();
            assert.equal(
              state.resends.at(-1),
              `/user/${section === "users" ? "internal" : section}/sent/invitation`,
            );
            await sent
              .getByText("Sending", { exact: true })
              .waitFor({ timeout: 4000 });

            stale.release();
            await page.clock.runFor(100);
            assert.equal(
              await sent.getByText("Sent", { exact: true }).count(),
              0,
            );
            current.release();
            await sent.getByText("Sending", { exact: true }).waitFor();
          } finally {
            stale.release();
            current?.release();
            await page.context().close();
          }
        }
      },
    );
  },
);

test(
  "public account email can be requested again after 60 seconds in both locales",
  {
    skip: !playwrightModule && "Set PLAYWRIGHT_MODULE to run with Chrome",
    timeout: 240_000,
  },
  async (t) => {
    const { state, browser, origin } = await setup(t);
    const email = "same-address@example.test";

    for (const [locale, action, send, resend] of [
      ["en", "register", "Send link", "Resend email"],
      ["vi", "forgot-password", "Gửi liên kết", "Gửi lại email"],
    ]) {
      const page = await browser.newPage();
      t.after(() => page.close());
      await page.clock.install();
      await page.goto(`${origin}/${locale}/auth/${action}`, {
        waitUntil: "domcontentloaded",
        timeout: 120_000,
      });
      const input = page.locator('input[type="email"]');
      const submit = page.getByRole("button", { name: send, exact: true });

      await page.waitForFunction(
        () => {
          const emailInput = document.querySelector('input[type="email"]');

          if (!emailInput?.form) {
            return false;
          }
          if (emailInput.getAttribute("aria-invalid") === "true") {
            return true;
          }

          emailInput.form.dispatchEvent(
            new SubmitEvent("submit", { bubbles: true, cancelable: true }),
          );

          return false;
        },
        undefined,
        { polling: 250 },
      );
      await input.fill(email);
      const posted = () =>
        page.waitForResponse(
          (response) =>
            response.url().endsWith(`/api/auth/${action}`) &&
            response.request().method() === "POST",
        );
      const [initial] = await Promise.all([posted(), submit.click()]);
      assert.equal(initial.status(), 200, await initial.text());
      const button = page.getByRole("button", { name: resend, exact: true });
      await button.waitFor({ timeout: 10_000 });
      assert.ok(await button.isDisabled());
      await page.clock.fastForward(60_000);
      const [resent] = await Promise.all([posted(), button.click()]);
      assert.equal(resent.status(), 200, await resent.text());
      const calls = state.emailActions.filter(
        ({ path }) => path === `/auth/${action}`,
      );

      assert.deepEqual(
        calls,
        Array.from({ length: 2 }, () => ({
          path: `/auth/${action}`,
          email,
          locale,
        })),
      );
    }
  },
);
